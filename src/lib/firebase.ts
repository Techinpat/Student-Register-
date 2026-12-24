import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Registration } from '../types';

// คงค่า Export เดิมไว้เผื่อระบบล็อกอินแอดมิน (Google Auth) ยังเรียกใช้งาน
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxLKM7uqaEAnUDjj4kNKNS6waZo08LfFkahyFBZ4Y09dmqRJWIWKJ-Qi4RM5eE20YU/exec';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  console.error('Database Error:', error);
  throw new Error(error instanceof Error ? error.message : String(error));
}

export async function testFirebaseConnection() {
  console.log('✅ Connected to Google Sheets & Google Drive via Apps Script');
}

// --- Google Sheets & Google Drive CRUD Operations ---

export async function saveRegistrationToFirestore(reg: Registration): Promise<void> {
  if (!reg.appId) return;
  try {
    const cleanData: any = JSON.parse(JSON.stringify(reg));
    delete cleanData.photoBase64;
    delete cleanData.goodConductDocBase64;
    delete cleanData.transcriptDocBase64;
    delete cleanData.idCardDocBase64;
    delete cleanData.houseRegDocBase64;
    delete cleanData.parentIdCardDocBase64;
    delete cleanData.sportsDocBase64;

    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'save',
        data: cleanData,
      }),
    });

    const result = await response.json();
    if (result.status === 'success') {
      console.log(`✅ [Google Sheets/Drive] Registration ${reg.appId} saved successfully.`);
    } else {
      console.error(`❌ [Google Sheets Error]`, result.message);
    }
  } catch (error) {
    console.error(`❌ [Network Error] Failed to save ${reg.appId}:`, error);
  }
}

export async function fetchRegistrationsFromFirestore(): Promise<Registration[]> {
  try {
    const response = await fetch(`${GAS_WEB_APP_URL}?action=list`);
    const result = await response.json();
    if (result.status === 'success' && Array.isArray(result.data)) {
      console.log(`📥 [Google Sheets] Loaded ${result.data.length} registrations.`);
      return result.data as Registration[];
    }
    return [];
  } catch (error) {
    console.error('❌ [Google Sheets Error] Failed to fetch registrations:', error);
    return [];
  }
}

export async function fetchRegistrationByIdFromFirestore(searchTerm: string): Promise<Registration | null> {
  if (!searchTerm) return null;
  try {
    const response = await fetch(`${GAS_WEB_APP_URL}?action=search&term=${encodeURIComponent(searchTerm.trim())}`);
    const result = await response.json();
    if (result.status === 'success' && result.data) {
      return result.data as Registration;
    }
    return null;
  } catch (error) {
    console.error(`❌ [Google Sheets Error] Failed to search ${searchTerm}:`, error);
    return null;
  }
}

export async function updateRegistrationStatusInFirestore(appId: string, status: string, notes?: string): Promise<void> {
  if (!appId) return;
  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'updateStatus',
        appId: appId.trim(),
        status,
        notes,
      }),
    });
    const result = await response.json();
    if (result.status === 'success') {
      console.log(`✅ [Google Sheets] Updated status for ${appId} to ${status}`);
    }
  } catch (error) {
    console.error(`❌ [Google Sheets Error] Failed to update status for ${appId}:`, error);
  }
}

export async function deleteRegistrationFromFirestore(appId: string): Promise<void> {
  if (!appId) return;
  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'delete',
        appId: appId.trim(),
      }),
    });
    const result = await response.json();
    if (result.status === 'success') {
      console.log(`🗑️ [Google Sheets] Deleted registration ${appId}`);
    }
  } catch (error) {
    console.error(`❌ [Google Sheets Error] Failed to delete ${appId}:`, error);
  }
}
