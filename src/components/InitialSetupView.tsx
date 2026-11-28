import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldPlus,
  User,
} from 'lucide-react';
import { authApi } from '../services/authApi';
import { AuthApiError } from '../types/auth';

interface InitialSetupViewProps {
  onSetupComplete: (createdUsername: string) => void;
  onBackToLogin: () => void;
}

interface SetupFieldErrors {
  username?: string;
  password?: string;
  confirmPassword?: string;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._@-]{3,64}$/;

export function InitialSetupView({
  onSetupComplete,
  onBackToLogin,
}: InitialSetupViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SetupFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const validate = (): SetupFieldErrors => {
    const errors: SetupFieldErrors = {};
    const trimmed = username.trim();

    if (!trimmed) {
      errors.username = 'Choose an administrator username.';
    } else if (!USERNAME_REGEX.test(trimmed)) {
      errors.username =
        'Use 3–64 characters: letters, numbers, dots, underscores, hyphens, or @.';
    }

    if (!password) {
      errors.password = 'Create a strong administrator password.';
    } else if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      errors.password = 'Password must include at least one letter and one number.';
    }

    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authApi.setupInitialAdmin({
        username: username.trim(),
        password,
      });
      setPassword('');
      setConfirmPassword('');
      onSetupComplete(response.username);
    } catch (error) {
      if (error instanceof AuthApiError) {
        if (error.fieldErrors) {
          setFieldErrors(error.fieldErrors);
        }
        setServerError(error.message);
      } else {
        setServerError('Unable to initialize the administrator account.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key="initial-setup-view"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-[400px] mx-auto"
    >
      <button
        type="button"
        onClick={onBackToLogin}
        className="mb-5 inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold text-emerald-700 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Admin Sign In</span>
      </button>

      <div className="mb-7">
        <p className="text-xs font-medium text-emerald-700">
          First-Run Server Initialization · Kabirwala Campus
        </p>
        <h2 className="mt-1.5 font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900">
          Initialize Admin Account
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          No server-side admin credentials are configured in environment secrets yet.
          Claim the primary administrator account once to secure this server, then sign in.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="setup-username"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            Primary Admin Username
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="setup-username"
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
              }}
              placeholder="e.g. admin.kabirwala"
              className={`input-enterprise w-full h-11 rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                fieldErrors.username
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-300/90 focus:border-emerald-700'
              }`}
            />
          </div>
          {fieldErrors.username && (
            <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.username}</span>
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="setup-password"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            Create Password
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="setup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              disabled={isSubmitting}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="Minimum 8 chars with letters & numbers"
              className={`input-enterprise w-full h-11 rounded-xl border bg-white pl-11 pr-12 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                fieldErrors.password
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-300/90 focus:border-emerald-700'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={isSubmitting}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.password}</span>
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="setup-confirm-password"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            Confirm Password
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="setup-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              disabled={isSubmitting}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
              placeholder="Re-enter password"
              className={`input-enterprise w-full h-11 rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                fieldErrors.confirmPassword
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-300/90 focus:border-emerald-700'
              }`}
            />
          </div>
          {fieldErrors.confirmPassword && (
            <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.confirmPassword}</span>
            </p>
          )}
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-emerald-3d w-full h-12 rounded-xl px-6 text-[15px] font-semibold text-white flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-75"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Securing Credentials...</span>
              </>
            ) : (
              <>
                <ShieldPlus className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>Initialize & Continue to Login</span>
              </>
            )}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
