import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_WHITELIST_EMAILS = ['khi20021103@gmail.com'] as const;

export function isWhitelistedAdmin(user: User | null): boolean {
  if (!user || !user.email) {
    return false;
  }
  return (
    user.emailVerified &&
    ADMIN_WHITELIST_EMAILS.includes(
      user.email.toLowerCase() as (typeof ADMIN_WHITELIST_EMAILS)[number],
    )
  );
}

export const LOST_ITEMS_COLLECTION = 'lost_items';

export const LOST_ITEM_LIMITS = {
  itemNameMin: 1,
  itemNameMax: 80,
  categoryMin: 1,
  categoryMax: 40,
  foundLocationMin: 1,
  foundLocationMax: 80,
  storageLocationMin: 1,
  storageLocationMax: 80,
  maxPhotos: 3,
  maxPhotoDataLength: 160000,
  queryLimit: 100,
} as const;

export type LostItemStatus = '보관중' | '반환 완료';

export interface LostItemRecord {
  id: string;
  itemName: string;
  category: string;
  foundLocation: string;
  storageLocation?: string;
  status: LostItemStatus;
  photos?: string[];
  createdAt: Timestamp | null;
  returnedAt?: Timestamp | null;
}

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
