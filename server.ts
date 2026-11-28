import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { authProvider } from './server/authProvider.ts';
import {
  checkRateLimit,
  clearRateLimit,
  issueSessionToken,
  recordRateLimitHit,
  revokeSessionToken,
  validateLoginPasswordInput,
  validateNewPasswordInput,
  validateUsernameInput,
  verifySessionToken,
} from './server/authService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getClientKey(req: Request, scope: string, identifier = ''): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'unknown';
  return `${scope}:${ip}:${identifier.trim().toLowerCase()}`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Strict JSON body limit to prevent oversized payload abuse
  app.use(express.json({ limit: '16kb' }));

  // Prevent caching on all authentication API routes
  app.use('/api/auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // 1. Check backend authentication configuration status
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const status = authProvider.getStatus();
    res.json(status);
  });

  // 2. First-run admin setup (atomically disabled once claimed or when .env credentials exist)
  app.post('/api/auth/setup', async (req: Request, res: Response) => {
    const rateKey = getClientKey(req, 'setup');
    const rateCheck = checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many setup attempts. Please wait ${Math.ceil(rateCheck.retryAfterSeconds / 60)} minute(s) before trying again.`,
      });
      return;
    }

    const { username, password, displayName } = (req.body ?? {}) as Record<string, unknown>;
    const usernameErr = validateUsernameInput(username);
    const passwordErr = validateNewPasswordInput(password);

    if (usernameErr || passwordErr) {
      recordRateLimitHit(rateKey);
      res.status(400).json({
        error: usernameErr || passwordErr,
        fieldErrors: {
          ...(usernameErr ? { username: usernameErr } : {}),
          ...(passwordErr ? { password: passwordErr } : {}),
        },
      });
      return;
    }

    const cleanDisplayName =
      typeof displayName === 'string' && displayName.trim().length > 0
        ? displayName.trim().slice(0, 80)
        : undefined;

    const result = await authProvider.claimInitialAdmin({
      username: (username as string).trim(),
      password: password as string,
      displayName: cleanDisplayName,
    });

    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }

    clearRateLimit(rateKey);
    res.status(201).json({
      message: 'Primary administrator account initialized. You may now sign in.',
      username: result.account.username,
    });
  });

  // 3. Admin Login endpoint
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { username, password, rememberMe } = (req.body ?? {}) as Record<string, unknown>;
    const usernameErr = validateUsernameInput(username);
    const passwordErr = validateLoginPasswordInput(password);

    if (usernameErr || passwordErr) {
      res.status(400).json({
        error: 'Please correct the highlighted fields to continue.',
        fieldErrors: {
          ...(usernameErr ? { username: usernameErr } : {}),
          ...(passwordErr ? { password: passwordErr } : {}),
        },
      });
      return;
    }

    const cleanUsername = (username as string).trim();
    const rateKey = getClientKey(req, 'login', cleanUsername);
    const rateCheck = checkRateLimit(rateKey);

    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Account sign-in temporarily paused after repeated failed attempts. Try again in ${Math.ceil(rateCheck.retryAfterSeconds / 60)} minute(s).`,
      });
      return;
    }

    const verification = await authProvider.verifyCredentials(cleanUsername, password as string);

    if (!verification.authenticated || !verification.account) {
      if (verification.reason === 'NOT_CONFIGURED') {
        res.status(503).json({
          code: 'AUTH_NOT_CONFIGURED',
          error:
            'Administrator credentials have not been configured on the server yet. Complete initial setup or configure server environment variables.',
        });
        return;
      }

      recordRateLimitHit(rateKey);
      res.status(401).json({
        error: 'Invalid administrator username or password. Please verify your credentials and try again.',
      });
      return;
    }

    clearRateLimit(rateKey);
    const shouldRemember = Boolean(rememberMe);
    const { token, session } = issueSessionToken(verification.account, shouldRemember);

    res.status(200).json({
      token,
      session,
    });
  });

  // 4. Verify active session (protected)
  app.get('/api/auth/session', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication token required.' });
      return;
    }

    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Session is invalid or has expired.' });
      return;
    }

    res.status(200).json({ session });
  });

  // 5. Logout and revoke active token (protected)
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication token required.' });
      return;
    }

    revokeSessionToken(token);
    res.status(200).json({ message: 'Signed out successfully.' });
  });

  // 6. Forgot Password recovery endpoint
  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const { identifier } = (req.body ?? {}) as Record<string, unknown>;
    const validationErr = validateUsernameInput(identifier);

    if (validationErr) {
      res.status(400).json({
        error: 'Enter a valid administrator username or institutional email address.',
        fieldErrors: { identifier: validationErr },
      });
      return;
    }

    const cleanIdentifier = (identifier as string).trim();
    const rateKey = getClientKey(req, 'reset', cleanIdentifier);
    const rateCheck = checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many password recovery requests. Please wait ${Math.ceil(rateCheck.retryAfterSeconds / 60)} minute(s).`,
      });
      return;
    }

    recordRateLimitHit(rateKey);
    const result = await authProvider.requestPasswordReset(cleanIdentifier);
    res.status(200).json(result);
  });

  // Fallback for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Malformed JSON error handler
  app.use(
    (err: Error & { status?: number }, _req: Request, res: Response, next: express.NextFunction) => {
      if (err && err.status === 400) {
        res.status(400).json({ error: 'Invalid request format.' });
        return;
      }
      next(err);
    },
  );

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Application build not found.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`COLLEGE PRO server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start COLLEGE PRO server:', err);
  process.exit(1);
});
