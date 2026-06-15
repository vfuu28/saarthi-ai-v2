import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, User as FirebaseUser } from "firebase/auth";
import { getFirestore, doc, setDoc, deleteDoc, updateDoc, writeBatch } from "firebase/firestore";
import { localDB } from "./indexedDB";
import { SyncQueueItem } from "../types";

import firebaseConfig from "../../firebase-applet-config.json";

// Safe loading of Firebase Configuration
let firebaseApp: any = null;
let firestoreDb: any = null;
let firebaseAuth: any = null;
let hasFirebaseConfig = false;

if (firebaseConfig && firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_API_KEY") {
  try {
    firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    firestoreDb = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
    firebaseAuth = getAuth(firebaseApp);
    hasFirebaseConfig = true;
  } catch (err) {
    console.warn("Could not load Firebase connection safely:", err);
    hasFirebaseConfig = false;
  }
}

export const isFirebaseActive = () => hasFirebaseConfig && firestoreDb && firebaseAuth;
export const db = firestoreDb;
export const auth = firebaseAuth;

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
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map((provider: any) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  const errString = JSON.stringify(errInfo);
  console.error('Firestore Error: ', errString);
  throw new Error(errString);
}

/**
 * Sync Local IndexedDB changes to Firestore Cloud when Online
 */
export async function syncQueueToCloud(userId: string): Promise<number> {
  if (!isFirebaseActive() || !navigator.onLine) {
    return 0;
  }

  // Guest users or unauthenticated sessions are strictly offline, so bypass syncing
  if (userId === "guest_user" || !auth || !auth.currentUser || auth.currentUser.uid !== userId) {
    return 0;
  }

  const queue = await localDB.getSyncQueue(userId);
  if (queue.length === 0) return 0;

  console.log(`[Sync Engine] Found ${queue.length} items to sync to Firebase Cloud...`);
  let syncedCount = 0;

  for (const item of queue) {
    const userRefPath = `users/${userId}`;
    let docRef: any = null;
    let pathStr = "";

    // Map local collection key to firestore document reference
    if (item.collection === "users") {
      docRef = doc(db, "users", item.docId);
      pathStr = `users/${item.docId}`;
    } else {
      docRef = doc(db, `${userRefPath}/${item.collection}`, item.docId);
      pathStr = `${userRefPath}/${item.collection}/${item.docId}`;
    }

    try {
      if (item.action === "delete") {
        try {
          await deleteDoc(docRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, pathStr);
        }
      } else {
        // Enforce Firestore updatedAt server timestamp or standard ISO timestamp
        const payload = { ...item.payload };
        // Clean out metadata helper properties not allowed in Firestore blueprint schema
        delete payload.isSynced;
        
        try {
          await setDoc(docRef, payload, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, pathStr);
        }
      }

      // Remove from offline sync queue upon successful cloud update
      await localDB.removeFromSyncQueue(item.id);
      syncedCount++;

      // Mark the original record in IndexedDB as synced = true
      await markLocalAsSynced(item.collection, item.docId, userId);

    } catch (error) {
      console.error(`[Sync Engine] Failed syncing item ${item.id}:`, error);
      // We stop the sync if there's a permission conflict or network drop
      break;
    }
  }

  return syncedCount;
}

// Internal helper to mark IndexedDB docs as synced
async function markLocalAsSynced(collection: string, docId: string, userId: string) {
  try {
    if (collection === "chats") {
      const all = await localDB.getChats(userId);
      const match = all.find(c => c.id === docId);
      if (match) await localDB.saveChat({ ...match, isSynced: true });
    } else if (collection === "notes") {
      const all = await localDB.getNotes(userId);
      const match = all.find(n => n.id === docId);
      if (match) await localDB.saveNote({ ...match, isSynced: true });
    } else if (collection === "quizzes") {
      const all = await localDB.getQuizzes(userId);
      const match = all.find(q => q.id === docId);
      if (match) await localDB.saveQuiz({ ...match, isSynced: true });
    } else if (collection === "documents") {
      const all = await localDB.getDocuments(userId);
      const match = all.find(d => d.id === docId);
      if (match) await localDB.saveDocument({ ...match, isSynced: true });
    }
  } catch (err) {
    console.error("Error setting local sync state:", err);
  }
}

/**
 * Queue creation/update action locally for syncing
 */
export async function queueSyncAction(
  userId: string,
  action: "create" | "update" | "delete",
  collection: "users" | "chats" | "messages" | "documents" | "notes" | "quizzes",
  docId: string,
  payload: any
) {
  const syncItem: SyncQueueItem = {
    id: `${collection}_${docId}_${Date.now()}`,
    userId,
    action,
    collection,
    docId,
    payload,
    timestamp: new Date().toISOString()
  };

  await localDB.addToSyncQueue(syncItem);

  // Trigger sync in background immediately if online
  if (navigator.onLine) {
    syncQueueToCloud(userId).catch(console.error);
  }
}
