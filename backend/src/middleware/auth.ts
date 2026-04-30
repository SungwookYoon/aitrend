import type { Request, Response, NextFunction } from 'express';
import { verifyToken, getUser, type SessionUser } from '../services/auth.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
      userId?: string;
    }
  }
}

/**
 * Soft auth — attaches `req.user` if a valid Bearer token is present, else continues anonymously.
 */
export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const payload = verifyToken(token);
    if (payload?.uid) {
      const user = getUser(payload.uid);
      if (user) {
        req.user = user;
        req.userId = user.id;
      }
    }
  }
  next();
}

/** Hard auth — 401 if not signed in. */
export function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!req.userId) return res.status(401).json({ error: 'sign-in required' });
  next();
}

/** Admin only. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isAdmin) return res.status(403).json({ error: 'admin only' });
  next();
}

/** Pro tier (or admin) only. */
export function requirePro(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'sign-in required' });
  if (!req.user.isPro && !req.user.isAdmin) {
    return res.status(402).json({ error: 'pro plan required', upgrade: '/pricing' });
  }
  next();
}
