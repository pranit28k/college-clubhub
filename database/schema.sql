PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  student_or_employee_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  primary_role TEXT NOT NULL CHECK (primary_role IN ('ADMIN', 'TEACHER', 'STUDENT')),
  department TEXT NOT NULL,
  profile_image TEXT,
  account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_users_primary_role ON users(primary_role);
CREATE INDEX IF NOT EXISTS idx_users_account_status ON users(account_status);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

CREATE TABLE IF NOT EXISTS clubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL,
  logo_url TEXT,
  category TEXT NOT NULL,
  department TEXT,
  contact_details TEXT,
  teacher_mentor_id TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (teacher_mentor_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_clubs_status ON clubs(status);
CREATE INDEX IF NOT EXISTS idx_clubs_category ON clubs(category);
CREATE INDEX IF NOT EXISTS idx_clubs_mentor ON clubs(teacher_mentor_id);

CREATE TABLE IF NOT EXISTS club_positions (
  id TEXT PRIMARY KEY,
  club_id TEXT,
  position_name TEXT NOT NULL COLLATE NOCASE,
  description TEXT,
  is_system_reserved INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_club_position_name
  ON club_positions(COALESCE(club_id, '__GLOBAL__'), position_name);

CREATE TABLE IF NOT EXISTS club_memberships (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  membership_status TEXT NOT NULL CHECK (membership_status IN ('PENDING', 'APPROVED', 'REJECTED', 'REMOVED')),
  position_name TEXT NOT NULL DEFAULT 'General Member',
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT,
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_cm_club_id ON club_memberships(club_id);
CREATE INDEX IF NOT EXISTS idx_cm_student_id ON club_memberships(student_id);
CREATE INDEX IF NOT EXISTS idx_cm_status ON club_memberships(membership_status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_or_pending_membership
  ON club_memberships(club_id, student_id)
  WHERE membership_status IN ('PENDING', 'APPROVED');

CREATE TABLE IF NOT EXISTS club_leadership_assignments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  club_id TEXT NOT NULL,
  club_name TEXT NOT NULL,
  position TEXT NOT NULL,
  assigned_by_admin TEXT NOT NULL,
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ended_at TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_by_admin) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_cla_student_id ON club_leadership_assignments(student_id);
CREATE INDEX IF NOT EXISTS idx_cla_club_id ON club_leadership_assignments(club_id);
CREATE INDEX IF NOT EXISTS idx_cla_status ON club_leadership_assignments(status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_club_president
  ON club_leadership_assignments(club_id)
  WHERE upper(position) = 'PRESIDENT' AND status = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_student_club_position
  ON club_leadership_assignments(student_id, club_id, position)
  WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL,
  related_club_id TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (related_club_id) REFERENCES clubs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read
  ON notifications(user_id, is_read, created_at DESC);
