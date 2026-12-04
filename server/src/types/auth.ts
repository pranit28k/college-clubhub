export type PrimaryRole = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type AccountStatus = 'ACTIVE' | 'INACTIVE';
export type ClubStatus = 'ACTIVE' | 'INACTIVE';
export type MembershipStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REMOVED';
export type LeadershipStatus = 'ACTIVE' | 'REVOKED';

export interface UserRecord {
  id: string;
  full_name: string;
  email: string;
  student_or_employee_id: string;
  password_hash: string;
  primary_role: PrimaryRole;
  department: string;
  profile_image: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export type PublicUser = Omit<UserRecord, 'password_hash'>;

export interface LeadershipAssignment {
  id: string;
  student_id: string;
  club_id: string;
  club_name: string;
  position: string;
  assigned_by_admin: string;
  assigned_at: string;
  ended_at: string | null;
  status: LeadershipStatus;
}

export interface AuthenticatedUser extends PublicUser {
  leadershipAssignments: LeadershipAssignment[];
}

export interface ClubRecord {
  id: string;
  name: string;
  description: string;
  logo_url: string | null;
  category: string;
  department: string | null;
  contact_details: string | null;
  teacher_mentor_id: string | null;
  status: ClubStatus;
  created_at: string;
  updated_at: string;
}
