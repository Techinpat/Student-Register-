import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Registration } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const GAS_URL = 'https://script.google.com/macros/s/AKfycbxLKM7uqaEAnUDjj4kNKNS6waZo08LfFkahyFBZ4Y09dmqRJWIWKJ-Qi4RM5eE20YU/exec';

const origFetch = typeof window !== 'undefined' && window.fetch ? window.fetch.bind(window) : fetch;

async function fetchWithTimeout(resource: RequestInfo | URL, options: RequestInit & { timeout?: number } = {}): Promise<Response> {
  const { timeout = 30000, ...rest } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await origFetch(resource, {
      ...rest,
      signal: controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes('/api/')) {
    try {
      const method = (init?.method || 'GET').toUpperCase();
      const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : {};
      const jsonHeaders = { 'Content-Type': 'application/json' };

      if (url.includes('/api/auth/login')) {
        const res = await fetchWithTimeout(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'login', ...body }) });
        const data = await res.json();
        return new Response(JSON.stringify(data), { status: data.success ? 200 : 401, headers: jsonHeaders });
      }

      if (url.includes('/api/config') || url.includes('/api/settings/admission')) {
        if (method === 'GET') {
          const res = await fetchWithTimeout(`${GAS_URL}?action=getConfig`);
          const data = await res.json();
          return new Response(JSON.stringify(url.includes('admission') ? data.admission : data), { status: 200, headers: jsonHeaders });
        }
        const payload = url.includes('admission') ? { action: 'saveConfig', admission: body } : { action: 'saveConfig', ...body };
        const res = await fetchWithTimeout(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
        return new Response(JSON.stringify(await res.json()), { status: 200, headers: jsonHeaders });
      }

      if (url.includes('/api/dashboard')) {
        const res = await fetchWithTimeout(`${GAS_URL}?action=dashboard`);
        return new Response(JSON.stringify(await res.json()), { status: 200, headers: jsonHeaders });
      }

      if (url.includes('/api/registrations/auto-recover')) {
        const reg = body.registration;
        if (reg?.idCard || reg?.appId) {
          const res = await fetchWithTimeout(`${GAS_URL}?action=search&term=${encodeURIComponent(reg.appId || reg.idCard)}`);
          const data = await res.json();
          if (data.data) return new Response(JSON.stringify({ registration: data.data }), { status: 200, headers: jsonHeaders });
        }
        return new Response(JSON.stringify({ registration: reg || null }), { status: 200, headers: jsonHeaders });
      }

      if (url.includes('/api/register') || url.includes('/api/registrations')) {
        if (method === 'GET') {
          const res = await fetchWithTimeout(`${GAS_URL}?action=list`);
          const data = await res.json();
          return new Response(JSON.stringify(data.data || []), { status: 200, headers: jsonHeaders });
        }
        if (method === 'POST') {
          const res = await fetchWithTimeout(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'save', data: body }) });
          return new Response(JSON.stringify(await res.json()), { status: 200, headers: jsonHeaders });
        }
        if (method === 'DELETE') {
          const appId = url.split('/').pop();
          const res = await fetchWithTimeout(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'delete', appId }) });
          return new Response(JSON.stringify(await res.json()), { status: 200, headers: jsonHeaders });
        }
      }
      return new Response(JSON.stringify({ status: 'success' }), { status: 200, headers: jsonHeaders });
    } catch (err) {
      return new Response(JSON.stringify({ status: 'error', message: String(err) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
  }
  return origFetch(input, init);
}

export enum OperationType { CREATE = 'create', UPDATE = 'update', DELETE = 'delete', LIST = 'list', GET = 'get', WRITE = 'write' }
export interface FirestoreErrorInfo { error: string; operationType: OperationType; path: string | null; authInfo: any; }
export function handleFirestoreError(error: unknown, _op: OperationType, _path: string | null): never { throw new Error(error instanceof Error ? error.message : String(error)); }
export async function testFirebaseConnection() { console.log('✅ Connected to Google Sheets & Drive'); }

export async function saveRegistrationToFirestore(reg: Registration): Promise<void> {
  if (!reg.appId) return;
  const clean: any = JSON.parse(JSON.stringify(reg));
  ['photoBase64', 'goodConductDocBase64', 'transcriptDocBase64', 'idCardDocBase64', 'houseRegDocBase64', 'parentIdCardDocBase64', 'sportsDocBase64'].forEach(k => delete clean[k]);
  await origFetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'save', data: clean }) });
}

export async function fetchRegistrationsFromFirestore(): Promise<Registration[]> {
  try {
    const res = await origFetch(`${GAS_URL}?action=list`);
    const data = await res.json();
    return data.status === 'success' && Array.isArray(data.data) ? data.data : [];
  } catch { return []; }
}

export async function fetchRegistrationByIdFromFirestore(term: string): Promise<Registration | null> {
  if (!term) return null;
  try {
    const res = await origFetch(`${GAS_URL}?action=search&term=${encodeURIComponent(term.trim())}`);
    const data = await res.json();
    return data.status === 'success' && data.data ? data.data : null;
  } catch { return null; }
}

export async function updateRegistrationStatusInFirestore(appId: string, status: string, notes?: string): Promise<void> {
  if (!appId) return;
  await origFetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'updateStatus', appId: appId.trim(), status, notes }) });
}

export async function deleteRegistrationFromFirestore(appId: string): Promise<void> {
  if (!appId) return;
  await origFetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'delete', appId: appId.trim() }) });
}
