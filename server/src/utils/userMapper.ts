import type { DatabaseSync } from 'node:sqlite';
import type { AuthenticatedUser, LeadershipAssignment, PublicUser, UserRecord } from '../types/auth.js';

export function toPublicUser(user: UserRecord): PublicUser {
  const { password_hash: _, ...publicUser } = user;
  return publicUser;
}

export function getActiveLeadershipAssignments(
  db: DatabaseSync,
  studentId: string
): LeadershipAssignment[] {
  return db
    .prepare(
      `SELECT id, student_id, club_id, club_name, position, assigned_by_admin, assigned_at, status
       FROM club_leadership_assignments
       WHERE student_id = ? AND status = 'ACTIVE'
       ORDER BY assigned_at DESC`
    )
    .all(studentId) as unknown as LeadershipAssignment[];
}

export function buildAuthenticatedUser(db: DatabaseSync, user: UserRecord): AuthenticatedUser {
  const publicUser = toPublicUser(user);
  const leadershipAssignments =
    user.primary_role === 'STUDENT' ? getActiveLeadershipAssignments(db, user.id) : [];

  return {
    ...publicUser,
    leadershipAssignments,
  };
}
