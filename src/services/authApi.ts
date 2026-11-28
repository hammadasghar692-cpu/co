import {
  AuthApiError,
  type AdminSession,
  type ApiErrorPayload,
  type AuthStatusResponse,
  type ForgotPasswordResponse,
  type LoginPayload,
  type LoginResponse,
  type SetupPayload,
  type SetupResponse,
} from '../types/auth';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  bearerToken?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
  };

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...headers,
        ...(options.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new AuthApiError(
      'Unable to reach the authentication server. Verify that the backend service is running and try again.',
      0,
      'NETWORK_ERROR',
    );
  }

  let data: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errPayload = (data ?? {}) as ApiErrorPayload;
    throw new AuthApiError(
      errPayload.error || 'Authentication request failed. Please try again.',
      response.status,
      errPayload.code,
      errPayload.fieldErrors,
    );
  }

  return data as T;
}

export const authApi = {
  getStatus(): Promise<AuthStatusResponse> {
    return requestJson<AuthStatusResponse>('/api/auth/status', { method: 'GET' });
  },

  setupInitialAdmin(payload: SetupPayload): Promise<SetupResponse> {
    return requestJson<SetupResponse>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: LoginPayload): Promise<LoginResponse> {
    return requestJson<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifySession(bearerToken: string): Promise<{ session: AdminSession }> {
    return requestJson<{ session: AdminSession }>(
      '/api/auth/session',
      { method: 'GET' },
      bearerToken,
    );
  },

  logout(bearerToken: string): Promise<{ message: string }> {
    return requestJson<{ message: string }>(
      '/api/auth/logout',
      { method: 'POST' },
      bearerToken,
    );
  },

  requestPasswordReset(identifier: string): Promise<ForgotPasswordResponse> {
    return requestJson<ForgotPasswordResponse>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
  },
};
