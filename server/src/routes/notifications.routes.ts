import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.js';

export function createNotificationsRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/', (req, res) => {
    const notifications = db
      .prepare(
        `SELECT n.id, n.user_id, n.title, n.message, n.type, n.related_club_id,
                n.is_read, n.created_at, c.name AS club_name
         FROM notifications n
         LEFT JOIN clubs c ON c.id = n.related_club_id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC
         LIMIT 50`
      )
      .all(req.user!.id);

    const unreadRow = db
      .prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { count: number };

    res.status(200).json({ notifications, unreadCount: unreadRow.count });
  });

  router.patch('/:id/read', (req, res) => {
    const id = String(req.params.id);
    const result = db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .run(id, req.user!.id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    res.status(200).json({ message: 'Notification marked as read.' });
  });

  router.patch('/read-all', (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(
      req.user!.id
    );
    res.status(200).json({ message: 'All notifications marked as read.' });
  });

  return router;
}
