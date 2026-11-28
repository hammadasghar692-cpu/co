import { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import type { AdminSession } from '../types/auth';

interface AuthenticatedSessionViewProps {
  session: AdminSession;
  onSignOut: () => Promise<void>;
}

export function AuthenticatedSessionView({
  session,
  onSignOut,
}: AuthenticatedSessionViewProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);

  const formattedExpiry = new Date(session.exp * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <motion.div
      key="authenticated-session-view"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-[400px] mx-auto"
    >
      <div className="mb-7">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-medium text-emerald-700">
          Authenticated Session · Kabirwala Campus
        </p>
        <h2 className="mt-1.5 font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900">
          Admin Access Verified
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Your server-signed session is active. Future COLLEGE PRO management modules
          will mount into this authenticated desktop workspace.
        </p>
      </div>

      {/* Session Summary List */}
      <dl className="divide-y divide-slate-200/80 border-y border-slate-200/80 text-sm mb-7">
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">Administrator</dt>
          <dd className="font-semibold text-slate-900 truncate">{session.username}</dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">Role</dt>
          <dd className="font-medium text-slate-800">{session.role}</dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">Institution</dt>
          <dd className="font-medium text-slate-800 text-right">
            Superior Group of Colleges · Kabirwala
          </dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">Session Duration</dt>
          <dd className="font-medium text-slate-800">
            {session.rememberMe ? 'Extended (7 Days)' : 'Standard (8 Hours)'}
          </dd>
        </div>
        <div className="py-3 flex items-center justify-between gap-4">
          <dt className="text-slate-500">Valid Until</dt>
          <dd className="font-mono text-xs font-medium text-slate-700 tabular-nums">
            {formattedExpiry}
          </dd>
        </div>
      </dl>

      <div className="space-y-4">
        <button
          type="button"
          onClick={handleSignOut}
          disabled={isSigningOut}
          className="w-full h-12 rounded-xl border border-emerald-800/20 bg-white px-6 text-[15px] font-semibold text-emerald-900 hover:bg-emerald-50 hover:border-emerald-700/40 flex items-center justify-center gap-2.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-65"
        >
          {isSigningOut ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Revoking Session...</span>
            </>
          ) : (
            <>
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>Sign Out Securely</span>
            </>
          )}
        </button>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>Token stored strictly in memory and revoked upon sign out</span>
        </div>
      </div>
    </motion.div>
  );
}
