import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  User,
} from 'lucide-react';
import { authApi } from '../services/authApi';
import { AuthApiError, type ForgotPasswordResponse } from '../types/auth';

interface ForgotPasswordViewProps {
  initialIdentifier: string;
  onBackToLogin: () => void;
}

const IDENTIFIER_REGEX = /^[a-zA-Z0-9._@-]{3,64}$/;

export function ForgotPasswordView({
  initialIdentifier,
  onBackToLogin,
}: ForgotPasswordViewProps) {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<ForgotPasswordResponse | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setFieldError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setFieldError('Please enter your administrator username or institutional email.');
      return;
    }
    if (!IDENTIFIER_REGEX.test(trimmed)) {
      setFieldError('Enter a valid username or institutional email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authApi.requestPasswordReset(trimmed);
      setResult(response);
    } catch (error) {
      if (error instanceof AuthApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to submit password recovery request right now.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key="forgot-password-view"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-[400px] mx-auto"
    >
      <button
        type="button"
        onClick={onBackToLogin}
        className="mb-6 inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold text-emerald-700 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Admin Sign In</span>
      </button>

      <div className="mb-7">
        <p className="text-xs font-medium text-emerald-700">
          Account Recovery · Kabirwala Campus
        </p>
        <h2 className="mt-1.5 font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900">
          Reset Admin Password
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Enter your administrator username or campus email to initiate an IT-verified
          password reset request.
        </p>
      </div>

      {result ? (
        <div className="space-y-6">
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-5 space-y-3"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-emerald-950">
                  Recovery Request Recorded
                </p>
                <p className="text-sm leading-relaxed text-emerald-900/85">
                  {result.message}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-emerald-200/80 flex items-center justify-between text-xs text-emerald-800">
              <span>Reference Number</span>
              <span className="font-mono font-medium tabular-nums">
                {result.referenceId}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToLogin}
            className="btn-emerald-3d w-full h-12 rounded-xl px-6 text-[15px] font-semibold text-white flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
          >
            <span>Return to Admin Sign In</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {serverError && (
            <div
              role="alert"
              aria-live="assertive"
              className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <span>{serverError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="recovery-identifier"
              className="block text-sm font-semibold text-slate-800 mb-2"
            >
              Username or Institutional Email
            </label>
            <div className="relative">
              <User
                className={`pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 ${
                  fieldError ? 'text-red-500' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <input
                id="recovery-identifier"
                type="text"
                autoFocus
                disabled={isSubmitting}
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (fieldError) setFieldError(null);
                  if (serverError) setServerError(null);
                }}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? 'recovery-identifier-error' : undefined}
                placeholder="e.g. admin@superior-kabirwala.edu.pk"
                className={`input-enterprise w-full h-12 rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:bg-slate-50 ${
                  fieldError
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-300/90 hover:border-emerald-700/50 focus:border-emerald-700'
                }`}
              />
            </div>
            {fieldError && (
              <p
                id="recovery-identifier-error"
                role="alert"
                className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{fieldError}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-emerald-3d w-full h-12 rounded-xl px-6 text-[15px] font-semibold text-white flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Submitting Request...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>Request Password Reset</span>
              </>
            )}
          </button>
        </form>
      )}
    </motion.div>
  );
}
