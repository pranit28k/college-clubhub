import type { NextFunction, Request, Response } from 'express';

interface AttemptEntry {
  count: number;
  resetAt: number;
}

export function createLoginRateLimiter(maxAttempts = 25, windowMs = 15 * 60 * 1000) {
  const attempts = new Map<string, AttemptEntry>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV === 'test') {
      next();
      return;
    }

    const key = req.ip || 'unknown';
    const now = Date.now();
    const existing = attempts.get(key);

    if (!existing || now > existing.resetAt) {
      attempts.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxAttempts) {
      const retryAfterSeconds = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: 'Too many login attempts. Please wait a few minutes before trying again.',
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
