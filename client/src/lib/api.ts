import type {
  AccountStatus,
  AdminOverviewStats,
  Club,
  ClubMembership,
  ClubPosition,
  ClubPresidentWorkspace,
  ClubStatus,
  LeadershipAssignment,
  NotificationItem,
  PrimaryRole,
  StudentSearchResult,
  User,
} from '../types/auth';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.error || 'Request failed.', response.status);
  }

  return data as T;
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
    me: () => request<{ user: User }>('/auth/me'),
    updateProfile: (payload: {
      full_name?: string;
      department?: string;
      profile_image?: string | null;
      currentPassword?: string;
      newPassword?: string;
    }) =>
      request<{ user: User }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },

  notifications: {
    list: () => request<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications'),
    markRead: (id: string) =>
      request<{ message: string }>(`/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: () =>
      request<{ message: string }>('/notifications/read-all', { method: 'PATCH' }),
  },

  clubs: {
    list: (params?: { search?: string; category?: string; status?: string }) => {
      const query = new URLSearchParams();
      if (params?.search) query.set('search', params.search);
      if (params?.category && params.category !== 'ALL') query.set('category', params.category);
      if (params?.status && params.status !== 'ALL') query.set('status', params.status);
      const qs = query.toString();
      return request<{ clubs: Club[] }>(`/clubs${qs ? `?${qs}` : ''}`);
    },
    getDetail: (clubId: string) =>
      request<{
        club: Club;
        leadership: Array<{
          id: string;
          position: string;
          assigned_at: string;
          student_name: string;
          student_department: string;
        }>;
        myMembership: ClubMembership | null;
        canViewFullRoster: boolean;
        members: ClubMembership[] | null;
      }>(`/clubs/${encodeURIComponent(clubId)}`),
  },

  admin: {
    getOverview: () =>
      request<{ stats: AdminOverviewStats; recentUsers: User[] }>('/admin/overview'),

    listUsers: (params?: { role?: string; status?: string; search?: string }) => {
      const query = new URLSearchParams();
      if (params?.role && params.role !== 'ALL') query.set('role', params.role);
      if (params?.status && params.status !== 'ALL') query.set('status', params.status);
      if (params?.search) query.set('search', params.search);
      const qs = query.toString();
      return request<{ users: User[] }>(`/admin/users${qs ? `?${qs}` : ''}`);
    },

    createUser: (payload: {
      full_name: string;
      email: string;
      student_or_employee_id: string;
      password: string;
      primary_role: PrimaryRole;
      department: string;
      account_status?: AccountStatus;
    }) =>
      request<{ user: User }>('/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    updateUser: (
      id: string,
      payload: {
        full_name?: string;
        email?: string;
        student_or_employee_id?: string;
        password?: string;
        primary_role?: PrimaryRole;
        department?: string;
        account_status?: AccountStatus;
      }
    ) =>
      request<{ user: User }>(`/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    updateUserStatus: (id: string, account_status: AccountStatus) =>
      request<{ user: User }>(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ account_status }),
      }),

    listClubs: () => request<{ clubs: Club[] }>('/admin/clubs'),

    createClub: (payload: {
      id?: string;
      name: string;
      description: string;
      logo_url?: string | null;
      category: string;
      department?: string | null;
      contact_details?: string | null;
      teacher_mentor_id?: string | null;
      president_student_id?: string | null;
      status?: ClubStatus;
    }) =>
      request<{ club: Club }>('/admin/clubs', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getClubDetail: (clubId: string) =>
      request<{
        club: Club;
        members: ClubMembership[];
        leadershipHistory: LeadershipAssignment[];
      }>(`/admin/clubs/${encodeURIComponent(clubId)}`),

    updateClub: (
      clubId: string,
      payload: {
        name?: string;
        description?: string;
        logo_url?: string | null;
        category?: string;
        department?: string | null;
        contact_details?: string | null;
        status?: ClubStatus;
      }
    ) =>
      request<{ club: Club }>(`/admin/clubs/${encodeURIComponent(clubId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    assignMentor: (clubId: string, teacher_mentor_id: string | null) =>
      request<{ club: Club }>(`/admin/clubs/${encodeURIComponent(clubId)}/mentor`, {
        method: 'PATCH',
        body: JSON.stringify({ teacher_mentor_id }),
      }),

    assignPresident: (clubId: string, student_id: string | null) =>
      request<{ club: Club }>(`/admin/clubs/${encodeURIComponent(clubId)}/president`, {
        method: 'PUT',
        body: JSON.stringify({ student_id }),
      }),

    reviewMembership: (
      clubId: string,
      membershipId: string,
      decision: 'APPROVED' | 'REJECTED',
      rejection_reason?: string
    ) =>
      request<{ membership: ClubMembership }>(
        `/admin/clubs/${encodeURIComponent(clubId)}/memberships/${membershipId}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({ decision, rejection_reason }),
        }
      ),

    listPositions: () => request<{ positions: ClubPosition[] }>('/admin/positions'),

    createPosition: (payload: {
      position_name: string;
      description?: string | null;
      club_id?: string | null;
    }) =>
      request<{ position: ClubPosition }>('/admin/positions', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    updatePosition: (
      id: string,
      payload: { position_name?: string; description?: string | null; status?: ClubStatus }
    ) =>
      request<{ position: ClubPosition }>(`/admin/positions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    listLeadership: () =>
      request<{ assignments: LeadershipAssignment[] }>('/admin/leadership-assignments'),

    assignLeadership: (payload: {
      student_id: string;
      club_id: string;
      club_name?: string;
      position: string;
    }) =>
      request<{ assignment: LeadershipAssignment }>('/admin/leadership-assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    revokeLeadership: (id: string) =>
      request<{ assignment: LeadershipAssignment }>(`/admin/leadership-assignments/${id}/revoke`, {
        method: 'PATCH',
      }),
  },

  teacher: {
    getOverview: () =>
      request<{
        profile: User;
        assignedClubs: Club[];
        assignedEvents: unknown[];
        pendingApprovals: ClubMembership[];
        approvalHistory: ClubMembership[];
        notifications: NotificationItem[];
      }>('/teacher/overview'),

    getClubDetail: (clubId: string) =>
      request<{ club: Club; memberships: ClubMembership[] }>(
        `/teacher/clubs/${encodeURIComponent(clubId)}`
      ),

    reviewMembership: (
      membershipId: string,
      decision: 'APPROVED' | 'REJECTED',
      rejection_reason?: string
    ) =>
      request<{ membership: ClubMembership }>(`/teacher/membership-requests/${membershipId}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, rejection_reason }),
      }),
  },

  student: {
    getOverview: () =>
      request<{
        profile: User;
        myClubs: Array<{
          membership_id: string;
          club_id: string;
          membership_status: string;
          position_name: string;
          approved_at: string;
          club_name: string;
          category: string;
          department: string | null;
          logo_url: string | null;
          club_status: ClubStatus;
          mentor_name: string | null;
        }>;
        myRequests: Array<{
          id: string;
          club_id: string;
          membership_status: 'PENDING' | 'REJECTED';
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
          club_name: string;
          category: string;
        }>;
        upcomingEvents: unknown[];
        myRegistrations: unknown[];
        myAttendance: unknown[];
        notifications: NotificationItem[];
        presidentAssignments: LeadershipAssignment[];
      }>('/student/overview'),

    getPresidentWorkspace: (clubId: string) =>
      request<ClubPresidentWorkspace>(`/president/clubs/${encodeURIComponent(clubId)}`),

    searchClubStudents: (clubId: string, q: string) =>
      request<{ students: StudentSearchResult[] }>(
        `/president/clubs/${encodeURIComponent(clubId)}/student-search?q=${encodeURIComponent(q)}`
      ),

    submitMembershipRequest: (clubId: string, student_id: string) =>
      request<{ membership: ClubMembership }>(
        `/president/clubs/${encodeURIComponent(clubId)}/memberships`,
        {
          method: 'POST',
          body: JSON.stringify({ student_id }),
        }
      ),

    assignMemberPosition: (clubId: string, membershipId: string, position_name: string) =>
      request<{ membership: ClubMembership }>(
        `/president/clubs/${encodeURIComponent(clubId)}/memberships/${membershipId}/position`,
        {
          method: 'PATCH',
          body: JSON.stringify({ position_name }),
        }
      ),

    removeMember: (clubId: string, membershipId: string) =>
      request<{ message: string }>(
        `/president/clubs/${encodeURIComponent(clubId)}/memberships/${membershipId}/remove`,
        { method: 'PATCH' }
      ),
  },
};
