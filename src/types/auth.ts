export interface AuthStatusResponse {
  configured: boolean;
  source: 'environment' | 'claimed' | 'unconfigured';
  college: string;
  campus: string;
  providerName: string;
}

export interface AdminSession {
  sub: string;
  username: string;
  displayName: string;
  email: string;
  role: 'Campus Administrator';
  college: string;
  campus: string;
  rememberMe: boolean;
  iat: number;
  exp: number;
  jti: string;
}

export interface LoginPayload {
  username: string;
  password: string;
  rememberMe: boolean;
}

export interface LoginResponse {
  token: string;
  session: AdminSession;
}

export interface SetupPayload {
  username: string;
  password: string;
  displayName?: string;
}

export interface SetupResponse {
  message: string;
  username: string;
}

export interface ForgotPasswordResponse {
  accepted: boolean;
  referenceId: string;
  message: string;
}

export interface ApiErrorPayload {
  error?: string;
  code?: string;
  fieldErrors?: Record<string, string>;
}

export class AuthApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}
