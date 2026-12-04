import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { initDatabase } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

process.env.NODE_ENV = 'test';

async function apiRequest(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    cookie?: string;
  } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.cookie ? { Cookie: options.cookie } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const setCookie = res.headers.get('set-cookie');
  const cookiePair = setCookie ? setCookie.split(';')[0] : undefined;
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;

  return { status: res.status, data, cookie: cookiePair, rawSetCookie: setCookie };
}

describe('Phase 1: Authentication, RBAC & Club President Permissions', () => {
  const db = initDatabase(':memory:');
  let server: http.Server;
  let baseUrl = '';

  let adminCookie = '';
  let teacherCookie = '';
  let presidentStudentCookie = '';
  let regularStudentCookie = '';
  let createdStudentId = '';

  before(async () => {
    await seedDatabase(db);
    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('rejects unauthenticated requests to protected routes', async () => {
    const meRes = await apiRequest(baseUrl, '/api/auth/me');
    assert.equal(meRes.status, 401);

    const adminRes = await apiRequest(baseUrl, '/api/admin/overview');
    assert.equal(adminRes.status, 401);
  });

  it('1 & 4. Admin can log in, persist session on refresh (/auth/me), and see overview metrics', async () => {
    const loginRes = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.primary_role, 'ADMIN');
    assert.equal('password_hash' in loginRes.data.user, false);
    assert.ok(loginRes.cookie);
    adminCookie = loginRes.cookie;

    // Simulate browser refresh via /api/auth/me
    const meRes = await apiRequest(baseUrl, '/api/auth/me', { cookie: adminCookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.email, env.SEED_ADMIN_EMAIL.toLowerCase());

    const overviewRes = await apiRequest(baseUrl, '/api/admin/overview', { cookie: adminCookie });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.data.stats.totalClubs, 1);
    assert.equal(overviewRes.data.stats.totalEvents, 0);
    assert.equal(overviewRes.data.stats.totalStudents, 3);
    assert.equal(overviewRes.data.stats.totalTeachers, 2);
  });

  it('2 & 9. Teacher can log in, see teacher dashboard, and is blocked from admin routes', async () => {
    const loginRes = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'ananya.sharma@college.edu', password: 'Teacher@123' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.primary_role, 'TEACHER');
    teacherCookie = loginRes.cookie!;

    const teacherDash = await apiRequest(baseUrl, '/api/teacher/overview', {
      cookie: teacherCookie,
    });
    assert.equal(teacherDash.status, 200);
    assert.equal(teacherDash.data.assignedClubs.length, 1);
    assert.equal(teacherDash.data.assignedClubs[0].id, 'robotics-club');
    assert.deepEqual(teacherDash.data.pendingApprovals, []);

    const blockedAdmin = await apiRequest(baseUrl, '/api/admin/users', {
      cookie: teacherCookie,
    });
    assert.equal(blockedAdmin.status, 403);
  });

  it('3 & 8. Student can log in, see student dashboard, and cannot access admin or teacher routes', async () => {
    const loginRes = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'meera.nair@college.edu', password: 'Student@123' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.primary_role, 'STUDENT');
    regularStudentCookie = loginRes.cookie!;

    const studentDash = await apiRequest(baseUrl, '/api/student/overview', {
      cookie: regularStudentCookie,
    });
    assert.equal(studentDash.status, 200);
    assert.equal(studentDash.data.presidentAssignments.length, 0);

    const blockedAdmin = await apiRequest(baseUrl, '/api/admin/overview', {
      cookie: regularStudentCookie,
    });
    assert.equal(blockedAdmin.status, 403);

    const blockedTeacher = await apiRequest(baseUrl, '/api/teacher/overview', {
      cookie: regularStudentCookie,
    });
    assert.equal(blockedTeacher.status, 403);
  });

  it('5 & 6. Admin can create student and teacher accounts, and created accounts can log in', async () => {
    const createStudent = await apiRequest(baseUrl, '/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        full_name: 'Rohan Joshi',
        email: 'rohan.joshi@college.edu',
        student_or_employee_id: 'STU-2026-099',
        password: 'Password@123',
        primary_role: 'STUDENT',
        department: 'Mechanical Engineering',
      },
    });
    assert.equal(createStudent.status, 201);
    createdStudentId = createStudent.data.user.id;

    const createTeacher = await apiRequest(baseUrl, '/api/admin/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        full_name: 'Prof. Vikram Menon',
        email: 'vikram.menon@college.edu',
        student_or_employee_id: 'FAC-220',
        password: 'Password@123',
        primary_role: 'TEACHER',
        department: 'Physics',
      },
    });
    assert.equal(createTeacher.status, 201);

    const newTeacherLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'vikram.menon@college.edu', password: 'Password@123' },
    });
    assert.equal(newTeacherLogin.status, 200);
    assert.equal(newTeacherLogin.data.user.primary_role, 'TEACHER');
  });

  it('7. Admin can edit user details and deactivate/reactivate accounts (immediately invalidating sessions)', async () => {
    const newStudentLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'rohan.joshi@college.edu', password: 'Password@123' },
    });
    assert.equal(newStudentLogin.status, 200);
    const rohanCookie = newStudentLogin.cookie!;

    const editRes = await apiRequest(baseUrl, `/api/admin/users/${createdStudentId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { department: 'Aerospace Engineering' },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.user.department, 'Aerospace Engineering');

    const deactivateRes = await apiRequest(
      baseUrl,
      `/api/admin/users/${createdStudentId}/status`,
      {
        method: 'PATCH',
        cookie: adminCookie,
        body: { account_status: 'INACTIVE' },
      }
    );
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.data.user.account_status, 'INACTIVE');

    // Existing session cookie must immediately be rejected
    const activeSessionCheck = await apiRequest(baseUrl, '/api/auth/me', {
      cookie: rohanCookie,
    });
    assert.equal(activeSessionCheck.status, 403);

    // Deactivated account cannot log in
    const deactivatedLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'rohan.joshi@college.edu', password: 'Password@123' },
    });
    assert.equal(deactivatedLogin.status, 403);
  });

  it('10 & 11. Club President retains STUDENT primary role, gets club-scoped permissions, and is blocked from other clubs', async () => {
    const loginRes = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav.kulkarni@college.edu', password: 'Student@123' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.primary_role, 'STUDENT');
    presidentStudentCookie = loginRes.cookie!;

    const studentDash = await apiRequest(baseUrl, '/api/student/overview', {
      cookie: presidentStudentCookie,
    });
    assert.equal(studentDash.status, 200);
    assert.equal(studentDash.data.presidentAssignments.length, 1);
    assert.equal(studentDash.data.presidentAssignments[0].club_id, 'robotics-club');

    // Allowed: assigned club
    const ownClubRes = await apiRequest(baseUrl, '/api/president/clubs/robotics-club', {
      cookie: presidentStudentCookie,
    });
    assert.equal(ownClubRes.status, 200);
    assert.equal(ownClubRes.data.club.clubId, 'robotics-club');

    // Denied: another club
    const otherClubRes = await apiRequest(baseUrl, '/api/president/clubs/drama-club', {
      cookie: presidentStudentCookie,
    });
    assert.equal(otherClubRes.status, 403);

    // Denied: ordinary student accessing robotics-club president panel
    const nonPresidentRes = await apiRequest(baseUrl, '/api/president/clubs/robotics-club', {
      cookie: regularStudentCookie,
    });
    assert.equal(nonPresidentRes.status, 403);

    // Denied: president cannot access global admin routes
    const adminCheck = await apiRequest(baseUrl, '/api/admin/overview', {
      cookie: presidentStudentCookie,
    });
    assert.equal(adminCheck.status, 403);
  });

  it('Admin can assign and revoke club president permissions dynamically', async () => {
    // Reactivate Rohan, create music-club, and assign him as president of music-club
    await apiRequest(baseUrl, `/api/admin/users/${createdStudentId}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { account_status: 'ACTIVE' },
    });

    const clubRes = await apiRequest(baseUrl, '/api/admin/clubs', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        id: 'music-club',
        name: 'Campus Music Society',
        description: 'Campus instrumental and vocal performance society.',
        category: 'Cultural',
      },
    });
    assert.equal(clubRes.status, 201);

    const assignRes = await apiRequest(baseUrl, '/api/admin/leadership-assignments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        student_id: createdStudentId,
        club_id: 'music-club',
        club_name: 'Campus Music Society',
        position: 'PRESIDENT',
      },
    });
    assert.equal(assignRes.status, 201);
    const assignmentId = assignRes.data.assignment.id;

    // Duplicate active president for same club must be blocked
    const dupRes = await apiRequest(baseUrl, '/api/admin/leadership-assignments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        student_id: createdStudentId,
        club_id: 'music-club',
        club_name: 'Campus Music Society',
        position: 'PRESIDENT',
      },
    });
    assert.equal(dupRes.status, 409);

    const rohanLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'rohan.joshi@college.edu', password: 'Password@123' },
    });
    const rohanCookie = rohanLogin.cookie!;

    const musicAccess = await apiRequest(baseUrl, '/api/president/clubs/music-club', {
      cookie: rohanCookie,
    });
    assert.equal(musicAccess.status, 200);

    // Revoke and verify immediate denial
    const revokeRes = await apiRequest(
      baseUrl,
      `/api/admin/leadership-assignments/${assignmentId}/revoke`,
      { method: 'PATCH', cookie: adminCookie }
    );
    assert.equal(revokeRes.status, 200);

    const revokedAccess = await apiRequest(baseUrl, '/api/president/clubs/music-club', {
      cookie: rohanCookie,
    });
    assert.equal(revokedAccess.status, 403);
  });

  it('12. Logout clears session cookie', async () => {
    const logoutRes = await apiRequest(baseUrl, '/api/auth/logout', {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(logoutRes.status, 200);
    assert.ok(logoutRes.rawSetCookie?.includes('clgclub_session=;'));
  });
});
