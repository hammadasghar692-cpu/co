import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  HardDrive,
  Link2,
  Loader2,
  Megaphone,
  Pencil,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_INSTALLATION_INSTRUCTIONS,
  mobileAppApi,
} from '../../services/mobileAppApi';
import { AuthApiError } from '../../types/auth';
import type {
  MobileAppDownloadChannel,
  MobileAppDownloadRecord,
  MobileAppReleaseRecord,
} from '../../types/campus';

type PublishMode = 'upload' | 'link';

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'External Host';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'No downloads yet';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function MobileAppSection() {
  const [releases, setReleases] = useState<MobileAppReleaseRecord[]>([]);
  const [downloads, setDownloads] = useState<MobileAppDownloadRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Publish / Upload form state
  const [publishMode, setPublishMode] = useState<PublishMode>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [versionName, setVersionName] = useState('');
  const [versionCode, setVersionCode] = useState('1');
  const [releaseDate, setReleaseDate] = useState(todayIso);
  const [externalUrl, setExternalUrl] = useState('');
  const [externalFileName, setExternalFileName] = useState('');
  const [minAndroidVersion, setMinAndroidVersion] = useState('Android 8.0 (Oreo) or higher');
  const [updateAnnouncement, setUpdateAnnouncement] = useState('');
  const [installationInstructions, setInstallationInstructions] = useState(
    DEFAULT_INSTALLATION_INSTRUCTIONS,
  );
  const [setAsActive, setSetAsActive] = useState(true);
  const [isPublishing, setIsPublishing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Active release inline edit state
  const [isEditingActive, setIsEditingActive] = useState(false);
  const [editUrl, setEditUrl] = useState('');
  const [editReleaseDate, setEditReleaseDate] = useState('');
  const [editMinAndroid, setEditMinAndroid] = useState('');
  const [editAnnouncement, setEditAnnouncement] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Action feedback states
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyReleaseId, setBusyReleaseId] = useState<string | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState<string | null>(null);
  const [downloadChannel, setDownloadChannel] = useState<MobileAppDownloadChannel>('Admin Portal');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadMobileAppData = useCallback(async () => {
    setLoadError(null);
    try {
      const [relRes, dlRes] = await Promise.all([
        mobileAppApi.getReleases(),
        mobileAppApi.getDownloadLogs(),
      ]);
      setReleases(relRes.releases);
      setDownloads(dlRes.downloads);

      const maxCode = relRes.releases.reduce((max, r) => Math.max(max, r.versionCode), 0);
      setVersionCode(String(maxCode + 1));
    } catch (err) {
      setLoadError(
        err instanceof AuthApiError
          ? err.message
          : 'Unable to load Mobile App Management records from Firestore.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMobileAppData();
  }, [loadMobileAppData]);

  const activeRelease = releases.find((r) => r.isActive) ?? releases[0] ?? null;
  const totalDownloads = releases.reduce((sum, r) => sum + r.downloadCount, 0);
  const teacherDownloads = downloads.filter((d) => d.channel === 'Teacher').length;
  const parentDownloads = downloads.filter((d) => d.channel === 'Parent').length;
  const studentDownloads = downloads.filter((d) => d.channel === 'Student').length;
  const adminDownloads = downloads.filter((d) => d.channel === 'Admin Portal').length;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setFormError('Please select a valid Android installer file ending with .apk.');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handlePublish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!versionName.trim() || !updateAnnouncement.trim() || !installationInstructions.trim()) {
      setFormError(
        'Please enter the APK version, update announcement, and installation instructions.',
      );
      return;
    }

    if (publishMode === 'upload' && !selectedFile) {
      setFormError('Please choose an official Android .apk file to upload to Firebase Storage.');
      return;
    }

    if (publishMode === 'link' && (!externalUrl.trim() || !externalFileName.trim())) {
      setFormError('Please provide both the verified HTTPS APK link and file name.');
      return;
    }

    setIsPublishing(true);
    setUploadPercent(0);
    try {
      let downloadUrl = externalUrl.trim();
      let storagePath = '';
      let fileName = externalFileName.trim();
      let fileSizeBytes = 0;
      let sha256 = '';

      if (publishMode === 'upload' && selectedFile) {
        const uploaded = await mobileAppApi.uploadApkBinary(
          selectedFile,
          versionName.trim(),
          (pct) => setUploadPercent(pct),
        );
        downloadUrl = uploaded.downloadUrl;
        storagePath = uploaded.storagePath;
        fileName = uploaded.fileName;
        fileSizeBytes = uploaded.fileSizeBytes;
        sha256 = uploaded.sha256;
      }

      await mobileAppApi.publishRelease({
        versionName: versionName.trim(),
        versionCode: Number(versionCode),
        releaseDate,
        downloadUrl,
        storagePath,
        fileName,
        fileSizeBytes,
        sha256,
        minAndroidVersion: minAndroidVersion.trim(),
        updateAnnouncement: updateAnnouncement.trim(),
        installationInstructions: installationInstructions.trim(),
        setAsActive,
      });

      await loadMobileAppData();
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setVersionName('');
      setExternalUrl('');
      setExternalFileName('');
      setUpdateAnnouncement('');
      setUploadPercent(0);
      setFormSuccess('COLLEGE PRO MOBILE Android APK release saved to Firestore.');
    } catch (err) {
      setFormError(
        err instanceof AuthApiError
          ? err.message
          : 'Unable to publish APK release. Please verify the file and try again.',
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const openEditActive = (release: MobileAppReleaseRecord) => {
    setEditUrl(release.downloadUrl);
    setEditReleaseDate(release.releaseDate);
    setEditMinAndroid(release.minAndroidVersion);
    setEditAnnouncement(release.updateAnnouncement);
    setEditInstructions(release.installationInstructions);
    setEditError(null);
    setIsEditingActive(true);
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeRelease) return;
    setEditError(null);
    setIsSavingEdit(true);
    try {
      await mobileAppApi.updateReleaseDetails(activeRelease.id, {
        downloadUrl: editUrl,
        releaseDate: editReleaseDate,
        minAndroidVersion: editMinAndroid,
        updateAnnouncement: editAnnouncement,
        installationInstructions: editInstructions,
      });
      await loadMobileAppData();
      setIsEditingActive(false);
    } catch (err) {
      setEditError(
        err instanceof AuthApiError ? err.message : 'Unable to update APK release details.',
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleTrackDownload = async (
    release: MobileAppReleaseRecord,
    channel: MobileAppDownloadChannel,
  ) => {
    try {
      await mobileAppApi.recordDownload(release.id, channel);
      await loadMobileAppData();
    } catch {
      // Allow browser download to continue even if counter update fails transiently
    }
  };

  const handleCopyLink = async (release: MobileAppReleaseRecord) => {
    try {
      await navigator.clipboard.writeText(release.downloadUrl);
      setCopiedId(release.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === release.id ? null : prev)), 2200);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleSetActive = async (releaseId: string) => {
    setBusyReleaseId(releaseId);
    try {
      await mobileAppApi.setActiveRelease(releaseId);
      await loadMobileAppData();
    } finally {
      setBusyReleaseId(null);
    }
  };

  const handleDeleteRelease = async (release: MobileAppReleaseRecord) => {
    setBusyReleaseId(release.id);
    try {
      await mobileAppApi.deleteRelease(release);
      if (activeRelease?.id === release.id) {
        setIsEditingActive(false);
      }
      await loadMobileAppData();
    } finally {
      setBusyReleaseId(null);
    }
  };

  const handleBroadcastNotification = async (release: MobileAppReleaseRecord) => {
    setIsBroadcasting(true);
    setBroadcastMessage(null);
    try {
      await mobileAppApi.broadcastUpdateNotification(release);
      setBroadcastMessage(
        `Update notification for v${release.versionName} published to Campus Notices for Teachers, Parents & Students.`,
      );
    } finally {
      setIsBroadcasting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Loading Mobile App Management records...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="max-w-lg mx-auto my-12 rounded-2xl border border-red-200 bg-white p-6 text-center space-y-4"
      >
        <AlertCircle className="h-6 w-6 text-red-600 mx-auto" aria-hidden="true" />
        <p className="text-sm font-medium text-red-800">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadMobileAppData()}
          className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const instructionLines = (
    activeRelease?.installationInstructions || DEFAULT_INSTALLATION_INSTRUCTIONS
  )
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Executive 4-Column KPI Strip */}
      <section
        aria-label="Mobile application release metrics"
        className="rounded-2xl border border-emerald-950/10 bg-white grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-emerald-950/8"
      >
        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Latest Active Version</span>
            <Smartphone className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {activeRelease ? `v${activeRelease.versionName}` : 'Not Published'}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            {activeRelease
              ? `Build #${activeRelease.versionCode} · ${activeRelease.audience}`
              : 'Unified Teacher, Parent & Student APK'}
          </p>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>App Release Date</span>
            <Calendar className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {activeRelease ? activeRelease.releaseDate : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 truncate">
            {activeRelease ? activeRelease.minAndroidVersion : 'Awaiting first APK upload'}
          </p>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total APK Downloads</span>
            <BarChart3 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {totalDownloads}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {activeRelease
              ? `${activeRelease.downloadCount} on v${activeRelease.versionName}`
              : '0 recorded downloads'}
          </p>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Published Releases</span>
            <HardDrive className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {releases.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            {activeRelease
              ? formatFileSize(activeRelease.fileSizeBytes)
              : 'Firebase Storage & Firestore'}
          </p>
        </div>
      </section>

      {/* Main 12-Column Split: Active Release & History (7 cols) + Admin Upload & Link Manager (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          {/* Active Teacher & Parent Android APK Card */}
          <section className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-emerald-950/8 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  COLLEGE PRO MOBILE Android APK Distribution
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Single unified Android application for Teachers, Parents & Students · Kabirwala
                </p>
              </div>
              {activeRelease && !isEditingActive && (
                <button
                  type="button"
                  onClick={() => openEditActive(activeRelease)}
                  className="h-8 rounded-lg border border-emerald-950/12 bg-white hover:bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Link & Notes</span>
                </button>
              )}
            </div>

            {!activeRelease ? (
              <div className="py-14 px-6 text-center max-w-md mx-auto">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <Smartphone className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  No Android APK Published Yet
                </p>
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                  Upload an official COLLEGE PRO MOBILE <span className="font-mono">.apk</span> file
                  to Firebase Storage or register a verified HTTPS release link on the right. Once
                  published, Teachers, Parents, and Students can download and install it directly.
                </p>
              </div>
            ) : isEditingActive ? (
              <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900">
                    Manage Active Release (v{activeRelease.versionName})
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsEditingActive(false)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>

                {editError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{editError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Verified HTTPS APK Download Link
                  </label>
                  <input
                    type="url"
                    required
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Release Date
                    </label>
                    <input
                      type="date"
                      required
                      value={editReleaseDate}
                      onChange={(e) => setEditReleaseDate(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Minimum Android Version
                    </label>
                    <input
                      type="text"
                      required
                      value={editMinAndroid}
                      onChange={(e) => setEditMinAndroid(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Update Announcement
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editAnnouncement}
                    onChange={(e) => setEditAnnouncement(e.target.value)}
                    className="input-enterprise w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Installation Instructions (one step per line)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={editInstructions}
                    onChange={(e) => setEditInstructions(e.target.value)}
                    className="input-enterprise w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingActive(false)}
                    className="h-10 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="btn-emerald-3d h-10 rounded-xl px-5 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-70"
                  >
                    {isSavingEdit ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Save Changes</span>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-6 space-y-5">
                {/* Latest Version Summary */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Active Official Release · {activeRelease.audience}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      {activeRelease.appName}{' '}
                      <span className="font-mono text-emerald-800">
                        v{activeRelease.versionName}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-600 font-mono">
                      {activeRelease.fileName} · {formatFileSize(activeRelease.fileSizeBytes)} ·
                      Build #{activeRelease.versionCode}
                    </p>
                  </div>

                  <div className="text-xs text-slate-500 sm:text-right space-y-1 shrink-0">
                    <p className="font-semibold text-slate-700">
                      Released {activeRelease.releaseDate}
                    </p>
                    <p>{activeRelease.storagePath ? 'Stored in Firebase Storage' : 'Verified HTTPS Link'}</p>
                  </div>
                </div>

                {/* Update Announcement Box */}
                <div className="rounded-xl border border-emerald-950/10 bg-[#F8FAF9] p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                    <Megaphone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Update Announcement</span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {activeRelease.updateAnnouncement}
                  </p>
                </div>

                {/* Technical Metadata Grid */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-y border-emerald-950/8 py-4">
                  <div>
                    <dt className="text-slate-500">Minimum Android Requirement</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {activeRelease.minAndroidVersion}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Last Downloaded</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {formatDateTime(activeRelease.lastDownloadedAt)}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">Active Download Link</dt>
                    <dd className="mt-0.5 font-mono text-[11px] text-emerald-900 break-all">
                      {activeRelease.downloadUrl}
                    </dd>
                  </div>
                  {activeRelease.sha256 && (
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">SHA-256 Package Checksum</dt>
                      <dd className="mt-0.5 font-mono text-[11px] text-slate-700 break-all">
                        {activeRelease.sha256}
                      </dd>
                    </div>
                  )}
                </dl>

                {broadcastMessage && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>{broadcastMessage}</span>
                  </div>
                )}

                {/* Real APK Download Action Row (Only rendered when a real release URL exists) */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="download-channel"
                      className="text-xs font-semibold text-slate-600 whitespace-nowrap"
                    >
                      Log For:
                    </label>
                    <select
                      id="download-channel"
                      value={downloadChannel}
                      onChange={(e) =>
                        setDownloadChannel(e.target.value as MobileAppDownloadChannel)
                      }
                      className="h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-emerald-700 focus:outline-none"
                    >
                      <option value="Admin Portal">Admin Portal</option>
                      <option value="Teacher">Teacher</option>
                      <option value="Parent">Parent</option>
                      <option value="Student">Student</option>
                    </select>
                  </div>

                  <a
                    href={activeRelease.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={activeRelease.fileName}
                    onClick={() => void handleTrackDownload(activeRelease, downloadChannel)}
                    className="btn-emerald-3d flex-1 h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download Official APK (v{activeRelease.versionName})</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyLink(activeRelease)}
                    className="h-10 rounded-xl border border-emerald-950/15 bg-white hover:bg-emerald-50 px-4 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === activeRelease.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span className="text-emerald-800">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    disabled={isBroadcasting}
                    onClick={() => void handleBroadcastNotification(activeRelease)}
                    className="h-9 rounded-lg border border-emerald-700/25 bg-emerald-50/60 hover:bg-emerald-100/70 px-3.5 text-xs font-semibold text-emerald-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isBroadcasting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Megaphone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    )}
                    <span>Broadcast Update Notification to Mobile Users</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Installation Instructions */}
          <section className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-emerald-950/8 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Android Installation Instructions
                </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Shared installation guide for Teachers, Parents & Students using COLLEGE PRO MOBILE
                  </p>
                </div>
                <Users className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              </div>

              <ol className="divide-y divide-emerald-950/6">
                {instructionLines.map((step, index) => (
                  <li key={index} className="px-6 py-3.5 flex items-start gap-3 text-sm text-slate-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-50 border border-emerald-200 font-mono text-[11px] font-bold text-emerald-800">
                      {index + 1}
                    </span>
                    <span className="leading-relaxed">
                      {step.replace(/^\d+\.\s*/, '')}
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            {/* Release History & Download Statistics */}
            <section className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-emerald-950/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Release Archive & Download Statistics
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Teacher: {teacherDownloads} · Parent: {parentDownloads} · Student:{' '}
                    {studentDownloads} · Admin Portal: {adminDownloads}
                  </p>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-800 tabular-nums">
                {totalDownloads} total download{totalDownloads === 1 ? '' : 's'}
              </span>
            </div>

            {releases.length === 0 ? (
              <p className="px-6 py-8 text-sm text-slate-500 text-center">
                No APK releases have been uploaded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-emerald-950/8 text-xs font-semibold text-slate-500 bg-[#FAFCFB]">
                      <th className="py-3 pl-6 pr-3">Version</th>
                      <th className="py-3 px-3">Release Date</th>
                      <th className="py-3 px-3">Source & Size</th>
                      <th className="py-3 px-3 text-right">Downloads</th>
                      <th className="py-3 pl-3 pr-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/6 text-sm">
                    {releases.map((rel) => (
                      <tr key={rel.id} className="hover:bg-emerald-50/35 transition-colors">
                        <td className="py-3.5 pl-6 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              v{rel.versionName}
                            </span>
                            {rel.isActive && (
                              <span className="text-[11px] font-semibold text-emerald-700">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-mono">
                            Build #{rel.versionCode}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {rel.releaseDate}
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="text-xs font-medium text-slate-800 truncate max-w-[180px]">
                            {rel.fileName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {rel.storagePath ? 'Firebase Storage' : 'HTTPS Link'} ·{' '}
                            {formatFileSize(rel.fileSizeBytes)}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {rel.downloadCount}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            {!rel.isActive && (
                              <button
                                type="button"
                                disabled={busyReleaseId === rel.id}
                                onClick={() => void handleSetActive(rel.id)}
                                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer disabled:opacity-50"
                              >
                                Set Active
                              </button>
                            )}
                            <a
                              href={rel.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={rel.fileName}
                              onClick={() => void handleTrackDownload(rel, downloadChannel)}
                              aria-label={`Download version ${rel.versionName}`}
                              className="text-slate-600 hover:text-emerald-800"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              disabled={busyReleaseId === rel.id}
                              onClick={() => void handleDeleteRelease(rel)}
                              aria-label={`Delete version ${rel.versionName}`}
                              className="text-red-600 hover:text-red-800 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right Column (5 cols): Admin APK Upload & Link Management Panel */}
        <section className="xl:col-span-5 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-emerald-950/8 bg-[#FAFCFB]">
            <h2 className="font-display text-base font-bold text-slate-900">
              Upload or Publish Android APK
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Authorized Administrator release console · Firebase Storage & Firestore
            </p>
          </div>

          <form onSubmit={handlePublish} className="p-6 space-y-4">
            {/* Mode Switcher: Upload APK to Firebase Storage vs Verified HTTPS Link */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F2F6F3] border border-emerald-950/8">
              <button
                type="button"
                onClick={() => {
                  setPublishMode('upload');
                  setFormError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  publishMode === 'upload'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload .APK File</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublishMode('link');
                  setFormError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  publishMode === 'link'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>HTTPS Link</span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 leading-relaxed"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div
                role="status"
                className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{formSuccess}</span>
              </div>
            )}

            {publishMode === 'upload' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Android Package File (.apk)
                </label>
                <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-700/35 bg-[#FAFCFB] hover:bg-emerald-50/40 px-4 py-5 text-center cursor-pointer transition-colors">
                  <FileArchive className="h-6 w-6 text-emerald-700 mb-2" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-800">
                    {selectedFile ? selectedFile.name : 'Select official COLLEGE PRO .apk file'}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500">
                    {selectedFile
                      ? `${formatFileSize(selectedFile.size)} · Ready to upload to Firebase Storage`
                      : 'Max 150 MB · Stored securely in Firebase Storage'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".apk,application/vnd.android.package-archive"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {isPublishing && uploadPercent > 0 && (
                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
                      <span>Uploading APK binary to Firebase Storage...</span>
                      <span className="font-mono tabular-nums">{uploadPercent}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-emerald-100 overflow-hidden">
                      <div
                        className="h-full bg-emerald-700 transition-all duration-150"
                        style={{ width: `${uploadPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Verified HTTPS APK Download URL
                  </label>
                  <input
                    type="url"
                    required
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://firebasestorage.googleapis.com/..."
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    APK File Name
                  </label>
                  <input
                    type="text"
                    required
                    value={externalFileName}
                    onChange={(e) => setExternalFileName(e.target.value)}
                    placeholder="college-pro-kabirwala-v1.0.0.apk"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  APK Version
                </label>
                <input
                  type="text"
                  required
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  placeholder="e.g. 1.0.0"
                  className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Version Code
                </label>
                <input
                  type="number"
                  min={1}
                  max={999999}
                  required
                  value={versionCode}
                  onChange={(e) => setVersionCode(e.target.value)}
                  className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  App Release Date
                </label>
                <input
                  type="date"
                  required
                  value={releaseDate}
                  onChange={(e) => setReleaseDate(e.target.value)}
                  className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Minimum Android
                </label>
                <input
                  type="text"
                  required
                  value={minAndroidVersion}
                  onChange={(e) => setMinAndroidVersion(e.target.value)}
                  placeholder="Android 8.0+"
                  className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Update Announcement (What&apos;s New)
              </label>
              <textarea
                rows={3}
                required
                value={updateAnnouncement}
                onChange={(e) => setUpdateAnnouncement(e.target.value)}
                placeholder="Describe new features or fixes for Teachers and Parents..."
                className="input-enterprise w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Installation Instructions
              </label>
              <textarea
                rows={4}
                required
                value={installationInstructions}
                onChange={(e) => setInstallationInstructions(e.target.value)}
                className="input-enterprise w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs leading-relaxed focus:border-emerald-700 focus:outline-none resize-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={setAsActive}
                onChange={(e) => setSetAsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
              />
              <span>Set as active latest release for Teachers, Parents & Students</span>
            </label>

            <button
              type="submit"
              disabled={isPublishing}
              className="btn-emerald-3d w-full h-11 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    {publishMode === 'upload' && uploadPercent > 0
                      ? `Uploading (${uploadPercent}%)...`
                      : 'Publishing Release...'}
                  </span>
                </>
              ) : (
                <>
                  {publishMode === 'upload' ? (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {publishMode === 'upload'
                      ? 'Upload APK & Publish Release'
                      : 'Save Verified APK Release'}
                  </span>
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
