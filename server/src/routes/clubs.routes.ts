import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth } from '../middleware/auth.js';

export function createClubsRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/positions/available', (req, res) => {
    const clubId = typeof req.query.clubId === 'string' ? req.query.clubId.trim() : null;
    const positions = db
      .prepare(
        `SELECT id, club_id, position_name, description, is_system_reserved, status
         FROM club_positions
         WHERE status = 'ACTIVE' AND (club_id IS NULL OR club_id = ?)
         ORDER BY is_system_reserved DESC, position_name ASC`
      )
      .all(clubId ?? '__NONE__');

    res.status(200).json({ positions });
  });

  router.get('/', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';

    const conditions: string[] = [];
    const params: string[] = [];

    if (req.user!.primary_role !== 'ADMIN') {
      conditions.push("c.status = 'ACTIVE'");
    } else if (statusFilter && ['ACTIVE', 'INACTIVE'].includes(statusFilter)) {
      conditions.push('c.status = ?');
      params.push(statusFilter);
    }

    if (category && category !== 'ALL') {
      conditions.push('c.category = ?');
      params.push(category);
    }

    if (search) {
      conditions.push('(c.name LIKE ? OR c.description LIKE ? OR c.category LIKE ? OR COALESCE(c.department, \'\') LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const clubs = db
      .prepare(
        `SELECT
           c.*,
           m.full_name AS mentor_name,
           m.department AS mentor_department,
           p.student_id AS president_id,
           pu.full_name AS president_name,
           (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'APPROVED') AS member_count
         FROM clubs c
         LEFT JOIN users m ON m.id = c.teacher_mentor_id
         LEFT JOIN club_leadership_assignments p
           ON p.club_id = c.id AND upper(p.position) = 'PRESIDENT' AND p.status = 'ACTIVE'
         LEFT JOIN users pu ON pu.id = p.student_id
         ${whereClause}
         ORDER BY c.created_at DESC`
      )
      .all(...params) as Array<Record<string, any>>;

    if (req.user!.primary_role === 'STUDENT') {
      const memberships = db
        .prepare(
          `SELECT club_id, membership_status, position_name, rejection_reason
           FROM club_memberships
           WHERE student_id = ?
           ORDER BY updated_at DESC`
        )
        .all(req.user!.id) as Array<{
        club_id: string;
        membership_status: string;
        position_name: string;
        rejection_reason: string | null;
      }>;

      const latestByClub = new Map<string, (typeof memberships)[number]>();
      for (const m of memberships) {
        if (!latestByClub.has(m.club_id)) {
          latestByClub.set(m.club_id, m);
        }
      }

      const enriched = clubs.map((club) => ({
        ...club,
        myMembership: latestByClub.get(club.id) ?? null,
      }));
      res.status(200).json({ clubs: enriched });
      return;
    }

    res.status(200).json({ clubs });
  });

  router.get('/:clubId', (req, res) => {
    const clubId = String(req.params.clubId);

    const club = db
      .prepare(
        `SELECT
           c.*,
           m.full_name AS mentor_name,
           m.email AS mentor_email,
           m.department AS mentor_department,
           p.student_id AS president_id,
           pu.full_name AS president_name,
           pu.department AS president_department,
           (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'APPROVED') AS member_count
         FROM clubs c
         LEFT JOIN users m ON m.id = c.teacher_mentor_id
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

    if (club.status !== 'ACTIVE' && req.user!.primary_role !== 'ADMIN') {
      res.status(404).json({ error: 'Club not found.' });
      return;
    }

    // Public leadership team (names, departments, positions — no private IDs/emails)
    const leadership = db
      .prepare(
        `SELECT
           cla.id, cla.position, cla.assigned_at,
           u.full_name AS student_name,
           u.department AS student_department
         FROM club_leadership_assignments cla
         INNER JOIN users u ON u.id = cla.student_id
         WHERE cla.club_id = ? AND cla.status = 'ACTIVE'
         ORDER BY CASE WHEN upper(cla.position) = 'PRESIDENT' THEN 0 ELSE 1 END, cla.assigned_at ASC`
      )
      .all(clubId);

    const isAdmin = req.user!.primary_role === 'ADMIN';
    const isAssignedMentor =
      req.user!.primary_role === 'TEACHER' && club.teacher_mentor_id === req.user!.id;
    const isClubPresident =
      req.user!.primary_role === 'STUDENT' &&
      req.user!.leadershipAssignments.some(
        (a) =>
          a.club_id === clubId &&
          a.position.toUpperCase() === 'PRESIDENT' &&
          a.status === 'ACTIVE'
      );

    let members: unknown[] | undefined;
    if (isAdmin || isAssignedMentor || isClubPresident) {
      members = db
        .prepare(
          `SELECT
             cm.id, cm.student_id, cm.membership_status, cm.position_name,
             cm.approved_at, cm.created_at,
             u.full_name AS student_name,
             u.email AS student_email,
             u.student_or_employee_id AS student_code,
             u.department AS student_department
           FROM club_memberships cm
           INNER JOIN users u ON u.id = cm.student_id
           WHERE cm.club_id = ? AND cm.membership_status = 'APPROVED'
           ORDER BY CASE WHEN cm.position_name = 'President' THEN 0 ELSE 1 END, u.full_name ASC`
        )
        .all(clubId);
    }

    const myMembership =
      req.user!.primary_role === 'STUDENT'
        ? db
            .prepare(
              `SELECT id, membership_status, position_name, rejection_reason, approved_at, updated_at
               FROM club_memberships
               WHERE club_id = ? AND student_id = ?
               ORDER BY updated_at DESC
               LIMIT 1`
            )
            .get(clubId, req.user!.id) ?? null
        : null;

    res.status(200).json({
      club,
      leadership,
      myMembership,
      canViewFullRoster: isAdmin || isAssignedMentor || isClubPresident,
      members: members ?? null,
    });
  });

  return router;
}
