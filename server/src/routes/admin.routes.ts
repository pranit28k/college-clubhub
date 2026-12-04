import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth, requireRole } from '../middleware/auth.js';
import type { ClubRecord, UserRecord } from '../types/auth.js';
import { toPublicUser } from '../utils/userMapper.js';
import {
  assignOrChangeClubPresident,
  assignOrChangeTeacherMentor,
  reviewMembershipRequest,
  ServiceError,
} from '../services/clubGovernance.service.js';

const primaryRoleEnum = z.enum(['ADMIN', 'TEACHER', 'STUDENT']);
const accountStatusEnum = z.enum(['ACTIVE', 'INACTIVE']);
const clubStatusEnum = z.enum(['ACTIVE', 'INACTIVE']);

const logoUrlSchema = z
  .string()
  .trim()
  .max(700_000, 'Logo image is too large (max ~500KB).')
  .refine(
    (val) =>
      val === '' ||
      /^https?:\/\/.+/i.test(val) ||
      /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(val),
    'Logo must be a valid http(s) URL or uploaded PNG/JPEG/WEBP/SVG image.'
  )
  .nullable()
  .optional();

const createUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Please provide a valid email address.').max(160),
  student_or_employee_id: z
    .string()
    .trim()
    .min(2, 'Student or Employee ID is required.')
    .max(50),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(128),
  primary_role: primaryRoleEnum,
  department: z.string().trim().min(2, 'Department is required.').max(100),
  profile_image: z.string().trim().url().or(z.literal('')).nullable().optional(),
  account_status: accountStatusEnum.default('ACTIVE'),
});

const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(160).optional(),
  student_or_employee_id: z.string().trim().min(2).max(50).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(128).optional(),
  primary_role: primaryRoleEnum.optional(),
  department: z.string().trim().min(2).max(100).optional(),
  profile_image: z.string().trim().url().or(z.literal('')).nullable().optional(),
  account_status: accountStatusEnum.optional(),
});

const statusUpdateSchema = z.object({
  account_status: accountStatusEnum,
});

const createLeadershipSchema = z.object({
  student_id: z.string().trim().min(1, 'Student selection is required.'),
  club_id: z
    .string()
    .trim()
    .min(2, 'Club ID must be at least 2 characters.')
    .max(64)
    .regex(/^[a-z0-9-]+$/i, 'Club ID may only contain letters, numbers, and hyphens.'),
  club_name: z.string().trim().min(2).max(120).optional(),
  position: z.string().trim().min(2).max(60).default('PRESIDENT'),
});

const createClubSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/i, 'Club ID may only contain letters, numbers, and hyphens.')
    .optional(),
  name: z.string().trim().min(2, 'Club name must be at least 2 characters.').max(120),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(2000),
  logo_url: logoUrlSchema,
  category: z.string().trim().min(2, 'Category is required.').max(60),
  department: z.string().trim().max(100).nullable().optional(),
  contact_details: z.string().trim().max(200).nullable().optional(),
  teacher_mentor_id: z.string().trim().nullable().optional(),
  president_student_id: z.string().trim().nullable().optional(),
  status: clubStatusEnum.default('ACTIVE'),
});

const updateClubSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  logo_url: logoUrlSchema,
  category: z.string().trim().min(2).max(60).optional(),
  department: z.string().trim().max(100).nullable().optional(),
  contact_details: z.string().trim().max(200).nullable().optional(),
  status: clubStatusEnum.optional(),
});

const assignMentorSchema = z.object({
  teacher_mentor_id: z.string().trim().nullable(),
});

const assignPresidentSchema = z.object({
  student_id: z.string().trim().nullable(),
});

const createPositionSchema = z.object({
  position_name: z.string().trim().min(2, 'Position name is required.').max(60),
  description: z.string().trim().max(250).nullable().optional(),
  club_id: z.string().trim().nullable().optional(),
});

const updatePositionSchema = z.object({
  position_name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(250).nullable().optional(),
  status: clubStatusEnum.optional(),
});

const reviewMembershipSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  rejection_reason: z.string().trim().max(300).nullable().optional(),
});

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Error && err.message.toLowerCase().includes('unique');
}

function slugifyClubName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `club-${crypto.randomUUID().slice(0, 8)}`;
}

export function createAdminRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requireAuth(db), requireRole('ADMIN'));

  router.get('/overview', (_req, res) => {
    const counts = db
      .prepare(
        `SELECT
          SUM(CASE WHEN primary_role = 'STUDENT' THEN 1 ELSE 0 END) AS totalStudents,
          SUM(CASE WHEN primary_role = 'STUDENT' AND account_status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeStudents,
          SUM(CASE WHEN primary_role = 'TEACHER' THEN 1 ELSE 0 END) AS totalTeachers,
          SUM(CASE WHEN primary_role = 'TEACHER' AND account_status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeTeachers,
          SUM(CASE WHEN primary_role = 'ADMIN' THEN 1 ELSE 0 END) AS totalAdmins,
          COUNT(*) AS totalUsers
        FROM users`
      )
      .get() as Record<string, number | null>;

    const clubStats = db
      .prepare(
        `SELECT
           COUNT(*) AS totalClubs,
           SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeClubs,
           SUM(CASE WHEN teacher_mentor_id IS NOT NULL THEN 1 ELSE 0 END) AS totalAssignedMentors
         FROM clubs`
      )
      .get() as Record<string, number | null>;

    const memberCountRow = db
      .prepare("SELECT COUNT(*) AS count FROM club_memberships WHERE membership_status = 'APPROVED'")
      .get() as { count: number };

    const presidentCountRow = db
      .prepare(
        "SELECT COUNT(*) AS count FROM club_leadership_assignments WHERE upper(position) = 'PRESIDENT' AND status = 'ACTIVE'"
      )
      .get() as { count: number };

    const leadershipCountRow = db
      .prepare("SELECT COUNT(*) AS count FROM club_leadership_assignments WHERE status = 'ACTIVE'")
      .get() as { count: number };

    const recentUsers = db
      .prepare(
        `SELECT id, full_name, email, student_or_employee_id, primary_role,
                department, profile_image, account_status, created_at, updated_at
         FROM users
         ORDER BY created_at DESC
         LIMIT 5`
      )
      .all();

    res.status(200).json({
      stats: {
        totalStudents: counts.totalStudents ?? 0,
        activeStudents: counts.activeStudents ?? 0,
        totalTeachers: counts.totalTeachers ?? 0,
        activeTeachers: counts.activeTeachers ?? 0,
        totalAdmins: counts.totalAdmins ?? 0,
        totalUsers: counts.totalUsers ?? 0,
        totalClubs: clubStats.totalClubs ?? 0,
        activeClubs: clubStats.activeClubs ?? 0,
        totalClubMembers: memberCountRow.count,
        totalAssignedPresidents: presidentCountRow.count,
        totalAssignedMentors: clubStats.totalAssignedMentors ?? 0,
        totalEvents: 0,
        activeLeadershipAssignments: leadershipCountRow.count,
      },
      recentUsers,
    });
  });

  // --- USER MANAGEMENT ---

  router.get('/users', (req, res) => {
    const role = typeof req.query.role === 'string' ? req.query.role.toUpperCase() : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    const conditions: string[] = [];
    const params: string[] = [];

    if (role && ['ADMIN', 'TEACHER', 'STUDENT'].includes(role)) {
      conditions.push('primary_role = ?');
      params.push(role);
    }

    if (status && ['ACTIVE', 'INACTIVE'].includes(status)) {
      conditions.push('account_status = ?');
      params.push(status);
    }

    if (search) {
      conditions.push(
        '(full_name LIKE ? OR email LIKE ? OR student_or_employee_id LIKE ? OR department LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const users = db
      .prepare(
        `SELECT id, full_name, email, student_or_employee_id, primary_role,
                department, profile_image, account_status, created_at, updated_at
         FROM users
         ${whereClause}
         ORDER BY created_at DESC`
      )
      .all(...params);

    res.status(200).json({ users });
  });

  router.post('/users', async (req, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid user payload.',
      });
      return;
    }

    const data = parsed.data;
    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(data.password, 12);

    try {
      db.prepare(
        `INSERT INTO users (
          id, full_name, email, student_or_employee_id, password_hash,
          primary_role, department, profile_image, account_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        data.full_name,
        data.email.toLowerCase(),
        data.student_or_employee_id.toUpperCase(),
        passwordHash,
        data.primary_role,
        data.department,
        data.profile_image || null,
        data.account_status
      );

      const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRecord;
      res.status(201).json({ user: toPublicUser(created) });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({
          error: 'An account with this email or student/employee ID already exists.',
        });
        return;
      }
      throw err;
    }
  });

  router.patch('/users/:id', async (req, res) => {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid user update payload.',
      });
      return;
    }

    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(targetId) as unknown as UserRecord | undefined;

    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const updates = parsed.data;
    const nextRole = updates.primary_role ?? existing.primary_role;
    const nextStatus = updates.account_status ?? existing.account_status;

    if (targetId === req.user!.id && nextStatus === 'INACTIVE') {
      res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
      return;
    }

    if (targetId === req.user!.id && nextRole !== 'ADMIN') {
      res.status(400).json({ error: 'You cannot remove your own ADMIN role.' });
      return;
    }

    if (existing.primary_role === 'ADMIN' && (nextRole !== 'ADMIN' || nextStatus !== 'ACTIVE')) {
      const otherActiveAdmins = db
        .prepare(
          "SELECT COUNT(*) AS count FROM users WHERE primary_role = 'ADMIN' AND account_status = 'ACTIVE' AND id != ?"
        )
        .get(targetId) as { count: number };

      if (otherActiveAdmins.count === 0) {
        res.status(400).json({
          error: 'At least one active administrator account must remain in the system.',
        });
        return;
      }
    }

    const nextPasswordHash = updates.password
      ? await bcrypt.hash(updates.password, 12)
      : existing.password_hash;

    try {
      db.exec('BEGIN');
      db.prepare(
        `UPDATE users
         SET full_name = ?,
             email = ?,
             student_or_employee_id = ?,
             password_hash = ?,
             primary_role = ?,
             department = ?,
             profile_image = ?,
             account_status = ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      ).run(
        updates.full_name ?? existing.full_name,
        (updates.email ?? existing.email).toLowerCase(),
        (updates.student_or_employee_id ?? existing.student_or_employee_id).toUpperCase(),
        nextPasswordHash,
        nextRole,
        updates.department ?? existing.department,
        updates.profile_image === undefined
          ? existing.profile_image
          : updates.profile_image || null,
        nextStatus,
        targetId
      );

      if (nextRole !== 'STUDENT' || nextStatus !== 'ACTIVE') {
        db.prepare(
          `UPDATE club_leadership_assignments
           SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE student_id = ? AND status = 'ACTIVE'`
        ).run(targetId);
      }

      if (nextRole !== 'TEACHER' || nextStatus !== 'ACTIVE') {
        db.prepare(
          `UPDATE clubs
           SET teacher_mentor_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE teacher_mentor_id = ?`
        ).run(targetId);
      }

      db.exec('COMMIT');

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as unknown as UserRecord;
      res.status(200).json({ user: toPublicUser(updated) });
    } catch (err) {
      db.exec('ROLLBACK');
      if (isUniqueConstraintError(err)) {
        res.status(409).json({
          error: 'Another account already uses that email or student/employee ID.',
        });
        return;
      }
      throw err;
    }
  });

  router.patch('/users/:id/status', (req, res) => {
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid account_status value.' });
      return;
    }

    const targetId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(targetId) as unknown as UserRecord | undefined;

    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (targetId === req.user!.id && parsed.data.account_status === 'INACTIVE') {
      res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
      return;
    }

    if (existing.primary_role === 'ADMIN' && parsed.data.account_status === 'INACTIVE') {
      const otherActiveAdmins = db
        .prepare(
          "SELECT COUNT(*) AS count FROM users WHERE primary_role = 'ADMIN' AND account_status = 'ACTIVE' AND id != ?"
        )
        .get(targetId) as { count: number };

      if (otherActiveAdmins.count === 0) {
        res.status(400).json({ error: 'Cannot deactivate the last active administrator.' });
        return;
      }
    }

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE users
         SET account_status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      ).run(parsed.data.account_status, targetId);

      if (parsed.data.account_status === 'INACTIVE') {
        db.prepare(
          `UPDATE club_leadership_assignments
           SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE student_id = ? AND status = 'ACTIVE'`
        ).run(targetId);

        db.prepare(
          `UPDATE clubs
           SET teacher_mentor_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE teacher_mentor_id = ?`
        ).run(targetId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as unknown as UserRecord;
    res.status(200).json({ user: toPublicUser(updated) });
  });

  // --- CLUB MANAGEMENT ---

  router.get('/clubs', (_req, res) => {
    const clubs = db
      .prepare(
        `SELECT
           c.*,
           m.full_name AS mentor_name,
           m.email AS mentor_email,
           m.department AS mentor_department,
           p.student_id AS president_id,
           pu.full_name AS president_name,
           pu.student_or_employee_id AS president_code,
           (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'APPROVED') AS member_count,
           (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'PENDING') AS pending_count
         FROM clubs c
         LEFT JOIN users m ON m.id = c.teacher_mentor_id
         LEFT JOIN club_leadership_assignments p
           ON p.club_id = c.id AND upper(p.position) = 'PRESIDENT' AND p.status = 'ACTIVE'
         LEFT JOIN users pu ON pu.id = p.student_id
         ORDER BY c.created_at DESC`
      )
      .all();

    res.status(200).json({ clubs });
  });

  router.post('/clubs', (req, res) => {
    const parsed = createClubSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid club payload.',
      });
      return;
    }

    const data = parsed.data;
    const clubId = (data.id ? data.id : slugifyClubName(data.name)).toLowerCase();

    try {
      db.prepare(
        `INSERT INTO clubs (
          id, name, description, logo_url, category, department,
          contact_details, teacher_mentor_id, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      ).run(
        clubId,
        data.name,
        data.description,
        data.logo_url || null,
        data.category,
        data.department?.trim() || null,
        data.contact_details?.trim() || null,
        data.status
      );

      if (data.teacher_mentor_id) {
        assignOrChangeTeacherMentor(db, {
          clubId,
          teacherMentorId: data.teacher_mentor_id,
          adminId: req.user!.id,
        });
      }

      if (data.president_student_id) {
        assignOrChangeClubPresident(db, {
          clubId,
          studentId: data.president_student_id,
          adminId: req.user!.id,
        });
      }

      const created = db
        .prepare(
          `SELECT
             c.*,
             m.full_name AS mentor_name,
             p.student_id AS president_id,
             pu.full_name AS president_name,
             (SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.membership_status = 'APPROVED') AS member_count
           FROM clubs c
           LEFT JOIN users m ON m.id = c.teacher_mentor_id
           LEFT JOIN club_leadership_assignments p
             ON p.club_id = c.id AND upper(p.position) = 'PRESIDENT' AND p.status = 'ACTIVE'
           LEFT JOIN users pu ON pu.id = p.student_id
           WHERE c.id = ?`
        )
        .get(clubId);

      res.status(201).json({ club: created });
    } catch (err) {
      if (err instanceof ServiceError) {
        db.prepare('DELETE FROM clubs WHERE id = ?').run(clubId);
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (isUniqueConstraintError(err)) {
        res.status(409).json({
          error: 'A club with this name or club ID already exists.',
        });
        return;
      }
      throw err;
    }
  });

  router.get('/clubs/:clubId', (req, res) => {
    const clubId = String(req.params.clubId);
    const club = db
      .prepare(
        `SELECT
           c.*,
           m.full_name AS mentor_name,
           m.email AS mentor_email,
           m.department AS mentor_department,
           m.student_or_employee_id AS mentor_code,
           p.student_id AS president_id,
           pu.full_name AS president_name,
           pu.email AS president_email,
           pu.student_or_employee_id AS president_code
         FROM clubs c
         LEFT JOIN users m ON m.id = c.teacher_mentor_id
         LEFT JOIN club_leadership_assignments p
           ON p.club_id = c.id AND upper(p.position) = 'PRESIDENT' AND p.status = 'ACTIVE'
         LEFT JOIN users pu ON pu.id = p.student_id
         WHERE c.id = ?
         LIMIT 1`
      )
      .get(clubId);

    if (!club) {
      res.status(404).json({ error: 'Club not found.' });
      return;
    }

    const members = db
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
         ORDER BY
           CASE cm.membership_status
             WHEN 'PENDING' THEN 0
             WHEN 'APPROVED' THEN 1
             WHEN 'REJECTED' THEN 2
             ELSE 3
           END,
           cm.updated_at DESC`
      )
      .all(clubId);

    const leadershipHistory = db
      .prepare(
        `SELECT
           cla.*,
           s.full_name AS student_name,
           s.student_or_employee_id AS student_code,
           a.full_name AS assigned_by_name
         FROM club_leadership_assignments cla
         INNER JOIN users s ON s.id = cla.student_id
         INNER JOIN users a ON a.id = cla.assigned_by_admin
         WHERE cla.club_id = ?
         ORDER BY CASE WHEN cla.status = 'ACTIVE' THEN 0 ELSE 1 END, cla.assigned_at DESC`
      )
      .all(clubId);

    res.status(200).json({ club, members, leadershipHistory });
  });

  router.patch('/clubs/:clubId', (req, res) => {
    const parsed = updateClubSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid club update payload.',
      });
      return;
    }

    const clubId = String(req.params.clubId);
    const existing = db
      .prepare('SELECT * FROM clubs WHERE id = ? LIMIT 1')
      .get(clubId) as unknown as ClubRecord | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Club not found.' });
      return;
    }

    const updates = parsed.data;
    const nextName = updates.name ?? existing.name;

    try {
      db.exec('BEGIN');
      db.prepare(
        `UPDATE clubs
         SET name = ?,
             description = ?,
             logo_url = ?,
             category = ?,
             department = ?,
             contact_details = ?,
             status = ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      ).run(
        nextName,
        updates.description ?? existing.description,
        updates.logo_url === undefined ? existing.logo_url : updates.logo_url || null,
        updates.category ?? existing.category,
        updates.department === undefined
          ? existing.department
          : updates.department?.trim() || null,
        updates.contact_details === undefined
          ? existing.contact_details
          : updates.contact_details?.trim() || null,
        updates.status ?? existing.status,
        clubId
      );

      if (updates.name && updates.name !== existing.name) {
        db.prepare('UPDATE club_leadership_assignments SET club_name = ? WHERE club_id = ?').run(
          nextName,
          clubId
        );
      }
      db.exec('COMMIT');

      const updated = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
      res.status(200).json({ club: updated });
    } catch (err) {
      db.exec('ROLLBACK');
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'Another club already uses that name.' });
        return;
      }
      throw err;
    }
  });

  router.patch('/clubs/:clubId/mentor', (req, res) => {
    const parsed = assignMentorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid teacher_mentor_id payload.' });
      return;
    }

    try {
      const club = assignOrChangeTeacherMentor(db, {
        clubId: String(req.params.clubId),
        teacherMentorId: parsed.data.teacher_mentor_id || null,
        adminId: req.user!.id,
      });
      res.status(200).json({ club });
    } catch (err) {
      if (err instanceof ServiceError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  router.put('/clubs/:clubId/president', (req, res) => {
    const parsed = assignPresidentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid student_id payload.' });
      return;
    }

    try {
      const result = assignOrChangeClubPresident(db, {
        clubId: String(req.params.clubId),
        studentId: parsed.data.student_id || null,
        adminId: req.user!.id,
      });
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof ServiceError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  router.patch('/clubs/:clubId/memberships/:membershipId/review', (req, res) => {
    const parsed = reviewMembershipSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid membership review payload.',
      });
      return;
    }

    try {
      const updated = reviewMembershipRequest(db, {
        membershipId: String(req.params.membershipId),
        reviewerId: req.user!.id,
        reviewerRole: 'ADMIN',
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
  });

  // --- CLUB POSITIONS MANAGEMENT ---

  router.get('/positions', (_req, res) => {
    const positions = db
      .prepare(
        `SELECT cp.*, c.name AS club_name
         FROM club_positions cp
         LEFT JOIN clubs c ON c.id = cp.club_id
         ORDER BY cp.is_system_reserved DESC, cp.status ASC, cp.position_name ASC`
      )
      .all();

    res.status(200).json({ positions });
  });

  router.post('/positions', (req, res) => {
    const parsed = createPositionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid position payload.',
      });
      return;
    }

    const { position_name, description, club_id } = parsed.data;
    if (position_name.toLowerCase() === 'president') {
      res.status(400).json({ error: 'President is a built-in reserved position.' });
      return;
    }

    const id = crypto.randomUUID();
    try {
      db.prepare(
        `INSERT INTO club_positions (id, club_id, position_name, description, is_system_reserved, status)
         VALUES (?, ?, ?, ?, 0, 'ACTIVE')`
      ).run(id, club_id || null, position_name, description?.trim() || null);

      const created = db.prepare('SELECT * FROM club_positions WHERE id = ?').get(id);
      res.status(201).json({ position: created });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'This club position already exists.' });
        return;
      }
      throw err;
    }
  });

  router.patch('/positions/:id', (req, res) => {
    const parsed = updatePositionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid position update payload.',
      });
      return;
    }

    const id = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM club_positions WHERE id = ? LIMIT 1')
      .get(id) as Record<string, any> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Position not found.' });
      return;
    }

    if (existing.is_system_reserved) {
      res.status(400).json({
        error: 'The reserved President position cannot be renamed or deactivated.',
      });
      return;
    }

    try {
      db.prepare(
        `UPDATE club_positions
         SET position_name = ?, description = ?, status = ?
         WHERE id = ?`
      ).run(
        parsed.data.position_name ?? existing.position_name,
        parsed.data.description === undefined
          ? existing.description
          : parsed.data.description?.trim() || null,
        parsed.data.status ?? existing.status,
        id
      );

      const updated = db.prepare('SELECT * FROM club_positions WHERE id = ?').get(id);
      res.status(200).json({ position: updated });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'A position with that name already exists.' });
        return;
      }
      throw err;
    }
  });

  // --- LEADERSHIP REGISTRY (Phase 1 compatible + Phase 2 club FK aware) ---

  router.get('/leadership-assignments', (_req, res) => {
    const assignments = db
      .prepare(
        `SELECT
           cla.id,
           cla.student_id,
           cla.club_id,
           cla.club_name,
           cla.position,
           cla.assigned_by_admin,
           cla.assigned_at,
           cla.ended_at,
           cla.status,
           s.full_name AS student_name,
           s.email AS student_email,
           s.student_or_employee_id AS student_code,
           s.department AS student_department,
           a.full_name AS assigned_by_name
         FROM club_leadership_assignments cla
         INNER JOIN users s ON s.id = cla.student_id
         INNER JOIN users a ON a.id = cla.assigned_by_admin
         ORDER BY CASE WHEN cla.status = 'ACTIVE' THEN 0 ELSE 1 END, cla.assigned_at DESC`
      )
      .all();

    res.status(200).json({ assignments });
  });

  router.post('/leadership-assignments', (req, res) => {
    const parsed = createLeadershipSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid leadership assignment data.',
      });
      return;
    }

    const data = parsed.data;
    const normalizedClubId = data.club_id.toLowerCase();

    const club = db
      .prepare('SELECT * FROM clubs WHERE id = ? LIMIT 1')
      .get(normalizedClubId) as unknown as ClubRecord | undefined;

    if (!club) {
      res.status(404).json({
        error: `Club "${normalizedClubId}" does not exist. Create the club first before assigning leadership.`,
      });
      return;
    }

    if (data.position.toUpperCase() === 'PRESIDENT') {
      const existingActivePresident = db
        .prepare(
          "SELECT id FROM club_leadership_assignments WHERE club_id = ? AND upper(position) = 'PRESIDENT' AND status = 'ACTIVE' LIMIT 1"
        )
        .get(normalizedClubId) as { id: string } | undefined;

      if (existingActivePresident) {
        res.status(409).json({
          error: `Club "${normalizedClubId}" already has an active president. Use "Change President" on the club or revoke the existing assignment first.`,
        });
        return;
      }

      try {
        assignOrChangeClubPresident(db, {
          clubId: normalizedClubId,
          studentId: data.student_id,
          adminId: req.user!.id,
        });

        const created = db
          .prepare(
            `SELECT
               cla.id, cla.student_id, cla.club_id, cla.club_name, cla.position,
               cla.assigned_by_admin, cla.assigned_at, cla.ended_at, cla.status,
               s.full_name AS student_name, s.email AS student_email,
               s.student_or_employee_id AS student_code, s.department AS student_department,
               a.full_name AS assigned_by_name
             FROM club_leadership_assignments cla
             INNER JOIN users s ON s.id = cla.student_id
             INNER JOIN users a ON a.id = cla.assigned_by_admin
             WHERE cla.club_id = ? AND upper(cla.position) = 'PRESIDENT' AND cla.status = 'ACTIVE'
             LIMIT 1`
          )
          .get(normalizedClubId);

        res.status(201).json({ assignment: created });
        return;
      } catch (err) {
        if (err instanceof ServiceError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        throw err;
      }
    }

    const student = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(data.student_id) as unknown as UserRecord | undefined;

    if (!student) {
      res.status(404).json({ error: 'Selected student account was not found.' });
      return;
    }
    if (student.primary_role !== 'STUDENT' || student.account_status !== 'ACTIVE') {
      res.status(400).json({
        error: 'Only active STUDENT accounts can hold club leadership positions.',
      });
      return;
    }

    const id = crypto.randomUUID();
    try {
      db.prepare(
        `INSERT INTO club_leadership_assignments (
          id, student_id, club_id, club_name, position, assigned_by_admin, status
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`
      ).run(id, student.id, normalizedClubId, club.name, data.position, req.user!.id);

      const created = db
        .prepare(
          `SELECT
             cla.id, cla.student_id, cla.club_id, cla.club_name, cla.position,
             cla.assigned_by_admin, cla.assigned_at, cla.ended_at, cla.status,
             s.full_name AS student_name, s.email AS student_email,
             s.student_or_employee_id AS student_code, s.department AS student_department,
             a.full_name AS assigned_by_name
           FROM club_leadership_assignments cla
           INNER JOIN users s ON s.id = cla.student_id
           INNER JOIN users a ON a.id = cla.assigned_by_admin
           WHERE cla.id = ?`
        )
        .get(id);

      res.status(201).json({ assignment: created });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({
          error: 'This student already holds that active position for the specified club.',
        });
        return;
      }
      throw err;
    }
  });

  router.patch('/leadership-assignments/:id/revoke', (req, res) => {
    const assignmentId = String(req.params.id);
    const existing = db
      .prepare('SELECT * FROM club_leadership_assignments WHERE id = ? LIMIT 1')
      .get(assignmentId) as Record<string, any> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Leadership assignment not found.' });
      return;
    }

    if (existing.status === 'REVOKED') {
      res.status(400).json({ error: 'Leadership assignment is already revoked.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE club_leadership_assignments
         SET status = 'REVOKED', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      ).run(assignmentId);

      if (String(existing.position).toUpperCase() === 'PRESIDENT') {
        db.prepare(
          `UPDATE club_memberships
           SET position_name = 'General Member',
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE club_id = ? AND student_id = ? AND membership_status = 'APPROVED' AND position_name = 'President'`
        ).run(existing.club_id, existing.student_id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = db
      .prepare('SELECT * FROM club_leadership_assignments WHERE id = ?')
      .get(assignmentId);
    res.status(200).json({ assignment: updated });
  });

  return router;
}
