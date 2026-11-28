import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowLeft, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { AdminLoginForm } from './components/AdminLoginForm';
import { CollegeBrandPanel } from './components/CollegeBrandPanel';
import { DashboardShell } from './components/dashboard/DashboardShell';
import { ForgotPasswordView } from './components/ForgotPasswordView';
import { InitialSetupView } from './components/InitialSetupView';
import { MobilePortalApp } from './components/mobile/MobilePortalApp';
import { auth, googleAuthProvider } from './lib/firebase';
import { authApi } from './services/authApi';
import { campusApi } from './services/campusApi';
import { AuthApiError, type AdminSession } from './types/auth';

type AuthViewState =
  | 'loading'
  | 'error'
  | 'setup'
  | 'login'
  | 'forgot-password'
  | 'authorize-cloud'
  | 'authenticated';

const REMEMBERED_USERNAME_KEY = 'college_pro_remembered_admin_username';

function readRememberedUsername(): string {
  try {
    return window.localStorage.getItem(REMEMBERED_USERNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveRememberedUsername(username: string | null): void {
  try {
    if (username) {
      window.localStorage.setItem(REMEMBERED_USERNAME_KEY, username);
    } else {
      window.localStorage.removeItem(REMEMBERED_USERNAME_KEY);
    }
  } catch {
    // Storage may be unavailable in restricted sandboxes; fail silently.
  }
}

function buildFirebaseAdminSession(user: User, existing?: AdminSession | null): AdminSession {
  const emailPrefix = user.email ? user.email.split('@')[0] : 'admin';
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    sub: existing?.sub || user.uid,
    username: existing?.username || emailPrefix,
    displayName: existing?.displayName || user.displayName || 'Campus Administrator',
    email: existing?.email || user.email || '',
    role: 'Campus Administrator',
    college: 'SUPERIOR GROUP OF COLLEGES',
    campus: 'KABIRWALA',
    rememberMe: existing?.rememberMe ?? true,
    iat: existing?.iat || nowSec,
    exp: existing?.exp || nowSec + 24 * 60 * 60,
    jti: existing?.jti || user.uid,
  };
}

function isMobilePortalLocation(): boolean {
  if (Capacitor.isNativePlatform()) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  return (
    window.location.pathname.startsWith('/mobile') ||
    window.location.hash.startsWith('#/mobile')
  );
}

export default function App() {
  const [mobileMode, setMobileMode] = useState<boolean>(() => isMobilePortalLocation());

  useEffect(() => {
    const syncRoute = () => setMobileMode(isMobilePortalLocation());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const openMobilePortal = () => {
    if (typeof window !== 'undefined' && !Capacitor.isNativePlatform()) {
      window.history.pushState({}, '', '/mobile');
    }
    setMobileMode(true);
  };

  const openAdminDesktop = () => {
    if (typeof window !== 'undefined' && !Capacitor.isNativePlatform()) {
      window.history.pushState({}, '', '/');
    }
    setMobileMode(false);
  };

  if (mobileMode) {
    return <MobilePortalApp onOpenAdminDesktop={openAdminDesktop} />;
  }

  return <AdminDesktopApp onOpenMobilePortal={openMobilePortal} />;
}

function AdminDesktopApp({ onOpenMobilePortal }: { onOpenMobilePortal: () => void }) {
  const [view, setView] = useState<AuthViewState>('loading');
  const [authConfigured, setAuthConfigured] = useState<boolean>(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);
  const [isAuthorizingCloud, setIsAuthorizingCloud] = useState(false);

  // Express auth bearer token (when signed in via username/password) stays strictly in React memory.
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [session, setSession] = useState<AdminSession | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);

  const [prefillUsername, setPrefillUsername] = useState<string>(() => readRememberedUsername());
  const [initialRememberMe, setInitialRememberMe] = useState<boolean>(() =>
    Boolean(readRememberedUsername()),
  );

  // Listen to Firebase Auth state for persistent verified admin sessions
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        try {
          await campusApi.ensureAdminProfile(session?.username, session?.displayName);
        } catch {
          // Non-fatal if user is non-admin; DashboardShell surfaces clear permission message
        }
        setSession((prev) => buildFirebaseAdminSession(user, prev));
        setAuthToken((prev) => prev || user.uid);
        setView('authenticated');
      }
      setFirebaseReady(true);
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkBackendStatus = async () => {
    setBootError(null);
    try {
      const status = await authApi.getStatus();
      setAuthConfigured(status.configured);
      setView((current) => (current === 'authenticated' ? 'authenticated' : 'login'));
    } catch (error) {
      const message =
        error instanceof AuthApiError
          ? error.message
          : 'Unable to connect to the COLLEGE PRO authentication service.';
      setBootError(message);
      setView((current) => (current === 'authenticated' ? 'authenticated' : 'error'));
    }
  };

  useEffect(() => {
    if (!firebaseReady) return;
    if (firebaseUser && firebaseUser.emailVerified) return;
    void checkBackendStatus();
  }, [firebaseReady, firebaseUser]);

  const handleGoogleSignIn = async () => {
    setCloudAuthError(null);
    const result = await signInWithPopup(auth, googleAuthProvider);
    const user = result.user;
    if (!user.emailVerified) {
      await signOut(auth);
      throw new Error('A verified Google administrator email is required.');
    }
    setFirebaseUser(user);
    setSession((prev) => buildFirebaseAdminSession(user, prev));
    setAuthToken((prev) => prev || user.uid);
    setNoticeMessage(null);
    setView('authenticated');
  };

  const handleLoginSuccess = (
    token: string,
    verifiedSession: AdminSession,
    rememberMe: boolean,
    username: string,
  ) => {
    setAuthToken(token);
    setSession(verifiedSession);
    setNoticeMessage(null);
    setPrefillUsername(username);
    setInitialRememberMe(rememberMe);
    saveRememberedUsername(rememberMe ? username : null);

    if (auth.currentUser && auth.currentUser.emailVerified) {
      setView('authenticated');
    } else {
      setCloudAuthError(null);
      setView('authorize-cloud');
    }
  };

  const handleAuthorizeCloudClick = async () => {
    setIsAuthorizingCloud(true);
    setCloudAuthError(null);
    try {
      await handleGoogleSignIn();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Unable to authorize cloud database access. Please try again.';
      if (!msg.includes('popup-closed-by-user')) {
        setCloudAuthError(msg);
      }
    } finally {
      setIsAuthorizingCloud(false);
    }
  };

  const handleSignOut = async () => {
    if (authToken && (!firebaseUser || authToken !== firebaseUser.uid)) {
      try {
        await authApi.logout(authToken);
      } catch {
        // Proceed with clearing session even if network drops
      }
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore Firebase sign-out network drop
    }
    setFirebaseUser(null);
    setAuthToken(null);
    setSession(null);
    setNoticeMessage('You have been signed out securely.');
    setView('login');
  };

  const handleSetupComplete = (createdUsername: string) => {
    setAuthConfigured(true);
    setPrefillUsername(createdUsername);
    setNoticeMessage(
      `Administrator account "${createdUsername}" is ready. Sign in below to continue.`,
    );
    setView('login');
  };

  const handleSessionExpired = () => {
    setAuthToken(null);
    setSession(null);
    setNoticeMessage('Your session has expired. Please sign in again.');
    setView('login');
  };

  if (view === 'authenticated' && session && authToken && firebaseUser) {
    return (
      <DashboardShell
        session={session}
        authToken={authToken}
        onSignOut={handleSignOut}
        onSessionExpired={handleSessionExpired}
      />
    );
  }

  return (
    <div className="desktop-canvas-grid min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 lg:p-10">
      {/* Elevated 3D Windows Enterprise Desktop Application Frame */}
      <motion.main
        initial={{ opacity: 0, y: 14, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="enterprise-window-3d w-full max-w-[1080px] overflow-hidden rounded-2xl bg-white"
      >
        {/* Subtle Windows Desktop Application Title Strip */}
        <header className="flex items-center justify-between gap-4 border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-800 text-[10px] font-bold text-white shadow-xs"
            >
              CP
            </span>
            <span className="font-display text-xs font-bold tracking-[0.05em] text-slate-900 whitespace-nowrap shrink-0">
              COLLEGE PRO
            </span>
            <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
              ·
            </span>
            <span className="text-xs font-medium text-slate-600 truncate hidden sm:inline">
              Superior Group of Colleges — Kabirwala
            </span>
          </div>

          <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            Admin Login
          </span>
        </header>

        {/* Balanced 2-Column Enterprise Desktop Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[600px]">
          {/* Left Showcase Panel: Institutional Branding + 3D College Logo Placeholder */}
          <div className="lg:col-span-5 flex flex-col">
            <CollegeBrandPanel />
          </div>

          {/* Right Form Surface: Clean White Workspace */}
          <section
            aria-label="Administrator authentication workspace"
            className="lg:col-span-7 flex flex-col justify-center bg-white px-6 py-10 sm:px-12 lg:px-14"
          >
            <AnimatePresence mode="wait">
              {view === 'loading' && (
                <motion.div
                  key="loading-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-col items-center justify-center py-16 text-center"
                >
                  <Loader2
                    className="h-7 w-7 animate-spin text-emerald-700"
                    aria-hidden="true"
                  />
                  <p className="mt-4 text-sm font-medium text-slate-700">
                    Connecting to authentication service...
                  </p>
                </motion.div>
              )}

              {view === 'error' && (
                <motion.div
                  key="error-view"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[400px] mx-auto space-y-5"
                >
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50/90 p-5 flex items-start gap-3"
                  >
                    <AlertCircle
                      className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-red-900">
                        Authentication Service Unavailable
                      </p>
                      <p className="text-sm text-red-800 leading-relaxed">{bootError}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void checkBackendStatus()}
                    className="btn-emerald-3d w-full h-12 rounded-xl px-6 text-[15px] font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Retry Connection</span>
                  </button>
                </motion.div>
              )}

              {view === 'setup' && (
                <InitialSetupView
                  onSetupComplete={handleSetupComplete}
                  onBackToLogin={() => setView('login')}
                />
              )}

              {view === 'login' && (
                <AdminLoginForm
                  authConfigured={authConfigured}
                  initialUsername={prefillUsername}
                  initialRememberMe={initialRememberMe}
                  noticeMessage={noticeMessage}
                  onLoginSuccess={handleLoginSuccess}
                  onGoogleSignIn={handleGoogleSignIn}
                  onForgotPassword={(currentUser) => {
                    if (currentUser) setPrefillUsername(currentUser);
                    setNoticeMessage(null);
                    setView('forgot-password');
                  }}
                  onRequiresSetup={() => {
                    setAuthConfigured(false);
                    setView('setup');
                  }}
                  onOpenMobilePortal={onOpenMobilePortal}
                />
              )}

              {view === 'authorize-cloud' && session && (
                <motion.div
                  key="authorize-cloud-view"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[400px] mx-auto space-y-6"
                >
                  <div>
                    <p className="text-xs font-medium text-emerald-700">
                      Database Access Verification · Kabirwala Campus
                    </p>
                    <h2 className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] text-slate-900">
                      Verify Administrator Identity
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      Signed in as <span className="font-semibold text-slate-900">{session.username}</span>.
                      Confirm your authorized Google administrator account to unlock persistent campus
                      database records.
                    </p>
                  </div>

                  {cloudAuthError && (
                    <div
                      role="alert"
                      className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                      <span>{cloudAuthError}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={isAuthorizingCloud}
                      onClick={() => void handleAuthorizeCloudClick()}
                      className="btn-emerald-3d w-full h-12 rounded-xl px-6 text-[15px] font-semibold text-white flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-70"
                    >
                      {isAuthorizingCloud ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Authorizing Database Access...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                          <span>Authorize with Google Admin</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isAuthorizingCloud}
                      onClick={() => void handleSignOut()}
                      className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Back to Admin Login</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {view === 'forgot-password' && (
                <ForgotPasswordView
                  initialIdentifier={prefillUsername}
                  onBackToLogin={() => setView('login')}
                />
              )}
            </AnimatePresence>
          </section>
        </div>
      </motion.main>
    </div>
  );
}
