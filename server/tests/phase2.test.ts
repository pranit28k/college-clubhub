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
  options: { method?: string; body?: unknown; cookie?: string } = {}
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
  return { status: res.status, data, cookie: cookiePair };
}

describe('Phase 2: Club Management, Mentors, Membership Approval & Positions', () => {
  const db = initDatabase(':memory:');
  let server: http.Server;
  let baseUrl = '';

  let adminCookie = '';
  let teacher1Cookie = '';
  let teacher2Cookie = '';
  let studentAaravCookie = '';
  let studentMeeraCookie = '';
  let studentKabirCookie = '';

  let teacher2Id = '';
  let studentMeeraId = '';
  let studentKabirId = '';
  let codingClubId = '';
  let pendingMembershipMeeraId = '';
  let pendingMembershipKabirId = '';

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

    adminCookie = (
      await apiRequest(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD },
      })
    ).cookie!;

    teacher1Cookie = (
      await apiRequest(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'ananya.sharma@college.edu', password: 'Teacher@123' },
      })
    ).cookie!;

    const t2Login = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'rajeshwar.iyer@college.edu', password: 'Teacher@123' },
    });
    teacher2Cookie = t2Login.cookie!;
    teacher2Id = t2Login.data.user.id;

    studentAaravCookie = (
      await apiRequest(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'aarav.kulkarni@college.edu', password: 'Student@123' },
      })
    ).cookie!;

    const meeraLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'meera.nair@college.edu', password: 'Student@123' },
    });
    studentMeeraCookie = meeraLogin.cookie!;
    studentMeeraId = meeraLogin.data.user.id;

    const kabirLogin = await apiRequest(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'kabir.deshmukh@college.edu', password: 'Student@123' },
    });
    studentKabirCookie = kabirLogin.cookie!;
    studentKabirId = kabirLogin.data.user.id;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('1. Admin creates a club and duplicate club creation is prevented', async () => {
    // Student cannot create club
    const studentTry = await apiRequest(baseUrl, '/api/admin/clubs', {
      method: 'POST',
      cookie: studentMeeraCookie,
      body: {
        name: 'Unauthorized Club',
        description: 'Should not succeed because user is student.',
        category: 'Technical',
      },
    });
    assert.equal(studentTry.status, 403);

    const createRes = await apiRequest(baseUrl, '/api/admin/clubs', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Coding & Algorithms Society',
        description: 'Competitive programming, open source sprints, and software workshops.',
        category: 'Technical',
        department: 'Computer Science',
        contact_details: 'coding@college.edu · Lab 3',
        logo_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      },
    });
    assert.equal(createRes.status, 201);
    codingClubId = createRes.data.club.id;
    assert.equal(codingClubId, 'coding-algorithms-society');

    const dupRes = await apiRequest(baseUrl, '/api/admin/clubs', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Coding & Algorithms Society',
        description: 'Duplicate name attempt should fail with 409.',
        category: 'Technical',
      },
    });
    assert.equal(dupRes.status, 409);
  });

  it('2. Admin assigns a teacher mentor (and rejects non-teacher accounts)', async () => {
    const invalidMentor = await apiRequest(baseUrl, `/api/admin/clubs/${codingClubId}/mentor`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { teacher_mentor_id: studentMeeraId },
    });
    assert.equal(invalidMentor.status, 400);

    const assignMentor = await apiRequest(baseUrl, `/api/admin/clubs/${codingClubId}/mentor`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { teacher_mentor_id: teacher2Id },
    });
    assert.equal(assignMentor.status, 200);
    assert.equal(assignMentor.data.club.teacher_mentor_id, teacher2Id);
  });

  it('3 & 4. Admin assigns student as president and president sees additional dashboard', async () => {
    const assignPres = await apiRequest(baseUrl, `/api/admin/clubs/${codingClubId}/president`, {
      method: 'PUT',
      cookie: adminCookie,
      body: { student_id: studentMeeraId },
    });
    assert.equal(assignPres.status, 200);

    const overview = await apiRequest(baseUrl, '/api/student/overview', {
      cookie: studentMeeraCookie,
    });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.presidentAssignments.length, 1);
    assert.equal(overview.data.presidentAssignments[0].club_id, codingClubId);
    assert.equal(overview.data.profile.primary_role, 'STUDENT');

    const presWorkspace = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentMeeraCookie,
    });
    assert.equal(presWorkspace.status, 200);
    assert.equal(presWorkspace.data.club.clubId, codingClubId);
  });

  it('5 & 6. President searches and adds a student; assigned teacher receives request & notification', async () => {
    const searchRes = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/student-search?q=Kabir`,
      { cookie: studentMeeraCookie }
    );
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.students.some((s: any) => s.id === studentKabirId));

    const addRes = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}/memberships`, {
      method: 'POST',
      cookie: studentMeeraCookie,
      body: { student_id: studentKabirId },
    });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.data.membership.membership_status, 'PENDING');
    pendingMembershipKabirId = addRes.data.membership.id;

    // Duplicate pending request must be rejected
    const dupAddRes = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/memberships`,
      {
        method: 'POST',
        cookie: studentMeeraCookie,
        body: { student_id: studentKabirId },
      }
    );
    assert.equal(dupAddRes.status, 409);

    const teacherOverview = await apiRequest(baseUrl, '/api/teacher/overview', {
      cookie: teacher2Cookie,
    });
    assert.equal(teacherOverview.status, 200);
    assert.ok(
      teacherOverview.data.pendingApprovals.some((r: any) => r.id === pendingMembershipKabirId)
    );
    assert.ok(
      teacherOverview.data.notifications.some((n: any) => n.type === 'MEMBERSHIP_REQUEST')
    );
  });

  it('7 & 8. Teacher approves request; student appears in official club member list', async () => {
    const approveRes = await apiRequest(
      baseUrl,
      `/api/teacher/membership-requests/${pendingMembershipKabirId}`,
      {
        method: 'PATCH',
        cookie: teacher2Cookie,
        body: { decision: 'APPROVED' },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.membership.membership_status, 'APPROVED');

    // President sees Kabir in official members list
    const presWorkspace = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentMeeraCookie,
    });
    assert.ok(presWorkspace.data.members.some((m: any) => m.student_id === studentKabirId));

    // Student sees club in My Clubs and approval notification
    const kabirDash = await apiRequest(baseUrl, '/api/student/overview', {
      cookie: studentKabirCookie,
    });
    assert.ok(kabirDash.data.myClubs.some((c: any) => c.club_id === codingClubId));
    assert.ok(kabirDash.data.notifications.some((n: any) => n.type === 'MEMBERSHIP_APPROVED'));
  });

  it('9. Admin customizes positions and President assigns position to approved member (with safeguards)', async () => {
    const createPos = await apiRequest(baseUrl, '/api/admin/positions', {
      method: 'POST',
      cookie: adminCookie,
      body: { position_name: 'Competitive Lead', description: 'Leads ICPC prep.' },
    });
    assert.equal(createPos.status, 201);

    // President cannot assign President position
    const reservedAttempt = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/memberships/${pendingMembershipKabirId}/position`,
      {
        method: 'PATCH',
        cookie: studentMeeraCookie,
        body: { position_name: 'President' },
      }
    );
    assert.equal(reservedAttempt.status, 403);

    // President cannot assign themselves to another position
    const presWorkspace = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentMeeraCookie,
    });
    const meeraMembership = presWorkspace.data.members.find(
      (m: any) => m.student_id === studentMeeraId
    );
    const selfAssign = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/memberships/${meeraMembership.id}/position`,
      {
        method: 'PATCH',
        cookie: studentMeeraCookie,
        body: { position_name: 'Treasurer' },
      }
    );
    assert.equal(selfAssign.status, 403);

    // Valid position assignment to approved member Kabir
    const assignPos = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/memberships/${pendingMembershipKabirId}/position`,
      {
        method: 'PATCH',
        cookie: studentMeeraCookie,
        body: { position_name: 'Competitive Lead' },
      }
    );
    assert.equal(assignPos.status, 200);
    assert.equal(assignPos.data.membership.position_name, 'Competitive Lead');

    // Re-assigning updates history cleanly
    const reassignPos = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/memberships/${pendingMembershipKabirId}/position`,
      {
        method: 'PATCH',
        cookie: studentMeeraCookie,
        body: { position_name: 'Technical Head' },
      }
    );
    assert.equal(reassignPos.status, 200);
    assert.equal(reassignPos.data.membership.position_name, 'Technical Head');
  });

  it('10 & 11. Teacher rejects another membership request and president receives rejection notification', async () => {
    // Meera (coding-club president) requests Aarav to join coding-club
    const aaravMe = await apiRequest(baseUrl, '/api/auth/me', { cookie: studentAaravCookie });
    const aaravId = aaravMe.data.user.id;

    const reqAdd = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}/memberships`, {
      method: 'POST',
      cookie: studentMeeraCookie,
      body: { student_id: aaravId },
    });
    assert.equal(reqAdd.status, 201);
    const reqId = reqAdd.data.membership.id;

    const rejectRes = await apiRequest(
      baseUrl,
      `/api/teacher/membership-requests/${reqId}`,
      {
        method: 'PATCH',
        cookie: teacher2Cookie,
        body: {
          decision: 'REJECTED',
          rejection_reason: 'Club roster is full for this semester.',
        },
      }
    );
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.data.membership.membership_status, 'REJECTED');

    const meeraNotifs = await apiRequest(baseUrl, '/api/notifications', {
      cookie: studentMeeraCookie,
    });
    assert.ok(
      meeraNotifs.data.notifications.some(
        (n: any) =>
          n.type === 'MEMBERSHIP_REJECTED' &&
          n.message.includes('Club roster is full for this semester.')
      )
    );
  });

  it('12, 13 & 14. Strict authorization boundaries for normal students, cross-club presidents, and unassigned teachers', async () => {
    // 12. Normal student (Kabir) cannot access president features
    const normalStudentTry = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentKabirCookie,
    });
    assert.equal(normalStudentTry.status, 403);

    // Ordinary student cannot view private roster on club detail
    const ordinaryClubDetail = await apiRequest(baseUrl, `/api/clubs/${codingClubId}`, {
      cookie: studentKabirCookie,
    });
    assert.equal(ordinaryClubDetail.status, 200);
    assert.equal(ordinaryClubDetail.data.canViewFullRoster, false);
    assert.equal(ordinaryClubDetail.data.members, null);

    // 13. President of robotics-club (Aarav) cannot manage coding-club
    const crossClubRead = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentAaravCookie,
    });
    assert.equal(crossClubRead.status, 403);

    const crossClubAdd = await apiRequest(
      baseUrl,
      `/api/president/clubs/${codingClubId}/memberships`,
      {
        method: 'POST',
        cookie: studentAaravCookie,
        body: { student_id: studentKabirId },
      }
    );
    assert.equal(crossClubAdd.status, 403);

    // 14. Teacher 1 (mentors robotics-club only) cannot view or approve coding-club requests
    const unassignedClubView = await apiRequest(baseUrl, `/api/teacher/clubs/${codingClubId}`, {
      cookie: teacher1Cookie,
    });
    assert.equal(unassignedClubView.status, 403);

    // Robotics-club request submitted by Aarav for Meera cannot be approved by Teacher 2
    const roboticsReq = await apiRequest(baseUrl, '/api/president/clubs/robotics-club/memberships', {
      method: 'POST',
      cookie: studentAaravCookie,
      body: { student_id: studentMeeraId },
    });
    assert.equal(roboticsReq.status, 201);
    pendingMembershipMeeraId = roboticsReq.data.membership.id;

    const unassignedTeacherApprove = await apiRequest(
      baseUrl,
      `/api/teacher/membership-requests/${pendingMembershipMeeraId}`,
      {
        method: 'PATCH',
        cookie: teacher2Cookie,
        body: { decision: 'APPROVED' },
      }
    );
    assert.equal(unassignedTeacherApprove.status, 403);
  });

  it('15. Admin changes the president and old president permissions are immediately revoked', async () => {
    // Transfer coding-club presidency from Meera to Kabir
    const changePres = await apiRequest(baseUrl, `/api/admin/clubs/${codingClubId}/president`, {
      method: 'PUT',
      cookie: adminCookie,
      body: { student_id: studentKabirId },
    });
    assert.equal(changePres.status, 200);

    // Old president (Meera) immediately loses access
    const oldPresTry = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentMeeraCookie,
    });
    assert.equal(oldPresTry.status, 403);

    // New president (Kabir) immediately gains access
    const newPresTry = await apiRequest(baseUrl, `/api/president/clubs/${codingClubId}`, {
      cookie: studentKabirCookie,
    });
    assert.equal(newPresTry.status, 200);

    // Admin overview reflects updated counts
    const adminOverview = await apiRequest(baseUrl, '/api/admin/overview', {
      cookie: adminCookie,
    });
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.data.stats.totalClubs, 2);
    assert.equal(adminOverview.data.stats.activeClubs, 2);
    assert.equal(adminOverview.data.stats.totalAssignedPresidents, 2);
    assert.equal(adminOverview.data.stats.totalAssignedMentors, 2);
  });
});
