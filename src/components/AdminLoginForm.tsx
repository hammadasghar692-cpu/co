import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import { authApi } from '../services/authApi';
import { AuthApiError, type AdminSession } from '../types/auth';

interface AdminLoginFormProps {
  authConfigured: boolean;
  initialUsername: string;
  initialRememberMe: boolean;
  noticeMessage?: string | null;
  onLoginSuccess: (token: string, session: AdminSession, rememberMe: boolean, username: string) => void;
  onGoogleSignIn: () => Promise<void>;
  onForgotPassword: (prefillUsername: string) => void;
  onRequiresSetup: () => void;
  onOpenMobilePortal?: () => void;
}

interface FormFieldErrors {
  username?: string;
  password?: string;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._@-]{3,64}$/;

export function AdminLoginForm({
  authConfigured,
  initialUsername,
  initialRememberMe,
  noticeMessage,
  onLoginSuccess,
  onGoogleSignIn,
  onForgotPassword,
  onRequiresSetup,
  onOpenMobilePortal,
}: AdminLoginFormProps) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(initialRememberMe);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    setFormError(null);
    setIsGoogleSigningIn(true);
    try {
      await onGoogleSignIn();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Unable to complete Google administrator sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        setFormError(msg);
      }
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const validateFields = (): FormFieldErrors => {
    const errors: FormFieldErrors = {};
    const trimmedUser = username.trim();

    if (!trimmedUser) {
      errors.username = 'Please enter your administrator username.';
    } else if (trimmedUser.length < 3) {
      errors.username = 'Username must be at least 3 characters.';
    } else if (!USERNAME_REGEX.test(trimmedUser)) {
      errors.username =
        'Username may only include letters, numbers, dots, underscores, hyphens, or @.';
    }

    if (!password) {
      errors.password = 'Please enter your password.';
    } else if (password.length > 128) {
      errors.password = 'Password exceeds maximum allowed length.';
    }

    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const validationErrors = validateFields();
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanUsername = username.trim();
      const response = await authApi.login({
        username: cleanUsername,
        password,
        rememberMe,
      });

      setPassword('');
      onLoginSuccess(response.token, response.session, rememberMe, cleanUsername);
    } catch (error) {
      if (error instanceof AuthApiError) {
        if (error.code === 'AUTH_NOT_CONFIGURED') {
          onRequiresSetup();
          return;
        }
        if (error.fieldErrors) {
          setFieldErrors(error.fieldErrors);
        }
        setFormError(error.message);
      } else {
        setFormError('An unexpected error occurred while signing in. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key="admin-login-form"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-[400px] mx-auto"
    >
      {/* Header */}
      <div className="mb-8">
        <p className="text-xs font-medium text-emerald-700">
          Administrator Portal · Kabirwala Campus
        </p>
        <h2 className="mt-1.5 font-display text-2xl sm:text-[28px] font-bold tracking-[-0.02em] text-slate-900">
          Admin Sign In
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Enter your authorized campus administrator credentials to access COLLEGE PRO.
        </p>
      </div>

      {/* Inline First-Run Setup Notice when no server credentials are configured yet */}
      {!authConfigured && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50/75 px-4 py-3.5 text-sm text-emerald-950"
        >
          <p className="font-semibold text-emerald-950">
            First-Run Server Setup Required
          </p>
          <p className="mt-1 text-xs leading-relaxed text-emerald-900/80">
            No administrator credentials are configured in server secrets yet. Initialize
            the primary admin account to enable login.
          </p>
          <button
            type="button"
            onClick={onRequiresSetup}
            className="mt-2.5 inline-flex items-center text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            Initialize Admin Account
          </button>
        </div>
      )}

      {/* Confirmation Notice (e.g., right after initial setup or sign out) */}
      {noticeMessage && !formError && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900"
        >
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
            aria-hidden="true"
          />
          <span>{noticeMessage}</span>
        </div>
      )}

      {/* Server / Authentication Error Alert */}
      {formError && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Admin Username Field */}
        <div>
          <label
            htmlFor="admin-username"
            className="block text-sm font-semibold text-slate-800 mb-2"
          >
            Admin Username
          </label>
          <div className="relative">
            <User
              className={`pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 transition-colors ${
                fieldErrors.username ? 'text-red-500' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <input
              id="admin-username"
              name="username"
              type="text"
              autoComplete="username"
              autoFocus
              disabled={isSubmitting}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (fieldErrors.username) {
                  setFieldErrors((prev) => ({ ...prev, username: undefined }));
                }
                if (formError) setFormError(null);
              }}
              aria-invalid={Boolean(fieldErrors.username)}
              aria-describedby={fieldErrors.username ? 'admin-username-error' : undefined}
              placeholder="e.g. principal.kabirwala"
              className={`input-enterprise w-full h-12 rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
                fieldErrors.username
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-300/90 hover:border-emerald-700/50 focus:border-emerald-700'
              }`}
            />
          </div>
          {fieldErrors.username && (
            <p
              id="admin-username-error"
              role="alert"
              className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.username}</span>
            </p>
          )}
        </div>

        {/* Password Field + Show/Hide Toggle */}
        <div>
          <label
            htmlFor="admin-password"
            className="block text-sm font-semibold text-slate-800 mb-2"
          >
            Password
          </label>
          <div className="relative">
            <Lock
              className={`pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 transition-colors ${
                fieldErrors.password ? 'text-red-500' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <input
              id="admin-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              disabled={isSubmitting}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
                if (formError) setFormError(null);
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'admin-password-error' : undefined}
              placeholder="Enter your password"
              className={`input-enterprise w-full h-12 rounded-xl border bg-white pl-11 pr-12 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
                fieldErrors.password
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-300/90 hover:border-emerald-700/50 focus:border-emerald-700'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={isSubmitting}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors disabled:opacity-50"
            >
              {showPassword ? (
                <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p
              id="admin-password-error"
              role="alert"
              className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.password}</span>
            </p>
          )}
        </div>

        {/* Remember Me & Forgot Password Row */}
        <div className="flex items-center justify-between gap-4 pt-0.5">
          <label
            htmlFor="remember-me"
            className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[40px]"
          >
            <span className="relative flex h-5 w-5 items-center justify-center">
              <input
                id="remember-me"
                type="checkbox"
                checked={rememberMe}
                disabled={isSubmitting}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="peer sr-only"
              />
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-300 bg-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] transition-all peer-checked:border-emerald-700 peer-checked:bg-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600 peer-focus-visible:ring-offset-2">
                {rememberMe && (
                  <Check className="h-3.5 w-3.5 text-white stroke-[3]" aria-hidden="true" />
                )}
              </span>
            </span>
            <span className="text-sm font-medium text-slate-700">Remember Me</span>
          </label>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onForgotPassword(username.trim())}
            className="min-h-[40px] px-1 text-sm font-semibold text-emerald-700 hover:text-emerald-900 hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Forgot Password?
          </button>
        </div>

        {/* Tactile 3D Secure Login Button with Loading Indicator */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting || isGoogleSigningIn}
            className="btn-emerald-3d w-full h-12 rounded-xl px-6 text-[15px] font-semibold text-white flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75 whitespace-nowrap"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>Secure Login</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Secondary Cloud Admin Sign-In */}
      <div className="mt-5">
        <div className="relative flex items-center justify-center my-4">
          <div className="w-full border-t border-slate-200" />
          <span className="bg-white px-3 text-[11px] font-medium text-slate-400 whitespace-nowrap">
            or sign in with authorized account
          </span>
          <div className="w-full border-t border-slate-200" />
        </div>

        <button
          type="button"
          disabled={isSubmitting || isGoogleSigningIn}
          onClick={() => void handleGoogleClick()}
          className="w-full h-11 rounded-xl border border-slate-300/90 bg-white hover:border-emerald-700/60 hover:bg-emerald-50/40 px-4 text-sm font-semibold text-slate-800 flex items-center justify-center gap-2.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isGoogleSigningIn ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-emerald-700" aria-hidden="true" />
              <span>Verifying Google Account...</span>
            </>
          ) : (
            <>
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
              <span>Continue with Google Admin</span>
            </>
          )}
        </button>
      </div>

      {/* Subtle Institutional Footer */}
      <div className="mt-7 pt-5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs text-slate-500">
        <span>Authorized Staff Only</span>
        {onOpenMobilePortal ? (
          <button
            type="button"
            onClick={onOpenMobilePortal}
            className="font-semibold text-emerald-700 hover:text-emerald-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open COLLEGE PRO MOBILE
          </button>
        ) : (
          <span className="whitespace-nowrap shrink-0">COLLEGE PRO Desktop</span>
        )}
      </div>
    </motion.div>
  );
}
