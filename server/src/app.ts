import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { DatabaseSync } from 'node:sqlite';
import { env } from './config/env.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createDashboardRouter } from './routes/dashboard.routes.js';
import { createClubsRouter } from './routes/clubs.routes.js';
import { createNotificationsRouter } from './routes/notifications.routes.js';

export function createApp(db: DatabaseSync) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', phase: 2 });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/admin', createAdminRouter(db));
  app.use('/api/clubs', createClubsRouter(db));
  app.use('/api/notifications', createNotificationsRouter(db));
  app.use('/api', createDashboardRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (env.NODE_ENV !== 'test') {
        console.error(err);
      }
      res.status(500).json({
        error:
          env.NODE_ENV === 'production'
            ? 'An unexpected internal error occurred.'
            : err.message || 'Internal server error.',
      });
    }
  );

  return app;
}
