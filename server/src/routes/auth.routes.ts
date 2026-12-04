import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  getCookieOptions,
  requireAuth,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '../middleware/auth.js';
import { createLoginRateLimiter } from '../middleware/rateLimit.js';
import type { UserRecord } from '../types/auth.js';
import { buildAuthenticatedUser } from '../utils/userMapper.js';

const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const updateProfileSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
    department: z.string().trim().min(2, 'Department must be at least 2 characters.').max(100).optional(),
    profile_image: z
      .string()
      .trim()
      .url('Profile image must be a valid URL.')
      .or(z.literal(''))
      .nullable()
      .optional(),
    currentPassword: z.string().min(1).optional(),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long.')
      .max(128)
      .optional(),
  })
  .refine(
    (data) => {
      if (data.newPassword && !data.currentPassword) return false;
      return true;
    },
    { message: 'Current password is required to set a new password.', path: ['currentPassword'] }
  );

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();
  const loginLimiter = createLoginRateLimiter();

  router.post('/login', loginLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid login payload.',
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const user = db
      .prepare('SELECT * FROM users WHERE lower(email) = ? LIMIT 1')
      .get(email) as UserRecord | undefined;

    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const passwordMatches = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!passwordMatches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.account_status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Your account has been deactivated. Please contact your college administrator.',
      });
      return;
    }

    const token = signSessionToken(user.id);
    res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions());
    res.status(200).json({ user: buildAuthenticatedUser(db, user) });
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.status(200).json({ message: 'Logged out successfully.' });
  });

  router.get('/me', requireAuth(db), (req, res) => {
    res.status(200).json({ user: req.user });
  });

  router.patch('/profile', requireAuth(db), async (req, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid profile update data.',
      });
      return;
    }

    const currentUser = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(req.user!.id) as UserRecord | undefined;

    if (!currentUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    let nextPasswordHash = currentUser.password_hash;
    if (parsed.data.newPassword) {
      const validCurrent = await bcrypt.compare(
        parsed.data.currentPassword!,
        currentUser.password_hash
      );
      if (!validCurrent) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
      nextPasswordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    }

    const nextFullName = parsed.data.full_name ?? currentUser.full_name;
    const nextDepartment = parsed.data.department ?? currentUser.department;
    const nextProfileImage =
      parsed.data.profile_image === undefined
        ? currentUser.profile_image
        : parsed.data.profile_image || null;

    db.prepare(
      `UPDATE users
       SET full_name = ?, department = ?, profile_image = ?, password_hash = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    ).run(nextFullName, nextDepartment, nextProfileImage, nextPasswordHash, currentUser.id);

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(currentUser.id) as unknown as UserRecord;

    res.status(200).json({ user: buildAuthenticatedUser(db, updated) });
  });

  return router;
}
