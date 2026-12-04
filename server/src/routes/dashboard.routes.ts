import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth, requireClubPresident, requireRole } from '../middleware/auth.js';
import type { ClubRecord, UserRecord } from '../types/auth.js';
import {
  createNotification,
  notifyActiveAdmins,
} from '../services/notification.service.js';
import { reviewMembershipRequest, ServiceError } from '../services/clubGovernance.service.js';

const reviewDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  rejection_reason: z.string().trim().max(300).nullable().optional(),
});

const createMembershipRequestSchema = z.object({
  student_id: z.string().trim().min(1, 'Student selection is required.'),
});

const assignPositionSchema = z.object({
  position_name: z.string().trim().min(2, 'Position name is required.').max(60),
});

export function createDashboardRouter(db: DatabaseSync): Router {
  const router = Router();

  // ========================
  // TEACHER ENDPOINTS
  // ========================

  router.get('/teacher/overview', requireAuth(db), requireRole('TEACHER'), (req, res) => {
    const teacherId = req.user!.id;

    const assignedClubs = db
      .prepare(
        `SELECT
           c.*,
           p.student_id AS president_id,
           pu.full_name AS president_name,
           (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'APPROVED') AS member_count,
           (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'PENDING') AS pending_count
         FROM clubs c
         LEFT JOIN club_leadership_assignments p
           ON p.club_id = c.id AND upper(p.position) = 'PRESIDENT' AND p.status = 'ACTIVE'
         LEFT JOIN users pu ON pu.id = p.student_id
         WHERE c.teacher_mentor_id = ?
         ORDER BY c.name ASC`
      )
      .all(teacherId);

    const pendingApprovals = db
      .prepare(
        `SELECT
           cm.*,
           c.name AS club_name,
           s.full_name AS student_name,
           s.email AS student_email,
           s.student_or_employee_id AS student_code,
           s.department AS student_department,
           rq.full_name AS requested_by_name
         FROM club_memberships cm
         INNER JOIN clubs c ON c.id = cm.club_id
         INNER JOIN users s ON s.id = cm.student_id
         INNER JOIN users rq ON rq.id = cm.requested_by
         WHERE c.teacher_mentor_id = ? AND cm.membership_status = 'PENDING'
         ORDER BY cm.created_at ASC`
      )
      .all(teacherId);

    const approvalHistory = db
      .prepare(
        `SELECT
           cm.*,
           c.name AS club_name,
           s.full_name AS student_name,
           s.email AS student_email,
           s.student_or_employee_id AS student_code,
           s.department AS student_department,
           ap.full_name AS approved_by_name
         FROM club_memberships cm
         INNER JOIN clubs c ON c.id = cm.club_id
         INNER JOIN users s ON s.id = cm.student_id
         LEFT JOIN users ap ON ap.id = cm.approved_by
         WHERE c.teacher_mentor_id = ? AND cm.membership_status IN ('APPROVED', 'REJECTED')
         ORDER BY cm.updated_at DESC
         LIMIT 50`
      )
      .all(teacherId);

    const notifications = db
      .prepare(
        `SELECT n.*, c.name AS club_name
         FROM notifications n
         LEFT JOIN clubs c ON c.id = n.related_club_id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC
         LIMIT 25`
      )
      .all(teacherId);

    res.status(200).json({
      profile: req.user,
      assignedClubs,
      assignedEvents: [],
      pendingApprovals,
      approvalHistory,
      notifications,
    });
  });

  router.get('/teacher/clubs/:clubId', requireAuth(db), requireRole('TEACHER'), (req, res) => {
    const clubId = String(req.params.clubId);
    const club = db
      .prepare(
        `SELECT
           c.*,
           p.student_id AS president_id,
           pu.full_name AS president_name,
           pu.student_or_employee_id AS president_code
         FROM clubs c
         LEFT JOIN club_leadership_assignments p
           ON p.club_id = c.id AND upper(p.position) = 'PRESIDENT' AND p.status = 'ACTIVE'
         LEFT JOIN users pu ON pu.id = p.student_id
         WHERE c.id = ?
         LIMIT 1`
      )
      .get(clubId) as Record<string, any> | undefined;

    if (!club) {
      res.status(404).json({ error: 'Club not found.' });
      return;
    }

    if (club.teacher_mentor_id !== req.user!.id) {
      res.status(403).json({
        error: 'Access denied. You are not the assigned teacher mentor for this club.',
      });
      return;
    }

    const memberships = db
      .prepare(
        `SELECT
           cm.*,
           s.full_name AS student_name,
           s.email AS student_email,
           s.student_or_employee_id AS student_code,
           s.department AS student_department,
           rq.full_name AS requested_by_name,
           ap.full_name AS approved_by_name
         FROM club_memberships cm
         INNER JOIN users s ON s.id = cm.student_id
         INNER JOIN users rq ON rq.id = cm.requested_by
         LEFT JOIN users ap ON ap.id = cm.approved_by
         WHERE cm.club_id = ?
         ORDER BY cm.updated_at DESC`
      )
      .all(clubId);

    res.status(200).json({ club, memberships });
  });

  router.patch(
    '/teacher/membership-requests/:membershipId',
    requireAuth(db),
    requireRole('TEACHER'),
    (req, res) => {
      const parsed = reviewDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid review decision.',
        });
        return;
      }

      try {
        const updated = reviewMembershipRequest(db, {
          membershipId: String(req.params.membershipId),
          reviewerId: req.user!.id,
          reviewerRole: 'TEACHER',
          decision: parsed.data.decision,
          rejectionReason: parsed.data.rejection_reason,
        });
        res.status(200).json({ membership: updated });
      } catch (err) {
        if (err instanceof ServiceError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        throw err;
      }
    }
  );

  // ========================
  // STUDENT ENDPOINTS
  // ========================

  router.get('/student/overview', requireAuth(db), requireRole('STUDENT'), (req, res) => {
    const studentId = req.user!.id;

    const presidentAssignments = req.user!.leadershipAssignments.filter(
      (assignment) =>
        assignment.position.toUpperCase() === 'PRESIDENT' && assignment.status === 'ACTIVE'
    );

    const myClubs = db
      .prepare(
        `SELECT
           cm.id AS membership_id,
           cm.club_id,
           cm.membership_status,
           cm.position_name,
           cm.approved_at,
           c.name AS club_name,
           c.category,
           c.department,
           c.logo_url,
           c.status AS club_status,
           m.full_name AS mentor_name
         FROM club_memberships cm
         INNER JOIN clubs c ON c.id = cm.club_id
         LEFT JOIN users m ON m.id = c.teacher_mentor_id
         WHERE cm.student_id = ? AND cm.membership_status = 'APPROVED'
         ORDER BY c.name ASC`
      )
      .all(studentId);

    const myRequests = db
      .prepare(
        `SELECT
           cm.id,
           cm.club_id,
           cm.membership_status,
           cm.rejection_reason,
           cm.created_at,
           cm.updated_at,
           c.name AS club_name,
           c.category
         FROM club_memberships cm
         INNER JOIN clubs c ON c.id = cm.club_id
         WHERE cm.student_id = ? AND cm.membership_status IN ('PENDING', 'REJECTED')
         ORDER BY cm.updated_at DESC`
      )
      .all(studentId);

    const notifications = db
      .prepare(
        `SELECT n.*, c.name AS club_name
         FROM notifications n
         LEFT JOIN clubs c ON c.id = n.related_club_id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC
         LIMIT 25`
      )
      .all(studentId);

    res.status(200).json({
      profile: req.user,
      myClubs,
      myRequests,
      upcomingEvents: [],
      myRegistrations: [],
      myAttendance: [],
      notifications,
      presidentAssignments,
    });
  });

  // ========================
  // CLUB PRESIDENT ENDPOINTS (Strictly Club-Scoped)
  // ========================

  router.get(
    '/president/clubs/:clubId',
    requireAuth(db),
    requireRole('STUDENT'),
    requireClubPresident('clubId'),
    (req, res) => {
      const clubId = String(req.params.clubId);
      const club = db
        .prepare(
          `SELECT
             c.*,
             m.full_name AS mentor_name,
             m.email AS mentor_email,
             m.department AS mentor_department
           FROM clubs c
           LEFT JOIN users m ON m.id = c.teacher_mentor_id
           WHERE c.id = ?
           LIMIT 1`
        )
        .get(clubId) as Record<string, any> | undefined;

      if (!club) {
        res.status(404).json({ error: 'Club not found.' });
        return;
      }

      const assignment = req.user!.leadershipAssignments.find(
        (item) =>
          item.club_id === clubId &&
          item.position.toUpperCase() === 'PRESIDENT' &&
          item.status === 'ACTIVE'
      );

      const memberships = db
        .prepare(
          `SELECT
             cm.*,
             s.full_name AS student_name,
             s.email AS student_email,
             s.student_or_employee_id AS student_code,
             s.department AS student_department,
             ap.full_name AS approved_by_name
           FROM club_memberships cm
           INNER JOIN users s ON s.id = cm.student_id
           LEFT JOIN users ap ON ap.id = cm.approved_by
           WHERE cm.club_id = ?
           ORDER BY
             CASE cm.membership_status
               WHEN 'APPROVED' THEN 0
               WHEN 'PENDING' THEN 1
               WHEN 'REJECTED' THEN 2
               ELSE 3
             END,
             CASE WHEN cm.position_name = 'President' THEN 0 ELSE 1 END,
             s.full_name ASC`
        )
        .all(clubId) as Array<Record<string, any>>;

      const members = memberships.filter((m) => m.membership_status === 'APPROVED');
      const requests = memberships.filter((m) => m.membership_status !== 'REMOVED');

      const availablePositions = db
        .prepare(
          `SELECT id, club_id, position_name, description
           FROM club_positions
           WHERE status = 'ACTIVE'
             AND is_system_reserved = 0
             AND (club_id IS NULL OR club_id = ?)
           ORDER BY position_name ASC`
        )
        .all(clubId);

      const leadershipHistory = db
        .prepare(
          `SELECT
             cla.*,
             s.full_name AS student_name,
             s.student_or_employee_id AS student_code
           FROM club_leadership_assignments cla
           INNER JOIN users s ON s.id = cla.student_id
           WHERE cla.club_id = ?
           ORDER BY CASE WHEN cla.status = 'ACTIVE' THEN 0 ELSE 1 END, cla.assigned_at DESC`
        )
        .all(clubId);

      res.status(200).json({
        club: {
          ...club,
          clubId: club.id,
          clubName: club.name,
          position: assignment!.position,
          assignedAt: assignment!.assigned_at,
          scope: 'CLUB_SCOPED_ONLY',
          permissions: [
            'VIEW_CLUB_ROSTER',
            'SUBMIT_MEMBERSHIP_REQUESTS',
            'ASSIGN_CLUB_POSITIONS',
          ],
        },
        stats: {
          approvedMembers: members.length,
          pendingRequests: memberships.filter((m) => m.membership_status === 'PENDING').length,
          rejectedRequests: memberships.filter((m) => m.membership_status === 'REJECTED').length,
        },
        members,
        requests,
        availablePositions,
        leadershipHistory,
      });
    }
  );

  router.get(
    '/president/clubs/:clubId/student-search',
    requireAuth(db),
    requireRole('STUDENT'),
    requireClubPresident('clubId'),
    (req, res) => {
      const clubId = String(req.params.clubId);
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const pattern = `%${q}%`;
      const students = db
        .prepare(
          `SELECT
             u.id,
             u.full_name,
             u.email,
             u.student_or_employee_id,
             u.department,
             (
               SELECT cm.membership_status
               FROM club_memberships cm
               WHERE cm.club_id = ? AND cm.student_id = u.id
               ORDER BY cm.updated_at DESC
               LIMIT 1
             ) AS existing_membership_status
           FROM users u
           WHERE u.primary_role = 'STUDENT'
             AND u.account_status = 'ACTIVE'
             AND (? = '' OR u.full_name LIKE ? OR u.email LIKE ? OR u.student_or_employee_id LIKE ?)
           ORDER BY u.full_name ASC
           LIMIT 25`
        )
        .all(clubId, q, pattern, pattern, pattern);

      res.status(200).json({ students });
    }
  );

  router.post(
    '/president/clubs/:clubId/memberships',
    requireAuth(db),
    requireRole('STUDENT'),
    requireClubPresident('clubId'),
    (req, res) => {
      const parsed = createMembershipRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid membership request payload.',
        });
        return;
      }

      const clubId = String(req.params.clubId);
      const club = db
        .prepare('SELECT * FROM clubs WHERE id = ? LIMIT 1')
        .get(clubId) as unknown as ClubRecord | undefined;

      if (!club || club.status !== 'ACTIVE') {
        res.status(400).json({ error: 'Membership requests can only be submitted for active clubs.' });
        return;
      }

      const student = db
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .get(parsed.data.student_id) as unknown as UserRecord | undefined;

      if (!student || student.primary_role !== 'STUDENT' || student.account_status !== 'ACTIVE') {
        res.status(400).json({
          error: 'Only active student accounts can be added to a club.',
        });
        return;
      }

      const existing = db
        .prepare(
          `SELECT id, membership_status
           FROM club_memberships
           WHERE club_id = ? AND student_id = ? AND membership_status IN ('PENDING', 'APPROVED')
           LIMIT 1`
        )
        .get(clubId, student.id) as { id: string; membership_status: string } | undefined;

      if (existing) {
        res.status(409).json({
          error:
            existing.membership_status === 'APPROVED'
              ? `${student.full_name} is already an approved member of ${club.name}.`
              : `A membership request for ${student.full_name} is already pending approval.`,
        });
        return;
      }

      const id = crypto.randomUUID();

      db.exec('BEGIN');
      try {
        db.prepare(
          `INSERT INTO club_memberships (
            id, club_id, student_id, membership_status, position_name, requested_by
          ) VALUES (?, ?, ?, 'PENDING', 'General Member', ?)`
        ).run(id, clubId, student.id, req.user!.id);

        if (club.teacher_mentor_id) {
          createNotification(db, {
            userId: club.teacher_mentor_id,
            title: `New Membership Request (${club.name})`,
            message: `${req.user!.full_name} requested to add ${student.full_name} (${student.student_or_employee_id}) to ${club.name}.`,
            type: 'MEMBERSHIP_REQUEST',
            relatedClubId: club.id,
          });
        }

        notifyActiveAdmins(db, {
          title: `Membership Request Submitted`,
          message: `${req.user!.full_name} submitted a membership request for ${student.full_name} in ${club.name}.`,
          type: 'MEMBERSHIP_REQUEST',
          relatedClubId: club.id,
        });

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const created = db
        .prepare(
          `SELECT cm.*, s.full_name AS student_name, s.email AS student_email,
                  s.student_or_employee_id AS student_code, s.department AS student_department
           FROM club_memberships cm
           INNER JOIN users s ON s.id = cm.student_id
           WHERE cm.id = ?`
        )
        .get(id);

      res.status(201).json({ membership: created });
    }
  );

  router.patch(
    '/president/clubs/:clubId/memberships/:membershipId/position',
    requireAuth(db),
    requireRole('STUDENT'),
    requireClubPresident('clubId'),
    (req, res) => {
      const parsed = assignPositionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid position payload.',
        });
        return;
      }

      const clubId = String(req.params.clubId);
      const membershipId = String(req.params.membershipId);
      const requestedPositionName = parsed.data.position_name.trim();

      if (requestedPositionName.toLowerCase() === 'president') {
        res.status(403).json({
          error: 'The President position is reserved and can only be assigned by an Administrator.',
        });
        return;
      }

      const validPosition = db
        .prepare(
          `SELECT * FROM club_positions
           WHERE lower(position_name) = lower(?)
             AND status = 'ACTIVE'
             AND is_system_reserved = 0
             AND (club_id IS NULL OR club_id = ?)
           LIMIT 1`
        )
        .get(requestedPositionName, clubId) as { position_name: string } | undefined;

      if (!validPosition) {
        res.status(400).json({
          error: `"${requestedPositionName}" is not an active assignable club position.`,
        });
        return;
      }

      const membership = db
        .prepare(
          `SELECT cm.*, c.name AS club_name, s.full_name AS student_name
           FROM club_memberships cm
           INNER JOIN clubs c ON c.id = cm.club_id
           INNER JOIN users s ON s.id = cm.student_id
           WHERE cm.id = ? AND cm.club_id = ?
           LIMIT 1`
        )
        .get(membershipId, clubId) as Record<string, any> | undefined;

      if (!membership) {
        res.status(404).json({ error: 'Club membership record not found.' });
        return;
      }

      if (membership.membership_status !== 'APPROVED') {
        res.status(400).json({
          error: 'Only approved club members can be assigned a club position.',
        });
        return;
      }

      if (membership.student_id === req.user!.id) {
        res.status(403).json({
          error: 'As Club President, you cannot assign yourself to another club position.',
        });
        return;
      }

      db.exec('BEGIN');
      try {
        // Close any previous non-president active leadership record for this student in this club
        db.prepare(
          `UPDATE club_leadership_assignments
           SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE club_id = ? AND student_id = ? AND status = 'ACTIVE' AND upper(position) != 'PRESIDENT'`
        ).run(clubId, membership.student_id);

        db.prepare(
          `UPDATE club_memberships
           SET position_name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`
        ).run(validPosition.position_name, membership.id);

        if (validPosition.position_name.toLowerCase() !== 'general member') {
          db.prepare(
            `INSERT INTO club_leadership_assignments (
              id, student_id, club_id, club_name, position, assigned_by_admin, status
            ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`
          ).run(
            crypto.randomUUID(),
            membership.student_id,
            clubId,
            membership.club_name,
            validPosition.position_name,
            req.user!.id
          );
        }

        createNotification(db, {
          userId: membership.student_id,
          title: `Club Position Updated (${membership.club_name})`,
          message: `Your position in ${membership.club_name} has been updated to ${validPosition.position_name}.`,
          type: 'POSITION_UPDATED',
          relatedClubId: clubId,
        });

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const updated = db
        .prepare(
          `SELECT cm.*, s.full_name AS student_name, s.email AS student_email,
                  s.student_or_employee_id AS student_code, s.department AS student_department
           FROM club_memberships cm
           INNER JOIN users s ON s.id = cm.student_id
           WHERE cm.id = ?`
        )
        .get(membership.id);

      res.status(200).json({ membership: updated });
    }
  );

  router.patch(
    '/president/clubs/:clubId/memberships/:membershipId/remove',
    requireAuth(db),
    requireRole('STUDENT'),
    requireClubPresident('clubId'),
    (req, res) => {
      const clubId = String(req.params.clubId);
      const membershipId = String(req.params.membershipId);

      const membership = db
        .prepare(
          `SELECT cm.*, c.name AS club_name
           FROM club_memberships cm
           INNER JOIN clubs c ON c.id = cm.club_id
           WHERE cm.id = ? AND cm.club_id = ?
           LIMIT 1`
        )
        .get(membershipId, clubId) as Record<string, any> | undefined;

      if (!membership) {
        res.status(404).json({ error: 'Club membership record not found.' });
        return;
      }

      if (membership.student_id === req.user!.id) {
        res.status(403).json({ error: 'Club President cannot remove themselves from the club.' });
        return;
      }

      if (membership.membership_status !== 'APPROVED') {
        res.status(400).json({ error: 'Only approved members can be removed.' });
        return;
      }

      db.exec('BEGIN');
      try {
        db.prepare(
          `UPDATE club_memberships
           SET membership_status = 'REMOVED',
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`
        ).run(membership.id);

        db.prepare(
          `UPDATE club_leadership_assignments
           SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE club_id = ? AND student_id = ? AND status = 'ACTIVE' AND upper(position) != 'PRESIDENT'`
        ).run(clubId, membership.student_id);

        createNotification(db, {
          userId: membership.student_id,
          title: `Club Membership Removed (${membership.club_name})`,
          message: `Your membership in ${membership.club_name} was marked as removed.`,
          type: 'MEMBERSHIP_REMOVED',
          relatedClubId: clubId,
        });

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      res.status(200).json({ message: 'Member removed from club.' });
    }
  );

  return router;
}
