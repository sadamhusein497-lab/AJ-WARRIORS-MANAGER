import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

/**
 * Compress an image file into a compact JPEG data URL for resilient fallback
 * when Firebase Storage bucket permissions reject unauthenticated writes.
 */
async function compressImageToDataUrl(file: File, maxDim = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Gagal membaca gambar'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Gagal membaca file dokumen'));
    reader.readAsDataURL(file);
  });
}

/**
 * Upload athlete photo or document to Firebase Storage; falls back safely to
 * compact base64 data URL (within Firestore limits) if Storage rules deny upload.
 */
export async function uploadAcademyFile(
  file: File,
  folderPath: string,
  preferCompress = true,
): Promise<{ url: string; storagePath: string; mimeType: string; size: number }> {
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const fullPath = `${folderPath}/${safeName}`;

  try {
    const storageRef = ref(storage, fullPath);
    const snapshot = await uploadBytes(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
    });
    const url = await getDownloadURL(snapshot.ref);
    return {
      url,
      storagePath: fullPath,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
    };
  } catch {
    // Graceful fallback so registrations & document uploads continue working reliably
    if (file.type.startsWith('image/') && preferCompress) {
      let dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      if (dataUrl.length > 550000) {
        dataUrl = await compressImageToDataUrl(file, 520, 0.6);
      }
      return {
        url: dataUrl,
        storagePath: '',
        mimeType: 'image/jpeg',
        size: dataUrl.length,
      };
    }
    const raw = await readFileAsDataUrl(file);
    if (raw.length > 850000) {
      throw new Error(
        'Ukuran file PDF melebihi kapasitas penyimpanan cadangan (maks ~600 KB tanpa Firebase Storage aktif). Silakan unggah foto/scan JPG/PNG atau kompres file terlebih dahulu.',
      );
    }
    return {
      url: raw,
      storagePath: '',
      mimeType: file.type || 'application/pdf',
      size: file.size,
    };
  }
}
