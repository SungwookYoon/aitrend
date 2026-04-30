import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { config } from '../config.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

const googleClient = config.googleClientId ? new OAuth2Client(config.googleClientId) : null;

export type SessionUser = {
  id: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  isAdmin: boolean;
  isPro: boolean;
  proUntil: string | null;
};

export type SignInResult = {
  token: string;
  user: SessionUser;
};

const SESSION_TTL_DAYS = config.sessionDays;

function issueToken(userId: string): string {
  return jwt.sign({ uid: userId }, config.sessionSecret, {
    expiresIn: `${SESSION_TTL_DAYS}d`,
    algorithm: 'HS256',
  });
}

export function verifyToken(token: string): { uid: string } | null {
  try {
    const payload = jwt.verify(token, config.sessionSecret) as { uid: string };
    return payload;
  } catch {
    return null;
  }
}

/**
 * Verify a Google ID token (received from @react-oauth/google), upsert the user,
 * and return our own session JWT.
 */
export async function signInWithGoogleIdToken(idToken: string): Promise<SignInResult> {
  if (!googleClient) {
    throw new Error('Google SSO is not configured (set GOOGLE_CLIENT_ID)');
  }
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: config.googleClientId,
  });
  const payload = ticket.getPayload();
  if (!payload?.sub) throw new Error('Invalid Google ID token');

  const sub = payload.sub;
  const email = payload.email ?? null;
  const name = payload.name ?? null;
  const picture = payload.picture ?? null;

  const existing = db
    .prepare('SELECT id FROM users WHERE google_sub = ?')
    .get(sub) as { id: string } | undefined;

  let userId: string;
  const isAdmin = isAdminEmail(email) ? 1 : 0;
  if (!existing) {
    userId = nanoid();
    db.prepare(
      `INSERT INTO users (id, google_sub, email, name, picture, is_admin, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
    ).run(userId, sub, email, name, picture, isAdmin);
  } else {
    userId = existing.id;
    // Re-evaluate admin status on every login so a config change (set ADMIN_EMAIL
    // for an existing user) takes effect without a manual DB edit.
    db.prepare(
      `UPDATE users SET email = ?, name = ?, picture = ?, is_admin = ?, last_login_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(email, name, picture, isAdmin, userId);
  }

  const user = getUser(userId);
  if (!user) throw new Error('failed to load user');
  return { token: issueToken(userId), user };
}

function isAdminEmail(email: string | null | undefined): boolean {
  if (!config.adminEmail || !email) return false;
  return email.toLowerCase() === config.adminEmail;
}

/** Sign up with email + password. Returns a fresh session JWT. */
export async function registerWithEmail(args: {
  email: string;
  password: string;
  name?: string;
}): Promise<SignInResult> {
  const email = args.email.trim().toLowerCase();
  const password = args.password ?? '';
  const name = args.name?.trim() || null;

  if (!email || !EMAIL_RE.test(email)) throw new Error('invalid email');
  if (password.length < MIN_PASSWORD) {
    throw new Error(`password must be at least ${MIN_PASSWORD} characters`);
  }

  // If a Google-only account exists with this email, attach a password to it
  // so the same account can be reached via either method.
  const existing = db
    .prepare('SELECT id, password_hash FROM users WHERE LOWER(email) = ?')
    .get(email) as { id: string; password_hash: string | null } | undefined;

  const hash = await bcrypt.hash(password, 10);

  let userId: string;
  if (existing) {
    if (existing.password_hash) {
      throw new Error('email already registered');
    }
    db.prepare(
      'UPDATE users SET password_hash = ?, name = COALESCE(name, ?), last_login_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).run(hash, name, existing.id);
    userId = existing.id;
  } else {
    userId = nanoid();
    const isAdmin = isAdminEmail(email) ? 1 : 0;
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, is_admin, last_login_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
    ).run(userId, email, name, hash, isAdmin);
  }

  const user = getUser(userId);
  if (!user) throw new Error('failed to create user');
  return { token: issueToken(userId), user };
}

/** Sign in with email + password. */
export async function signInWithEmail(args: {
  email: string;
  password: string;
}): Promise<SignInResult> {
  const email = args.email.trim().toLowerCase();
  const password = args.password ?? '';
  if (!email || !password) throw new Error('email and password required');

  const row = db
    .prepare(
      'SELECT id, email, name, picture, password_hash, is_admin FROM users WHERE LOWER(email) = ?'
    )
    .get(email) as
    | {
        id: string;
        email: string;
        name: string | null;
        picture: string | null;
        password_hash: string | null;
        is_admin: number;
      }
    | undefined;

  if (!row || !row.password_hash) throw new Error('invalid email or password');
  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) throw new Error('invalid email or password');

  db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(row.id);
  const user = getUser(row.id);
  if (!user) throw new Error('failed to load user');
  return { token: issueToken(row.id), user };
}

export function getUser(userId: string): SessionUser | null {
  const row = db
    .prepare(
      'SELECT id, email, name, picture, is_admin, is_pro, pro_until FROM users WHERE id = ?'
    )
    .get(userId) as
    | {
        id: string;
        email: string | null;
        name: string | null;
        picture: string | null;
        is_admin: number;
        is_pro: number | null;
        pro_until: string | null;
      }
    | undefined;
  if (!row) return null;

  // Pro is also automatic if is_admin=1 (admin gets all Pro features).
  let isPro = !!row.is_pro || !!row.is_admin;
  // Pro_until expiration check
  if (isPro && row.pro_until && !row.is_admin) {
    const expiresAt = Date.parse(row.pro_until);
    if (Number.isFinite(expiresAt) && expiresAt < Date.now()) isPro = false;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture,
    isAdmin: !!row.is_admin,
    isPro,
    proUntil: row.pro_until,
  };
}
