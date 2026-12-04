-- PostgreSQL / Supabase compatible schema (Phase 1 + Phase 2)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email CITEXT NOT NULL UNIQUE,
  student_or_employee_id CITEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  primary_role TEXT NOT NULL CHECK (primary_role IN ('ADMIN', 'TEACHER', 'STUDENT')),
  department TEXT NOT NULL,
  profile_image TEXT,
  account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_primary_role ON users(primary_role);
CREATE INDEX IF NOT EXISTS idx_users_account_status ON users(account_status);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

CREATE TABLE IF NOT EXISTS clubs (
  id TEXT PRIMARY KEY,
  name CITEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  logo_url TEXT,
  category TEXT NOT NULL,
  department TEXT,
  contact_details TEXT,
  teacher_mentor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clubs_status ON clubs(status);
CREATE INDEX IF NOT EXISTS idx_clubs_category ON clubs(category);
CREATE INDEX IF NOT EXISTS idx_clubs_mentor ON clubs(teacher_mentor_id);

CREATE TABLE IF NOT EXISTS club_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id TEXT REFERENCES clubs(id) ON DELETE CASCADE,
  position_name CITEXT NOT NULL,
  description TEXT,
  is_system_reserved BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_club_position_name
  ON club_positions(COALESCE(club_id, '__GLOBAL__'), position_name);

CREATE TABLE IF NOT EXISTS club_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  membership_status TEXT NOT NULL CHECK (membership_status IN ('PENDING', 'APPROVED', 'REJECTED', 'REMOVED')),
  position_name TEXT NOT NULL DEFAULT 'General Member',
  requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cm_club_id ON club_memberships(club_id);
CREATE INDEX IF NOT EXISTS idx_cm_student_id ON club_memberships(student_id);
CREATE INDEX IF NOT EXISTS idx_cm_status ON club_memberships(membership_status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_or_pending_membership
  ON club_memberships(club_id, student_id)
  WHERE membership_status IN ('PENDING', 'APPROVED');

CREATE TABLE IF NOT EXISTS club_leadership_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  club_name TEXT NOT NULL,
  position TEXT NOT NULL,
  assigned_by_admin UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED'))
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
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL,
  related_club_id TEXT REFERENCES clubs(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read
  ON notifications(user_id, is_read, created_at DESC);
