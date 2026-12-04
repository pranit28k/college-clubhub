import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';
import { initDatabase } from './database.js';

const DEFAULT_CLUB_POSITIONS = [
  { name: 'President', description: 'Primary student leader assigned by Administration.', reserved: 1 },
  { name: 'Vice President', description: 'Supports the club president and operations.', reserved: 0 },
  { name: 'Secretary', description: 'Manages meeting minutes, records, and communications.', reserved: 0 },
  { name: 'Treasurer', description: 'Maintains club budget and expense tracking.', reserved: 0 },
  { name: 'Technical Head', description: 'Leads technical workshops, projects, and tooling.', reserved: 0 },
  { name: 'Event Coordinator', description: 'Coordinates logistics and execution of club activities.', reserved: 0 },
  { name: 'Design Head', description: 'Oversees club visual identity and creatives.', reserved: 0 },
  { name: 'Marketing Head', description: 'Drives campus outreach and club promotions.', reserved: 0 },
  { name: 'General Member', description: 'Official approved club member.', reserved: 0 },
];

export async function seedDatabase(
  db: DatabaseSync
): Promise<{ createdAdmin: boolean; seededDemoUsers: number; seededClub: boolean }> {
  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE primary_role = 'ADMIN' LIMIT 1")
    .get() as { id: string } | undefined;

  let adminId: string;
  let createdAdmin = false;

  if (!existingAdmin) {
    adminId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12);
    db.prepare(
      `INSERT INTO users (
        id, full_name, email, student_or_employee_id, password_hash,
        primary_role, department, profile_image, account_status
      ) VALUES (?, ?, ?, ?, ?, 'ADMIN', ?, NULL, 'ACTIVE')`
    ).run(
      adminId,
      env.SEED_ADMIN_NAME,
      env.SEED_ADMIN_EMAIL.toLowerCase(),
      env.SEED_ADMIN_ID,
      passwordHash,
      env.SEED_ADMIN_DEPT
    );
    createdAdmin = true;
  } else {
    adminId = existingAdmin.id;
  }

  // Ensure default global club positions exist idempotently
  const insertPos = db.prepare(
    `INSERT OR IGNORE INTO club_positions (id, club_id, position_name, description, is_system_reserved, status)
     VALUES (?, NULL, ?, ?, ?, 'ACTIVE')`
  );
  for (const pos of DEFAULT_CLUB_POSITIONS) {
    insertPos.run(crypto.randomUUID(), pos.name, pos.description, pos.reserved);
  }

  const userCountRow = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  let seededDemoUsers = 0;
  let seededClub = false;

  // Seed initial teachers, students, and sample club only on fresh setup
  if (userCountRow.count <= 1) {
    const teacherPassword = await bcrypt.hash('Teacher@123', 12);
    const studentPassword = await bcrypt.hash('Student@123', 12);

    const teacherId = crypto.randomUUID();
    const secondTeacherId = crypto.randomUUID();
    const presidentStudentId = crypto.randomUUID();
    const regularStudentId = crypto.randomUUID();
    const thirdStudentId = crypto.randomUUID();

    const insertUser = db.prepare(
      `INSERT INTO users (
        id, full_name, email, student_or_employee_id, password_hash,
        primary_role, department, profile_image, account_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'ACTIVE')`
    );

    insertUser.run(
      teacherId,
      'Prof. Ananya Sharma',
      'ananya.sharma@college.edu',
      'FAC-104',
      teacherPassword,
      'TEACHER',
      'Computer Science'
    );

    insertUser.run(
      secondTeacherId,
      'Prof. Rajeshwar Iyer',
      'rajeshwar.iyer@college.edu',
      'FAC-108',
      teacherPassword,
      'TEACHER',
      'Electronics & Communication'
    );

    insertUser.run(
      presidentStudentId,
      'Aarav Kulkarni',
      'aarav.kulkarni@college.edu',
      'STU-2026-001',
      studentPassword,
      'STUDENT',
      'Computer Science'
    );

    insertUser.run(
      regularStudentId,
      'Meera Nair',
      'meera.nair@college.edu',
      'STU-2026-002',
      studentPassword,
      'STUDENT',
      'Electronics & Communication'
    );

    insertUser.run(
      thirdStudentId,
      'Kabir Deshmukh',
      'kabir.deshmukh@college.edu',
      'STU-2026-003',
      studentPassword,
      'STUDENT',
      'Computer Science'
    );

    db.prepare(
      `INSERT INTO clubs (
        id, name, description, logo_url, category, department, contact_details, teacher_mentor_id, status
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'ACTIVE')`
    ).run(
      'robotics-club',
      'Robotics & AI Club',
      'Student engineering collective building autonomous bots, computer vision systems, and applied AI prototypes.',
      'Technical',
      'Computer Science',
      'robotics@college.edu · Lab Block B-204',
      teacherId
    );

    db.prepare(
      `INSERT INTO club_memberships (
        id, club_id, student_id, membership_status, position_name, requested_by, approved_by, approved_at
      ) VALUES (?, 'robotics-club', ?, 'APPROVED', 'President', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
    ).run(crypto.randomUUID(), presidentStudentId, adminId, adminId);

    db.prepare(
      `INSERT INTO club_leadership_assignments (
        id, student_id, club_id, club_name, position, assigned_by_admin, status
      ) VALUES (?, ?, 'robotics-club', 'Robotics & AI Club', 'PRESIDENT', ?, 'ACTIVE')`
    ).run(crypto.randomUUID(), presidentStudentId, adminId);

    seededDemoUsers = 5;
    seededClub = true;
  }

  return { createdAdmin, seededDemoUsers, seededClub };
}

const isDirectExecution = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');

if (isDirectExecution) {
  const db = initDatabase();
  seedDatabase(db)
    .then((result) => {
      console.log('Database initialized and seeded:', result);
      db.close();
    })
    .catch((err) => {
      console.error('Failed to seed database:', err);
      db.close();
      process.exit(1);
    });
}
