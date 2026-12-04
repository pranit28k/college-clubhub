import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface NotificationInput {
  userId: string;
  title: string;
  message: string;
  type: string;
  relatedClubId?: string | null;
}

export function createNotification(db: DatabaseSync, input: NotificationInput): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, title, message, type, related_club_id, is_read)
     VALUES (?, ?, ?, ?, ?, ?, 0)`
  ).run(
    crypto.randomUUID(),
    input.userId,
    input.title,
    input.message,
    input.type,
    input.relatedClubId ?? null
  );
}

export function notifyActiveAdmins(
  db: DatabaseSync,
  input: Omit<NotificationInput, 'userId'> & { excludeUserId?: string }
): void {
  const admins = db
    .prepare("SELECT id FROM users WHERE primary_role = 'ADMIN' AND account_status = 'ACTIVE'")
    .all() as Array<{ id: string }>;

  for (const admin of admins) {
    if (input.excludeUserId && admin.id === input.excludeUserId) continue;
    createNotification(db, {
      userId: admin.id,
      title: input.title,
      message: input.message,
      type: input.type,
      relatedClubId: input.relatedClubId,
    });
  }
}

export function getActiveClubPresidentId(db: DatabaseSync, clubId: string): string | null {
  const row = db
    .prepare(
      `SELECT student_id
       FROM club_leadership_assignments
       WHERE club_id = ? AND upper(position) = 'PRESIDENT' AND status = 'ACTIVE'
       LIMIT 1`
    )
    .get(clubId) as { student_id: string } | undefined;

  return row?.student_id ?? null;
}
