import crypto from 'node:crypto';

export interface AdminAccount {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: 'Campus Administrator';
  campus: string;
  college: string;
  passwordHash: string; // Format: scrypt:<saltHex>:<derivedKeyHex>
}

export interface AuthConfigurationStatus {
  configured: boolean;
  source: 'environment' | 'claimed' | 'unconfigured';
  college: string;
  campus: string;
  providerName: string;
}

export interface AuthVerificationResult {
  authenticated: boolean;
  account?: Omit<AdminAccount, 'passwordHash'>;
  reason?: 'NOT_CONFIGURED' | 'INVALID_CREDENTIALS';
}

export interface PasswordResetRequestResult {
  accepted: boolean;
  referenceId: string;
  message: string;
}

/**
 * Pluggable Backend Authentication Provider Contract.
 *
 * Replace or extend `EnvAndBootstrapAuthProvider` with a database-backed
 * implementation (e.g., PostgreSQL, SQL Server, Active Directory / LDAP)
 * without modifying the Express HTTP layer or React Admin Login module.
 */
export interface AdminAuthProvider {
  readonly providerName: string;
  getStatus(): AuthConfigurationStatus;
  verifyCredentials(username: string, password: string): Promise<AuthVerificationResult>;
  claimInitialAdmin(input: {
    username: string;
    password: string;
    displayName?: string;
    email?: string;
  }): Promise<{ ok: true; account: Omit<AdminAccount, 'passwordHash'> } | { ok: false; error: string }>;
  requestPasswordReset(identifier: string): Promise<PasswordResetRequestResult>;
}

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = {
  N: 16384,
  r: 8,
  p: 1,
};

const COLLEGE_NAME = 'SUPERIOR GROUP OF COLLEGES';
const CAMPUS_NAME = 'KABIRWALA';

// Precomputed valid dummy hash used solely to equalize timing when a username does not exist.
const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH = `scrypt:${DUMMY_SALT}:${crypto
  .scryptSync('timing-equalization-placeholder', DUMMY_SALT, SCRYPT_KEYLEN, SCRYPT_OPTIONS)
  .toString('hex')}`;

