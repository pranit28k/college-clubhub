import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { ClubRecord, UserRecord } from '../types/auth.js';
import { createNotification, getActiveClubPresidentId, notifyActiveAdmins } from './notification.service.js';

export class ServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function assignOrChangeClubPresident(
  db: DatabaseSync,
  params: { clubId: string; studentId: string | null; adminId: string }
): { club: ClubRecord; previousPresidentId: string | null; newPresidentId: string | null } {
  const club = db
    .prepare('SELECT * FROM clubs WHERE id = ? LIMIT 1')
    .get(params.clubId) as unknown as ClubRecord | undefined;

  if (!club) {
    throw new ServiceError('Club not found.', 404);
  }

  let targetStudent: UserRecord | undefined;
  if (params.studentId) {
    targetStudent = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(params.studentId) as unknown as UserRecord | undefined;

    if (!targetStudent) {
      throw new ServiceError('Selected student account was not found.', 404);
    }
    if (targetStudent.primary_role !== 'STUDENT') {
      throw new ServiceError(
        'Only accounts with primary role STUDENT can be assigned as Club President.',
        400
      );
    }
    if (targetStudent.account_status !== 'ACTIVE') {
      throw new ServiceError('Cannot assign an inactive student as Club President.', 400);
    }
  }

  const currentPresident = db
    .prepare(
      `SELECT id, student_id
       FROM club_leadership_assignments
       WHERE club_id = ? AND upper(position) = 'PRESIDENT' AND status = 'ACTIVE'
       LIMIT 1`
    )
    .get(club.id) as { id: string; student_id: string } | undefined;

  if (currentPresident && targetStudent && currentPresident.student_id === targetStudent.id) {
    return {
      club,
      previousPresidentId: currentPresident.student_id,
      newPresidentId: targetStudent.id,
    };
  }

  db.exec('BEGIN');
  try {
    // 1. Revoke existing president if any
    if (currentPresident) {
      db.prepare(
        `UPDATE club_leadership_assignments
         SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      ).run(currentPresident.id);

      // Revert old president's membership position to General Member if they are an approved member
      db.prepare(
        `UPDATE club_memberships
         SET position_name = 'General Member',
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE club_id = ? AND student_id = ? AND membership_status = 'APPROVED' AND position_name = 'President'`
      ).run(club.id, currentPresident.student_id);

      createNotification(db, {
        userId: currentPresident.student_id,
        title: 'Club President Role Ended',
        message: `Your Club President permissions for ${club.name} have been revoked by administration.`,
        type: 'LEADERSHIP_UPDATED',
        relatedClubId: club.id,
      });
    }

    // 2. Assign new president if provided
    if (targetStudent) {
      // Revoke any other active non-president leadership record for this student in this club
      db.prepare(
        `UPDATE club_leadership_assignments
         SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE club_id = ? AND student_id = ? AND status = 'ACTIVE'`
      ).run(club.id, targetStudent.id);

      db.prepare(
        `INSERT INTO club_leadership_assignments (
          id, student_id, club_id, club_name, position, assigned_by_admin, status
        ) VALUES (?, ?, ?, ?, 'PRESIDENT', ?, 'ACTIVE')`
      ).run(crypto.randomUUID(), targetStudent.id, club.id, club.name, params.adminId);

      // Ensure official approved club membership with President position
      const existingMembership = db
        .prepare(
          `SELECT id, membership_status
           FROM club_memberships
           WHERE club_id = ? AND student_id = ? AND membership_status IN ('PENDING', 'APPROVED')
           LIMIT 1`
        )
        .get(club.id, targetStudent.id) as { id: string; membership_status: string } | undefined;

      if (existingMembership) {
        db.prepare(
          `UPDATE club_memberships
           SET membership_status = 'APPROVED',
               position_name = 'President',
               approved_by = ?,
               approved_at = COALESCE(approved_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`
        ).run(params.adminId, existingMembership.id);
      } else {
        db.prepare(
          `INSERT INTO club_memberships (
            id, club_id, student_id, membership_status, position_name,
            requested_by, approved_by, approved_at
          ) VALUES (?, ?, ?, 'APPROVED', 'President', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
        ).run(crypto.randomUUID(), club.id, targetStudent.id, params.adminId, params.adminId);
      }

      createNotification(db, {
        userId: targetStudent.id,
        title: 'Assigned as Club President',
        message: `You have been assigned as President of ${club.name}. Your Club President workspace is now active.`,
        type: 'LEADERSHIP_UPDATED',
        relatedClubId: club.id,
      });
    }

    if (club.teacher_mentor_id) {
      createNotification(db, {
        userId: club.teacher_mentor_id,
        title: 'Club Leadership Updated',
        message: targetStudent
          ? `${targetStudent.full_name} has been assigned as the President of ${club.name}.`
          : `The Club President position for ${club.name} is currently vacant.`,
        type: 'LEADERSHIP_UPDATED',
        relatedClubId: club.id,
      });
    }

    notifyActiveAdmins(db, {
      title: 'Club President Updated',
      message: targetStudent
        ? `${targetStudent.full_name} was assigned as President of ${club.name}.`
        : `President assignment was removed for ${club.name}.`,
      type: 'LEADERSHIP_UPDATED',
      relatedClubId: club.id,
      excludeUserId: params.adminId,
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    club,
    previousPresidentId: currentPresident?.student_id ?? null,
    newPresidentId: targetStudent?.id ?? null,
  };
}

export function assignOrChangeTeacherMentor(
  db: DatabaseSync,
  params: { clubId: string; teacherMentorId: string | null; adminId: string }
): ClubRecord {
  const club = db
    .prepare('SELECT * FROM clubs WHERE id = ? LIMIT 1')
    .get(params.clubId) as unknown as ClubRecord | undefined;

  if (!club) {
    throw new ServiceError('Club not found.', 404);
  }

  let newMentor: UserRecord | undefined;
  if (params.teacherMentorId) {
    newMentor = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(params.teacherMentorId) as unknown as UserRecord | undefined;

    if (!newMentor) {
      throw new ServiceError('Selected teacher account was not found.', 404);
    }
    if (newMentor.primary_role !== 'TEACHER') {
      throw new ServiceError('Only active TEACHER accounts can be assigned as club mentors.', 400);
    }
    if (newMentor.account_status !== 'ACTIVE') {
      throw new ServiceError('Cannot assign an inactive teacher account as club mentor.', 400);
    }
  }

  if (club.teacher_mentor_id === (newMentor?.id ?? null)) {
    return club;
  }

  const previousMentorId = club.teacher_mentor_id;

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE clubs
       SET teacher_mentor_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    ).run(newMentor?.id ?? null, club.id);

    if (previousMentorId) {
      createNotification(db, {
        userId: previousMentorId,
        title: 'Club Mentor Assignment Removed',
        message: `You are no longer the assigned faculty mentor for ${club.name}.`,
        type: 'MENTOR_UPDATED',
        relatedClubId: club.id,
      });
    }

    if (newMentor) {
      createNotification(db, {
        userId: newMentor.id,
        title: 'Assigned as Club Mentor',
        message: `You have been assigned as the faculty mentor for ${club.name}.`,
        type: 'MENTOR_UPDATED',
        relatedClubId: club.id,
      });
    }

    const activePresidentId = getActiveClubPresidentId(db, club.id);
    if (activePresidentId) {
      createNotification(db, {
        userId: activePresidentId,
        title: 'Faculty Mentor Updated',
        message: newMentor
          ? `${newMentor.full_name} has been assigned as the faculty mentor for ${club.name}.`
          : `The faculty mentor assignment for ${club.name} was cleared.`,
        type: 'MENTOR_UPDATED',
        relatedClubId: club.id,
      });
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return db.prepare('SELECT * FROM clubs WHERE id = ?').get(club.id) as unknown as ClubRecord;
}

export function reviewMembershipRequest(
  db: DatabaseSync,
  params: {
    membershipId: string;
    reviewerId: string;
    reviewerRole: 'TEACHER' | 'ADMIN';
    decision: 'APPROVED' | 'REJECTED';
    rejectionReason?: string | null;
  }
) {
  const membership = db
    .prepare(
      `SELECT cm.*, c.name AS club_name, c.teacher_mentor_id,
              s.full_name AS student_name
       FROM club_memberships cm
       INNER JOIN clubs c ON c.id = cm.club_id
       INNER JOIN users s ON s.id = cm.student_id
       WHERE cm.id = ?
       LIMIT 1`
    )
    .get(params.membershipId) as Record<string, any> | undefined;

  if (!membership) {
    throw new ServiceError('Membership request not found.', 404);
  }

  if (params.reviewerRole === 'TEACHER' && membership.teacher_mentor_id !== params.reviewerId) {
    throw new ServiceError(
      'Access denied. You can only review membership requests for clubs you mentor.',
      403
    );
  }

  if (membership.membership_status !== 'PENDING') {
    throw new ServiceError(
      `This membership request has already been ${membership.membership_status.toLowerCase()}.`,
      400
    );
  }

  const cleanReason =
    params.decision === 'REJECTED' ? params.rejectionReason?.trim() || null : null;

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE club_memberships
       SET membership_status = ?,
           approved_by = ?,
           approved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           rejection_reason = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    ).run(params.decision, params.reviewerId, cleanReason, membership.id);

    // Notify student
    createNotification(db, {
      userId: membership.student_id,
      title:
        params.decision === 'APPROVED'
          ? `Membership Approved: ${membership.club_name}`
          : `Membership Request Declined: ${membership.club_name}`,
      message:
        params.decision === 'APPROVED'
          ? `Your membership in ${membership.club_name} has been approved.`
          : cleanReason
            ? `Your membership request for ${membership.club_name} was declined. Reason: ${cleanReason}`
            : `Your membership request for ${membership.club_name} was declined.`,
      type: params.decision === 'APPROVED' ? 'MEMBERSHIP_APPROVED' : 'MEMBERSHIP_REJECTED',
      relatedClubId: membership.club_id,
    });

    // Notify club president
    const presidentId = getActiveClubPresidentId(db, membership.club_id);
    if (presidentId) {
      createNotification(db, {
        userId: presidentId,
        title:
          params.decision === 'APPROVED'
            ? `Member Request Approved (${membership.club_name})`
            : `Member Request Rejected (${membership.club_name})`,
        message:
          params.decision === 'APPROVED'
            ? `${membership.student_name}'s membership in ${membership.club_name} was approved.`
            : cleanReason
              ? `${membership.student_name}'s membership request for ${membership.club_name} was rejected (${cleanReason}).`
              : `${membership.student_name}'s membership request for ${membership.club_name} was rejected.`,
        type: params.decision === 'APPROVED' ? 'MEMBERSHIP_APPROVED' : 'MEMBERSHIP_REJECTED',
        relatedClubId: membership.club_id,
      });
    }

    notifyActiveAdmins(db, {
      title: `Membership ${params.decision === 'APPROVED' ? 'Approved' : 'Rejected'}`,
      message: `${membership.student_name} (${membership.club_name}) was ${params.decision.toLowerCase()}.`,
      type: params.decision === 'APPROVED' ? 'MEMBERSHIP_APPROVED' : 'MEMBERSHIP_REJECTED',
      relatedClubId: membership.club_id,
      excludeUserId: params.reviewerId,
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return db
    .prepare(
      `SELECT cm.*, c.name AS club_name, s.full_name AS student_name,
              s.email AS student_email, s.student_or_employee_id AS student_code,
              s.department AS student_department, r.full_name AS approved_by_name
       FROM club_memberships cm
       INNER JOIN clubs c ON c.id = cm.club_id
       INNER JOIN users s ON s.id = cm.student_id
       LEFT JOIN users r ON r.id = cm.approved_by
       WHERE cm.id = ?`
    )
    .get(membership.id);
}

