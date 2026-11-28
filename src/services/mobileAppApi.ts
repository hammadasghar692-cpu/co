import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { AuthApiError } from '../types/auth';
import type {
  MobileAppAudience,
  MobileAppDownloadChannel,
  MobileAppDownloadRecord,
  MobileAppReleaseRecord,
} from '../types/campus';
import { mobilePortalApi } from './mobilePortalApi';

const BOOTSTRAPPED_ADMIN_EMAIL = 'hammadasghar692@gmail.com';
const MAX_APK_BYTES = 150 * 1024 * 1024; // 150 MB
const VERSION_REGEX = /^[0-9]+\.[0-9]+(\.[0-9]+)?([-][a-zA-Z0-9.]+)?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_CHANNELS: readonly MobileAppDownloadChannel[] = [
  'Admin Portal',
  'Teacher',
  'Parent',
  'Student',
];

export const DEFAULT_INSTALLATION_INSTRUCTIONS = [
  '1. Tap "Download Official APK" on your Android phone to save the COLLEGE PRO MOBILE installer.',
  '2. Open your phone\'s Downloads app or notification bar and tap the downloaded .apk file.',
  '3. If Android asks for permission, tap Settings and enable "Allow from this source" for your browser.',
  '4. Return to the installer, tap Install, and wait until setup finishes.',
  '5. Open COLLEGE PRO MOBILE, choose Teacher, Parent, or Student, and sign in with your Google email registered by Kabirwala Campus Administration.',
].join('\n');

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function timestampToIso(value: unknown): string | null {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return null;
}

function cleanText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function isBootstrappedAdminUser(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL,
  );
}

function requireAdminUid(): string {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new AuthApiError(
      'Verified campus administrator authentication is required to manage mobile app releases.',
      401,
      'FIREBASE_AUTH_REQUIRED',
    );
  }
  return user.uid;
}

function scopedQuery(collectionName: string, ownerField = 'createdBy'): Query<DocumentData> {
  const uid = requireAdminUid();
  const colRef = collection(db, collectionName);
  if (isBootstrappedAdminUser()) {
    return colRef;
  }
  return query(colRef, where(ownerField, '==', uid));
}

function validateHttpsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.length < 12 || trimmed.length > 2048 || !trimmed.startsWith('https://')) {
    throw new AuthApiError('Please provide a valid HTTPS download URL starting with https://.', 400);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AuthApiError('The APK download link is not a valid URL.', 400);
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    throw new AuthApiError('Only secure HTTPS download links are allowed.', 400);
  }
  const loweredHost = parsed.hostname.toLowerCase();
  if (
    loweredHost === 'example.com' ||
    loweredHost === 'localhost' ||
    loweredHost.endsWith('.example')
  ) {
    throw new AuthApiError(
      'Placeholder links are not permitted. Upload an APK file or enter a real hosted HTTPS link.',
      400,
    );
  }
  return trimmed;
}

function mapReleaseDoc(id: string, data: DocumentData): MobileAppReleaseRecord {
  const audience: MobileAppAudience =
    data.audience === 'Teachers, Parents & Students'
      ? 'Teachers, Parents & Students'
      : 'Teachers & Parents';
  return {
    id,
    appName: String(data.appName ?? 'COLLEGE PRO MOBILE'),
    audience,
    versionName: String(data.versionName ?? ''),
    versionCode: Number(data.versionCode ?? 1),
    releaseDate: String(data.releaseDate ?? todayIso()),
    downloadUrl: String(data.downloadUrl ?? ''),
    storagePath: String(data.storagePath ?? ''),
    fileName: String(data.fileName ?? ''),
    fileSizeBytes: Number(data.fileSizeBytes ?? 0),
    sha256: String(data.sha256 ?? ''),
    minAndroidVersion: String(data.minAndroidVersion ?? 'Android 8.0+'),
    updateAnnouncement: String(data.updateAnnouncement ?? ''),
    installationInstructions: String(
      data.installationInstructions ?? DEFAULT_INSTALLATION_INSTRUCTIONS,
    ),
    isActive: Boolean(data.isActive),
    downloadCount: Number(data.downloadCount ?? 0),
    lastDownloadedAt: timestampToIso(data.lastDownloadedAt),
    createdAt: timestampToIso(data.createdAt) ?? new Date().toISOString(),
  };
}