export function hashPassword(plainPassword: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(plainPassword, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`scrypt:${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPasswordHash(plainPassword: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      resolve(false);
      return;
    }

    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex || expectedHex.length !== SCRYPT_KEYLEN * 2) {
      resolve(false);
      return;
    }

    crypto.scrypt(plainPassword, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      const expectedBuffer = Buffer.from(expectedHex, 'hex');
      if (expectedBuffer.length !== derivedKey.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expectedBuffer));
    });
  });
}

export class EnvAndBootstrapAuthProvider implements AdminAuthProvider {
  public readonly providerName = 'COLLEGE PRO Secure Auth Service';

  private claimedAdmin: AdminAccount | null = null;
  private claimLock = false;
  private cachedEnvPlaintextHash: { rawSecret: string; hash: string } | null = null;

  private async resolveEnvAccount(): Promise<AdminAccount | null> {
    const envUsername = process.env.ADMIN_USERNAME?.trim();
    const envPasswordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
    const envPassword = process.env.ADMIN_PASSWORD;

    if (!envUsername) {
      return null;
    }

    let passwordHash: string | null = null;
    if (envPasswordHash && envPasswordHash.startsWith('scrypt:')) {
      passwordHash = envPasswordHash;
    } else if (envPassword && envPassword.length > 0) {
      if (this.cachedEnvPlaintextHash?.rawSecret === envPassword) {
        passwordHash = this.cachedEnvPlaintextHash.hash;
      } else {
        const computed = await hashPassword(envPassword);
        this.cachedEnvPlaintextHash = { rawSecret: envPassword, hash: computed };
        passwordHash = computed;
      }
    }

    if (!passwordHash) {
      return null;
    }

    return {
      id: 'env-primary-admin',
      username: envUsername,
      displayName: process.env.ADMIN_DISPLAY_NAME?.trim() || 'Campus Administrator',
      email: process.env.ADMIN_EMAIL?.trim() || `${envUsername}@superior-kabirwala.edu.pk`,
      role: 'Campus Administrator',
      college: COLLEGE_NAME,
      campus: CAMPUS_NAME,
      passwordHash,
    };
  }

  private hasEnvCredentials(): boolean {
    const envUsername = process.env.ADMIN_USERNAME?.trim();
    const envPasswordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
    const envPassword = process.env.ADMIN_PASSWORD;
    return Boolean(
      envUsername &&
        ((envPasswordHash && envPasswordHash.startsWith('scrypt:')) ||
          (envPassword && envPassword.length > 0)),
    );
  }

  public getStatus(): AuthConfigurationStatus {
    if (this.hasEnvCredentials()) {
      return {
        configured: true,
        source: 'environment',
        college: COLLEGE_NAME,
        campus: CAMPUS_NAME,
        providerName: this.providerName,
      };
    }

    if (this.claimedAdmin) {
      return {
        configured: true,
        source: 'claimed',
        college: COLLEGE_NAME,
        campus: CAMPUS_NAME,
        providerName: this.providerName,
      };
    }

    return {
      configured: false,
      source: 'unconfigured',
      college: COLLEGE_NAME,
      campus: CAMPUS_NAME,
      providerName: this.providerName,
    };
  }

  public async claimInitialAdmin(input: {
    username: string;
    password: string;
    displayName?: string;
    email?: string;
  }): Promise<
    { ok: true; account: Omit<AdminAccount, 'passwordHash'> } | { ok: false; error: string }
  > {
    if (this.hasEnvCredentials()) {
      return {
        ok: false,
        error: 'Administrator credentials are already managed via server environment variables.',
      };
    }

    if (this.claimedAdmin || this.claimLock) {
      return {
        ok: false,
        error: 'Initial administrator setup has already been completed and is now locked.',
      };
    }

    this.claimLock = true;
    try {
      const passwordHash = await hashPassword(input.password);
      const account: AdminAccount = {
        id: `admin-${crypto.randomUUID()}`,
        username: input.username,
        displayName: input.displayName?.trim() || 'Campus Administrator',
        email: input.email?.trim() || `${input.username}@superior-kabirwala.edu.pk`,
        role: 'Campus Administrator',
        college: COLLEGE_NAME,
        campus: CAMPUS_NAME,
        passwordHash,
      };

      this.claimedAdmin = account;
      const { passwordHash: _ignored, ...publicAccount } = account;
      return { ok: true, account: publicAccount };
    } finally {
      this.claimLock = false;
    }
  }

  public async verifyCredentials(
    username: string,
    password: string,
  ): Promise<AuthVerificationResult> {
    const activeAccount = (await this.resolveEnvAccount()) ?? this.claimedAdmin;

    if (!activeAccount) {
      await verifyPasswordHash(password, DUMMY_HASH);
      return { authenticated: false, reason: 'NOT_CONFIGURED' };
    }

    const usernameMatches =
      username.trim().toLowerCase() === activeAccount.username.trim().toLowerCase();

    if (!usernameMatches) {
      // Equalize timing against invalid-password checks
      await verifyPasswordHash(password, DUMMY_HASH);
      return { authenticated: false, reason: 'INVALID_CREDENTIALS' };
    }

    const passwordMatches = await verifyPasswordHash(password, activeAccount.passwordHash);
    if (!passwordMatches) {
      return { authenticated: false, reason: 'INVALID_CREDENTIALS' };
    }

    const { passwordHash: _ignored, ...publicAccount } = activeAccount;
    return {
      authenticated: true,
      account: publicAccount,
    };
  }

  public async requestPasswordReset(_identifier: string): Promise<PasswordResetRequestResult> {
    // Standard non-enumerating recovery response.
    // Integrate your SMTP / Campus IT Directory webhook here in production.
    const referenceId = `REQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      accepted: true,
      referenceId,
      message:
        'If an active administrator account matches those details, recovery instructions have been queued for your registered campus IT contact.',
    };
  }
}

export const authProvider: AdminAuthProvider = new EnvAndBootstrapAuthProvider();
