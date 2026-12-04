export type PrimaryRole = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type AccountStatus = 'ACTIVE' | 'INACTIVE';
export type ClubStatus = 'ACTIVE' | 'INACTIVE';
export type MembershipStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REMOVED';
export type LeadershipStatus = 'ACTIVE' | 'REVOKED';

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
  student_name?: string;
  student_email?: string;
  student_code?: string;
  student_department?: string;
  assigned_by_name?: string;
}

export interface User {
  id: string;
  full_name: string;
  email: string;
  student_or_employee_id: string;
  primary_role: PrimaryRole;
  department: string;
  profile_image: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
  leadershipAssignments?: LeadershipAssignment[];
}

export interface AdminOverviewStats {
  totalStudents: number;
  activeStudents: number;
  totalTeachers: number;
  activeTeachers: number;
  totalAdmins: number;
  totalUsers: number;
  totalClubs: number;
  activeClubs: number;
  totalClubMembers: number;
  totalAssignedPresidents: number;
  totalAssignedMentors: number;
  totalEvents: number;
  activeLeadershipAssignments: number;
}

export interface Club {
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
  mentor_name?: string | null;
  mentor_email?: string | null;
  mentor_department?: string | null;
  mentor_code?: string | null;
  president_id?: string | null;
  president_name?: string | null;
  president_email?: string | null;
  president_code?: string | null;
  president_department?: string | null;
  member_count?: number;
  pending_count?: number;
  myMembership?: {
    id?: string;
    membership_status: MembershipStatus;
    position_name: string;
    rejection_reason: string | null;
  } | null;
}

export interface ClubPosition {
  id: string;
  club_id: string | null;
  club_name?: string | null;
  position_name: string;
  description: string | null;
  is_system_reserved: number;
  status: ClubStatus;
  created_at?: string;
}

export interface ClubMembership {
  id: string;
  club_id: string;
  club_name?: string;
  student_id: string;
  membership_status: MembershipStatus;
  position_name: string;
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  student_name?: string;
  student_email?: string;
  student_code?: string;
  student_department?: string;
  requested_by_name?: string;
  approved_by_name?: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  related_club_id: string | null;
  club_name?: string | null;
  is_read: number;
  created_at: string;
}

export interface StudentSearchResult {
  id: string;
  full_name: string;
  email: string;
  student_or_employee_id: string;
  department: string;
  existing_membership_status: MembershipStatus | null;
}

export interface ClubPresidentWorkspace {
  club: Club & {
    clubId: string;
    clubName: string;
    position: string;
    assignedAt: string;
    scope: string;
    permissions: string[];
  };
  stats: {
    approvedMembers: number;
    pendingRequests: number;
    rejectedRequests: number;
  };
  members: ClubMembership[];
  requests: ClubMembership[];
  availablePositions: ClubPosition[];
  leadershipHistory: LeadershipAssignment[];
}