function mapDownloadDoc(id: string, data: DocumentData): MobileAppDownloadRecord {
  const channel: MobileAppDownloadChannel = ALLOWED_CHANNELS.includes(data.channel)
    ? (data.channel as MobileAppDownloadChannel)
    : 'Admin Portal';
  return {
    id,
    releaseId: String(data.releaseId ?? ''),
    versionName: String(data.versionName ?? ''),
    channel,
    downloadedDate: String(data.downloadedDate ?? todayIso()),
    recordedBy: String(data.recordedBy ?? ''),
    createdAt: timestampToIso(data.createdAt) ?? new Date().toISOString(),
  };
}

async function computeFileSha256(file: File): Promise<string> {
  try {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

export interface UploadedApkResult {
  downloadUrl: string;
  storagePath: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
}

export const mobileAppApi = {
  async getReleases(): Promise<{ releases: MobileAppReleaseRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('mobileAppReleases'));
      const releases = snap.docs
        .map((d) => mapReleaseDoc(d.id, d.data()))
        .sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        });
      return { releases };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'mobileAppReleases');
    }
  },

  async getDownloadLogs(): Promise<{ downloads: MobileAppDownloadRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('mobileAppDownloads', 'recordedBy'));
      const downloads = snap.docs
        .map((d) => mapDownloadDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { downloads };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'mobileAppDownloads');
    }
  },

  async uploadApkBinary(
    file: File,
    versionName: string,
    onProgress?: (percent: number) => void,
  ): Promise<UploadedApkResult> {
    requireAdminUid();

    if (!file.name.toLowerCase().endsWith('.apk')) {
      throw new AuthApiError('Only Android package (.apk) files are accepted.', 400);
    }
    if (file.size <= 0 || file.size > MAX_APK_BYTES) {
      throw new AuthApiError('APK file size must be greater than 0 bytes and under 150 MB.', 400);
    }

    const safeVersion = versionName.trim().replace(/[^a-zA-Z0-9.-]/g, '_') || 'release';
    const baseName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageFileName = `college-pro-v${safeVersion}_${Date.now()}_${baseName}`;
    const storagePath = `mobile-apps/android/${storageFileName}`;

    const sha256 = await computeFileSha256(file);
    const storageRef = ref(storage, storagePath);

    return new Promise<UploadedApkResult>((resolve, reject) => {
      const uploadTask = uploadBytesResumable(storageRef, file, {
        contentType: 'application/vnd.android.package-archive',
        customMetadata: {
          versionName: safeVersion,
          audience: 'Teachers, Parents & Students',
          sha256,
        },
      });

      uploadTask.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0 && onProgress) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        (error) => {
          const code = (error as { code?: string }).code ?? '';
          if (code === 'storage/unauthorized') {
            reject(
              new AuthApiError(
                'Firebase Storage upload was denied by bucket rules. Enable Firebase Storage and apply storage.rules in Firebase Console, or register a verified HTTPS download link.',
                403,
              ),
            );
            return;
          }
          if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
            reject(
              new AuthApiError(
                'Firebase Storage bucket is not initialized yet in this project. Activate Firebase Storage in Firebase Console or register a verified HTTPS APK link.',
                503,
              ),
            );
            return;
          }
          reject(
            new AuthApiError(
              error.message || 'Unable to upload APK binary to Firebase Storage.',
              500,
            ),
          );
        },
        async () => {
          try {
            const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
            resolve({
              downloadUrl,
              storagePath,
              fileName: cleanText(file.name, 160),
              fileSizeBytes: file.size,
              sha256,
            });
          } catch (urlErr) {
            reject(
              new AuthApiError(
                urlErr instanceof Error
                  ? urlErr.message
                  : 'APK uploaded, but download URL could not be retrieved.',
                500,
              ),
            );
          }
        },
      );
    });
  },

  async publishRelease(payload: {
    versionName: string;
    versionCode: number;
    releaseDate: string;
    downloadUrl: string;
    storagePath: string;
    fileName: string;
    fileSizeBytes: number;
    sha256?: string;
    minAndroidVersion: string;
    updateAnnouncement: string;
    installationInstructions: string;
    setAsActive: boolean;
  }): Promise<{ release: MobileAppReleaseRecord }> {
    const uid = requireAdminUid();

    const versionName = cleanText(payload.versionName, 32);
    const versionCode = Math.floor(Number(payload.versionCode));
    const releaseDate = cleanText(payload.releaseDate, 10);
    const downloadUrl = validateHttpsUrl(payload.downloadUrl);
    const storagePath = cleanText(payload.storagePath, 300);
    const fileName = cleanText(payload.fileName, 160);
    const fileSizeBytes = Math.max(0, Math.round(Number(payload.fileSizeBytes) || 0));
    const sha256 = cleanText(payload.sha256 ?? '', 64);
    const minAndroidVersion = cleanText(payload.minAndroidVersion, 40);
    const updateAnnouncement = cleanText(payload.updateAnnouncement, 1000);
    const installationInstructions = cleanText(payload.installationInstructions, 2000);

    if (!VERSION_REGEX.test(versionName)) {
      throw new AuthApiError(
        'Enter a valid semantic version such as 1.0.0 or 1.2.0-beta.1.',
        400,
      );
    }
    if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 999999) {
      throw new AuthApiError('Version code must be a whole number starting at 1.', 400);
    }
    if (!DATE_REGEX.test(releaseDate)) {
      throw new AuthApiError('Release date must be in YYYY-MM-DD format.', 400);
    }
    if (!fileName || !minAndroidVersion || !updateAnnouncement || !installationInstructions) {
      throw new AuthApiError(
        'File name, minimum Android version, update announcement, and installation instructions are required.',
        400,
      );
    }

    const releaseRef = doc(collection(db, 'mobileAppReleases'));
    try {
      const batch = writeBatch(db);

      if (payload.setAsActive) {
        const activeSnap = await getDocs(scopedQuery('mobileAppReleases'));
        activeSnap.forEach((existingDoc) => {
          if (existingDoc.data().isActive === true) {
            batch.update(existingDoc.ref, {
              isActive: false,
              updatedAt: serverTimestamp(),
            });
          }
        });
      }

      batch.set(releaseRef, {
        appName: 'COLLEGE PRO MOBILE',
        audience: 'Teachers, Parents & Students',
        versionName,
        versionCode,
        releaseDate,
        downloadUrl,
        storagePath,
        fileName,
        fileSizeBytes,
        sha256,
        minAndroidVersion,
        updateAnnouncement,
        installationInstructions,
        isActive: payload.setAsActive,
        downloadCount: 0,
        lastDownloadedAt: null,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.CREATE, `mobileAppReleases/${releaseRef.id}`);
    }

    return {
      release: {
        id: releaseRef.id,
        appName: 'COLLEGE PRO MOBILE',
        audience: 'Teachers, Parents & Students',
        versionName,
        versionCode,
        releaseDate,
        downloadUrl,
        storagePath,
        fileName,
        fileSizeBytes,
        sha256,
        minAndroidVersion,
        updateAnnouncement,
        installationInstructions,
        isActive: payload.setAsActive,
        downloadCount: 0,
        lastDownloadedAt: null,
        createdAt: new Date().toISOString(),
      },
    };
  },

  async updateReleaseDetails(
    releaseId: string,
    payload: {
      downloadUrl: string;
      releaseDate: string;
      minAndroidVersion: string;
      updateAnnouncement: string;
      installationInstructions: string;
    },
  ): Promise<void> {
    requireAdminUid();
    const cleanId = cleanText(releaseId, 128);
    const downloadUrl = validateHttpsUrl(payload.downloadUrl);
    const releaseDate = cleanText(payload.releaseDate, 10);
    const minAndroidVersion = cleanText(payload.minAndroidVersion, 40);
    const updateAnnouncement = cleanText(payload.updateAnnouncement, 1000);
    const installationInstructions = cleanText(payload.installationInstructions, 2000);

    if (!DATE_REGEX.test(releaseDate) || !minAndroidVersion || !updateAnnouncement || !installationInstructions) {
      throw new AuthApiError(
        'Release date, minimum Android version, update announcement, and installation instructions are required.',
        400,
      );
    }

    try {
      await updateDoc(doc(db, 'mobileAppReleases', cleanId), {
        downloadUrl,
        releaseDate,
        minAndroidVersion,
        updateAnnouncement,
        installationInstructions,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `mobileAppReleases/${cleanId}`);
    }
  },

  async setActiveRelease(releaseId: string): Promise<void> {
    requireAdminUid();
    const cleanId = cleanText(releaseId, 128);
    try {
      const snap = await getDocs(scopedQuery('mobileAppReleases'));
      const batch = writeBatch(db);
      snap.forEach((docSnap) => {
        const shouldBeActive = docSnap.id === cleanId;
        if (Boolean(docSnap.data().isActive) !== shouldBeActive) {
          batch.update(docSnap.ref, {
            isActive: shouldBeActive,
            updatedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `mobileAppReleases/${cleanId}`);
    }
  },

  async recordDownload(
    releaseId: string,
    channel: MobileAppDownloadChannel = 'Admin Portal',
  ): Promise<void> {
    const uid = requireAdminUid();
    const cleanId = cleanText(releaseId, 128);
    const releaseRef = doc(db, 'mobileAppReleases', cleanId);
    const logRef = doc(collection(db, 'mobileAppDownloads'));

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(releaseRef);
        if (!snap.exists()) {
          throw new AuthApiError('APK release not found.', 404);
        }
        const data = snap.data();
        const nextCount = Number(data.downloadCount ?? 0) + 1;

        tx.update(releaseRef, {
          downloadCount: nextCount,
          lastDownloadedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(logRef, {
          releaseId: cleanId,
          versionName: String(data.versionName ?? '1.0.0'),
          channel,
          downloadedDate: todayIso(),
          recordedBy: uid,
          createdAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.UPDATE, `mobileAppReleases/${cleanId}`);
    }
  },

  async deleteRelease(release: MobileAppReleaseRecord): Promise<void> {
    requireAdminUid();
    const cleanId = cleanText(release.id, 128);
    try {
      await deleteDoc(doc(db, 'mobileAppReleases', cleanId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `mobileAppReleases/${cleanId}`);
    }

    if (release.storagePath) {
      try {
        await deleteObject(ref(storage, release.storagePath));
      } catch {
        // Ignore if binary was already removed from Storage
      }
    }
  },

  async broadcastUpdateNotification(release: MobileAppReleaseRecord): Promise<void> {
    const uid = requireAdminUid();
    const title = cleanText(`App Update: ${release.appName} v${release.versionName}`, 100);
    const summary = cleanText(
      `New Android update (v${release.versionName}, released ${release.releaseDate}) is available for Teachers, Parents, and Students. ${release.updateAnnouncement}`,
      400,
    );
    const noticeRef = doc(collection(db, 'campusNotices'));
    try {
      const batch = writeBatch(db);
      batch.set(noticeRef, {
        title,
        category: 'Administration',
        summary,
        publishedAt: todayIso(),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `campusNotices/${noticeRef.id}`);
    }
  },
};
