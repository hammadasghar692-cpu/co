import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  GraduationCap,
  Loader2,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import { mobilePortalApi } from '../../services/mobilePortalApi';
import type { MobileAccountRecord, MobileUserRole } from '../../types/campus';
import { ParentMobileDashboard } from './ParentMobileDashboard';
import { StudentMobileDashboard } from './StudentMobileDashboard';
import { TeacherMobileDashboard } from './TeacherMobileDashboard';

interface MobilePortalAppProps {
  onOpenAdminDesktop?: () => void;
}

const ROLE_CARDS: ReadonlyArray<{
  role: MobileUserRole;
  title: string;
  description: string;
  icon: typeof BookOpen;
}> = [
  {
    role: 'teacher',
    title: 'Teacher',
    description: 'Mark daily attendance, enter exam marks, and review assigned classes.',
    icon: BookOpen,
  },
  {
    role: 'parent',
    title: 'Parent',
    description: 'Track child attendance, fee vouchers, exam grades, and campus notices.',
    icon: Users,
  },
  {
    role: 'student',
    title: 'Student',
    description: 'View class timetable, attendance, examination results, and fee status.',
    icon: UserCheck,
  },
];

function roleLabel(role: MobileUserRole): string {
  if (role === 'teacher') return 'Teacher';
  if (role === 'parent') return 'Parent';
  return 'Student';
}

export function MobilePortalApp({ onOpenAdminDesktop }: MobilePortalAppProps) {
  const isNative = Capacitor.isNativePlatform();
  const [selectedRole, setSelectedRole] = useState<MobileUserRole>('teacher');
  const [account, setAccount] = useState<MobileAccountRecord | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Restore an existing verified mobile session on mount
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user || !user.emailVerified) {
        setAccount(null);
        setInitializing(false);
        return;
      }

      try {
        const resolved = await mobilePortalApi.resolveCurrentMobileAccount();
        if (resolved && resolved.active) {
          setAccount(resolved);
          setSelectedRole(resolved.role);
        } else {
          setAccount(null);
        }
      } catch {
        setAccount(null);
      } finally {
        setInitializing(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleGoogleRoleSignIn = async () => {
    setAuthError(null);
    setStatusMessage(null);
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const user = result.user;
      if (!user.emailVerified || !user.email) {
        await signOut(auth);
        setAuthError('A verified Google email address is required to sign in.');
        return;
      }

      const resolved = await mobilePortalApi.resolveCurrentMobileAccount();
      if (!resolved) {
        await signOut(auth);
        setAuthError(
          `No mobile access profile is assigned to ${user.email}. Ask the Campus Administrator to register your email under Mobile Access.`,
        );
        return;
      }

      if (!resolved.active) {
        await signOut(auth);
        setAuthError(
          `Mobile access for ${user.email} is currently disabled by the Campus Administrator.`,
        );
        return;
      }

      if (resolved.role !== selectedRole) {
        await signOut(auth);
        setAuthError(
          `${user.email} is registered as a ${roleLabel(resolved.role)} account. Select "${roleLabel(resolved.role)}" and sign in again.`,
        );
        return;
      }

      setAccount(resolved);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Unable to complete Google sign-in. Please try again.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      // Clear local state regardless of network drop
    }
    setAccount(null);
    setAuthError(null);
    setStatusMessage('Signed out of COLLEGE PRO MOBILE securely.');
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#F2F6F3] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-700" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-700">
          Connecting to COLLEGE PRO MOBILE...
        </p>
      </div>
    );
  }

  if (account && account.active) {
    if (account.role === 'teacher') {
      return <TeacherMobileDashboard account={account} onSignOut={handleSignOut} />;
    }
    if (account.role === 'parent') {
      return <ParentMobileDashboard account={account} onSignOut={handleSignOut} />;
    }
    return <StudentMobileDashboard account={account} onSignOut={handleSignOut} />;
  }

  return (
    <div className="min-h-screen bg-[#F2F6F3] flex flex-col">
      {/* Top Institutional Banner */}
      <header className="bg-[#053b29] text-white border-b border-emerald-900">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-white/12 border border-white/15 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4 text-emerald-200" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold tracking-[0.03em] truncate">
                COLLEGE PRO MOBILE
              </p>
              <p className="text-[11px] text-emerald-200/85 truncate">
                Superior Group of Colleges · Kabirwala Campus
              </p>
            </div>
          </div>

          {!isNative && onOpenAdminDesktop && (
            <button
              type="button"
              onClick={onOpenAdminDesktop}
              className="min-h-[40px] px-3 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Desktop</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Role Selection & Google Sign-In Workspace */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-white border border-slate-200/90 shadow-sm">
          {/* Left Institutional Summary */}
          <aside className="lg:col-span-5 bg-[#053b29] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-xl bg-white/12 border border-white/15 flex items-center justify-center">
                <GraduationCap className="h-6 w-6 text-emerald-200" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-300">
                  Unified Android & Mobile Web Portal
                </p>
                <h1 className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] leading-tight">
                  One Campus App for Teachers, Parents & Students
                </h1>
                <p className="mt-2.5 text-sm text-emerald-100/80 leading-relaxed">
                  Connected live to the Superior Group of Colleges — Kabirwala Cloud Firestore database with role-isolated access.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-white/15 text-xs text-emerald-200/80 space-y-1">
              <p className="font-semibold text-white">Verified Institutional Access</p>
              <p>Sign in with the Google email assigned by your Campus Administrator.</p>
            </div>
          </aside>

          {/* Right Role Selector + Auth Form */}
          <section className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-5">
            <div>
              <p className="text-xs font-semibold text-emerald-700">Step 1 · Select Your Role</p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900">
                Sign in to COLLEGE PRO MOBILE
              </h2>
            </div>

            {statusMessage && !authError && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-900 flex items-start gap-2.5"
              >
                <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            {/* 3 Role Cards */}
            <div className="space-y-2.5" role="radiogroup" aria-label="Select mobile portal role">
              {ROLE_CARDS.map((card) => {
                const Icon = card.icon;
                const active = selectedRole === card.role;
                return (
                  <button
                    key={card.role}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setSelectedRole(card.role);
                      setAuthError(null);
                    }}
                    className={`w-full min-h-[64px] text-left rounded-xl border p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-700 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-emerald-700/45 hover:bg-slate-50/60'
                    }`}
                  >
                    <div
                      className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">{card.title} Portal</p>
                      <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                        {card.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Google Sign-In CTA */}
            <div className="pt-1 space-y-3">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleRoleSignIn()}
                className="w-full min-h-[48px] rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-5 text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-65"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Verifying {roleLabel(selectedRole)} Account...</span>
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.94H1.29v3.09A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.3a7.21 7.21 0 0 1 0-4.6V6.61H1.29a12 12 0 0 0 0 10.78l3.99-3.09Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61L5.28 9.7c.95-2.83 3.6-4.95 6.72-4.95Z"
                      />
                    </svg>
                    <span>Continue with Google as {roleLabel(selectedRole)}</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 text-center">
                Only Google accounts pre-assigned by the Kabirwala Campus Administrator can sign in.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
