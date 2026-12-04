import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';
import type { PrimaryRole, UserRecord } from '../types/auth.js';
import { buildAuthenticatedUser } from '../utils/userMapper.js';

export const SESSION_COOKIE_NAME = 'clgclub_session';

interface SessionPayload {
  sub: string;
}

export function signSessionToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  };
}

export function requireAuth(db: DatabaseSync) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const token = cookieToken || bearerToken;

    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as SessionPayload;
      if (!decoded?.sub) {
        res.status(401).json({ error: 'Invalid session token.' });
        return;
      }

      const user = db
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .get(decoded.sub) as UserRecord | undefined;

      if (!user) {
        res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
        res.status(401).json({ error: 'Account no longer exists.' });
        return;
      }

      if (user.account_status !== 'ACTIVE') {
        res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
        res.status(403).json({ error: 'Account is deactivated. Contact administration.' });
        return;
      }

      req.user = buildAuthenticatedUser(db, user);
      next();
    } catch {
      res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }
  };
}

export function requireRole(...allowedRoles: PrimaryRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!allowedRoles.includes(req.user.primary_role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }

    next();
  };
}

export function requireClubPresident(clubIdParam = 'clubId') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (req.user.primary_role !== 'STUDENT') {
      res.status(403).json({
        error: 'Only students with an active club president assignment may access this workspace.',
      });
      return;
    }

    const rawClubId = req.params[clubIdParam];
    const clubId = Array.isArray(rawClubId) ? rawClubId[0] : rawClubId;

    if (!clubId) {
      res.status(400).json({ error: 'Club identifier is required.' });
      return;
    }

    const isPresidentOfClub = req.user.leadershipAssignments.some(
      (assignment) =>
        assignment.club_id === clubId &&
        assignment.position.toUpperCase() === 'PRESIDENT' &&
        assignment.status === 'ACTIVE'
    );

    if (!isPresidentOfClub) {
      res.status(403).json({
        error: `Access denied. You do not hold active Club President permissions for "${clubId}".`,
      });
      return;
    }

    next();
  };
}
