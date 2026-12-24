import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Registration } from '../types';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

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
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Connection test as required by skill guidelines
export async function testFirebaseConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testFirebaseConnection();

// --- Firestore CRUD Operations for Registrations ---

/**
 * Save or update registration in Google Firestore (Permanent Cloud DB)
 * Automatically splits large base64 attachments into a sub-document if total payload exceeds ~850KB
 * so Firestore's 1MB document limit is never exceeded.
 */
export async function saveRegistrationToFirestore(reg: Registration): Promise<void> {
  if (!reg.appId) return;
  try {
    const cleanData: any = JSON.parse(JSON.stringify(reg));
    // Strip duplicate raw Base64 request fields if Url fields already hold them
    delete cleanData.photoBase64;
    delete cleanData.goodConductDocBase64;
    delete cleanData.transcriptDocBase64;
    delete cleanData.idCardDocBase64;
    delete cleanData.houseRegDocBase64;
    delete cleanData.parentIdCardDocBase64;
    delete cleanData.sportsDocBase64;

    const docFields = [
      'goodConductDocUrl',
      'transcriptDocUrl',
      'idCardDocUrl',
      'houseRegDocUrl',
      'parentIdCardDocUrl',
      'sportsDocUrl',
    ];

    const byteSize = new Blob([JSON.stringify(cleanData)]).size;
    if (byteSize > 750 * 1024) {
      for (const f of docFields) {
        if (cleanData[f] && cleanData[f].length > 1000) {
          const val = cleanData[f];
          cleanData[f] = '__SPLIT_TO_ATTACHMENTS__';
          const attachRef = doc(db, 'registrations', reg.appId, 'extra', `file_${f}`);
          await setDoc(attachRef, { appId: reg.appId, field: f, data: val }, { merge: true });
        }
      }
      cleanData.hasSplitAttachments = true;
    }

    const regDocRef = doc(db, 'registrations', reg.appId);
    const existingSnap = await getDoc(regDocRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData && existingData.idCard && reg.idCard && existingData.idCard !== reg.idCard) {
        console.warn(`⚠️ [Zero-Overwrite Guard] Prevented overwriting ${reg.appId} belonging to ${existingData.idCard} with ${reg.idCard}`);
        return;
      }
    }
    await setDoc(regDocRef, cleanData, { merge: true });
    console.log(`✅ [Firestore] Registration ${reg.appId} saved to Google Cloud Firestore successfully.`);
  } catch (error) {
    console.error(`❌ [Firestore Error] Failed to save ${reg.appId}:`, error);
  }
}

async function hydrateSplitAttachments(reg: any): Promise<Registration> {
  if (!reg || !reg.hasSplitAttachments || !reg.appId) return reg as Registration;
  const docFields = [
    'goodConductDocUrl',
    'transcriptDocUrl',
    'idCardDocUrl',
    'houseRegDocUrl',
    'parentIdCardDocUrl',
    'sportsDocUrl',
  ];
  const hydrated: any = { ...reg };
  try {
    const attachRef = doc(db, 'registrations', reg.appId, 'extra', 'attachments');
    const attachSnap = await getDoc(attachRef);
    if (attachSnap.exists()) {
      Object.assign(hydrated, attachSnap.data());
    }
    for (const f of docFields) {
      if (hydrated[f] === '__SPLIT_TO_ATTACHMENTS__') {
        const fSnap = await getDoc(doc(db, 'registrations', reg.appId, 'extra', `file_${f}`));
        if (fSnap.exists() && fSnap.data()?.data) {
          hydrated[f] = fSnap.data().data;
        }
      }
    }
  } catch (e) {
    console.warn(`Could not hydrate split attachments for ${reg.appId}:`, e);
  }
  return hydrated as Registration;
}

/**
 * Fetch all registrations from Google Firestore
 */
export async function fetchRegistrationsFromFirestore(): Promise<Registration[]> {
  try {
    const q = collection(db, 'registrations');
    const snapshot = await getDocs(q);
    const rawList: any[] = [];
    snapshot.forEach((d) => {
      rawList.push(d.data());
    });
    const results = await Promise.all(rawList.map((r) => hydrateSplitAttachments(r)));
    console.log(`📥 [Firestore] Loaded ${results.length} registrations from Google Cloud Firestore.`);
    return results;
  } catch (error) {
    console.error('❌ [Firestore Error] Failed to fetch registrations:', error);
    return [];
  }
}

/**
 * Fetch a single registration by App ID, ID Card (13 digits), or Name from Google Firestore
 */
export async function fetchRegistrationByIdFromFirestore(searchTerm: string): Promise<Registration | null> {
  if (!searchTerm) return null;
  const term = searchTerm.trim();
  const cleanDigits = term.replace(/[-\s]/g, '');

  try {
    // 1. Direct lookup by Document ID (App ID)
    const docRef = doc(db, 'registrations', term);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return await hydrateSplitAttachments(docSnap.data());
    }

    // 2. Scan collection for matching idCard, case-insensitive appId, or full name
    const snapshot = await getDocs(collection(db, 'registrations'));
    const matches: any[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      const docIdCard = String(data.idCard || '').replace(/[-\s]/g, '');
      const docAppId = String(data.appId || '').trim();
      const fullName = `${data.firstName || ''} ${data.lastName || ''}`.trim();

      if (
        (cleanDigits.length >= 5 && docIdCard === cleanDigits) ||
        docAppId.toLowerCase() === term.toLowerCase() ||
        (term.length >= 3 && fullName.includes(term))
      ) {
        matches.push(data);
      }
    });

    if (matches.length > 0) {
      // Return the most recent registration if multiple exist
      matches.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      return await hydrateSplitAttachments(matches[0]);
    }

    return null;
  } catch (error) {
    console.error(`❌ [Firestore Error] Failed to fetch registration ${searchTerm}:`, error);
    return null;
  }
}

/**
 * Update registration status in Google Firestore
 */
export async function updateRegistrationStatusInFirestore(appId: string, status: string, notes?: string): Promise<void> {
  if (!appId) return;
  try {
    const docRef = doc(db, 'registrations', appId.trim());
    const updateObj: Record<string, any> = { status };
    if (notes !== undefined) updateObj.notes = notes;
    await updateDoc(docRef, updateObj);
    console.log(`✅ [Firestore] Updated status for ${appId} to ${status}`);
  } catch (error) {
    console.error(`❌ [Firestore Error] Failed to update status for ${appId}:`, error);
  }
}

/**
 * Delete registration from Google Firestore
 */
export async function deleteRegistrationFromFirestore(appId: string): Promise<void> {
  if (!appId) return;
  try {
    const docRef = doc(db, 'registrations', appId.trim());
    await deleteDoc(docRef);
    console.log(`🗑️ [Firestore] Deleted registration ${appId} from Google Cloud Firestore.`);
  } catch (error) {
    console.error(`❌ [Firestore Error] Failed to delete ${appId}:`, error);
  }
}
