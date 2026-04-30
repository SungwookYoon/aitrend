import { Router } from 'express';
import {
  signInWithGoogleIdToken,
  registerWithEmail,
  signInWithEmail,
} from '../services/auth.js';

export const authRouter = Router();

authRouter.post('/google', async (req, res) => {
  const idToken = String(req.body?.idToken ?? '');
  if (!idToken) return res.status(400).json({ error: 'idToken required' });
  try {
    const r = await signInWithGoogleIdToken(idToken);
    res.json(r);
  } catch (err) {
    console.error('[auth/google]', err);
    res.status(401).json({ error: (err as Error).message });
  }
});

authRouter.post('/register', async (req, res) => {
  try {
    const r = await registerWithEmail({
      email: String(req.body?.email ?? ''),
      password: String(req.body?.password ?? ''),
      name: req.body?.name ? String(req.body.name) : undefined,
    });
    res.json(r);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const r = await signInWithEmail({
      email: String(req.body?.email ?? ''),
      password: String(req.body?.password ?? ''),
    });
    res.json(r);
  } catch (err) {
    res.status(401).json({ error: (err as Error).message });
  }
});

authRouter.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'not signed in' });
  res.json({ user: req.user });
});

authRouter.post('/logout', (_req, res) => {
  // Stateless JWT — nothing to invalidate server-side. Client drops the token.
  res.json({ ok: true });
});

import { db } from '../db/index.js';
import { requireAdmin } from '../middleware/auth.js';

/** Admin lists users with their tier. */
authRouter.get('/users', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, email, name, picture, is_admin, is_pro, pro_until, created_at, last_login_at
         FROM users ORDER BY created_at DESC LIMIT 200`
    )
    .all();
  res.json({ users: rows });
});

/** Admin grants/revokes Pro on any user. */
authRouter.patch('/users/:id/tier', requireAdmin, (req, res) => {
  const id = req.params.id;
  const isPro = req.body?.isPro ? 1 : 0;
  const proUntil = req.body?.proUntil ? String(req.body.proUntil) : null;
  const r = db
    .prepare('UPDATE users SET is_pro = ?, pro_until = ? WHERE id = ?')
    .run(isPro, proUntil, id);
  if (!r.changes) return res.status(404).json({ error: 'user not found' });
  res.json({ ok: true });
});
