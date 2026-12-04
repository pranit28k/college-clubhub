import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Building2,
  Calendar,
  CheckSquare,
  Compass,
  Loader2,
  Ticket,
  UserCircle,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { NotificationsPanel } from '../../components/NotificationsPanel';
import { RoleBadge, StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { ClubStatus, LeadershipAssignment, User } from '../../types/auth';

interface MyClubItem {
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
}

interface MyRequestItem {
  id: string;
  club_id: string;
  membership_status: 'PENDING' | 'REJECTED';
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  club_name: string;
  category: string;
}

export function StudentDashboardPage() {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<User | null>(null);
  const [myClubs, setMyClubs] = useState<MyClubItem[]>([]);
  const [myRequests, setMyRequests] = useState<MyRequestItem[]>([]);
  const [presidentAssignments, setPresidentAssignments] = useState<LeadershipAssignment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.student
      .getOverview()
      .then((data) => {
        if (!active) return;
        setProfile(data.profile);
        setMyClubs(data.myClubs);
        setMyRequests(data.myRequests);
        setPresidentAssignments(data.presidentAssignments);
      })
      .catch((err) => {
        if (!active) return;
        showToast(
          err instanceof ApiError ? err.message : 'Failed to load student dashboard.',
          'error'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [showToast]);

  return (
    <AppShell
      title="Student Dashboard"
      subtitle="Explore campus clubs, track your memberships, and view notifications"
    >
      {loading || !profile ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Welcome section */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                  Student Portal
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">
                  Welcome, {profile.full_name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {profile.department} · Student ID:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {profile.student_or_employee_id}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/clubs"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Explore Clubs</span>
                </Link>
                <RoleBadge role={profile.primary_role} />
                <StatusBadge status={profile.account_status} />
              </div>
            </div>
          </div>

          {/* Conditional Club President Section */}
          {presidentAssignments.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-6 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Club President Dashboard
                  </h3>
                  <p className="text-xs text-slate-600">
                    Manage members, submit membership requests for teacher approval, and assign club
                    positions for your assigned club(s).
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {presidentAssignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className="flex items-center justify-between rounded-lg border border-amber-200/80 bg-white p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {assignment.club_name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Club ID: <span className="font-mono">{assignment.club_id}</span>
                      </p>
                    </div>
                    <Link
                      to={`/student/president/${assignment.club_id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                    >
                      <span>Manage Club</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Profile + My Clubs */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2">
                <UserCircle className="h-5 w-5 text-indigo-600" />
                <h3 className="text-base font-semibold text-slate-900">Profile Information</h3>
              </div>
              <dl className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="font-medium text-slate-900">{profile.full_name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="truncate font-medium text-slate-900">{profile.email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Student ID</dt>
                  <dd className="font-mono text-xs font-semibold text-slate-800">
                    {profile.student_or_employee_id}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900">{profile.department}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">My Clubs</h3>
                <Link
                  to="/clubs"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Explore directory
                </Link>
              </div>
              {myClubs.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No club memberships yet"
                  description="When a club president adds you and the faculty mentor approves, your club and assigned position will appear here."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {myClubs.map((c) => (
                    <Link
                      key={c.membership_id}
                      to={`/clubs/${c.club_id}`}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-indigo-200 hover:bg-white"
                    >
                      <ClubLogo name={c.club_name} logoUrl={c.logo_url} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {c.club_name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">{c.category}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                            {c.position_name}
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            APPROVED
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {myRequests.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Membership Request Updates
                  </p>
                  <div className="space-y-2">
                    {myRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{req.club_name}</span>
                          {req.rejection_reason && (
                            <p className="text-rose-700">Remark: {req.rejection_reason}</p>
                          )}
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-semibold ${
                            req.membership_status === 'PENDING'
                              ? 'border-amber-200 bg-amber-50 text-amber-700'
                              : 'border-rose-200 bg-rose-50 text-rose-700'
                          }`}
                        >
                          {req.membership_status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Notifications + Phase 3 placeholders */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <NotificationsPanel compact />

            <div className="grid grid-cols-1 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Upcoming Events</h3>
                <EmptyState
                  icon={Calendar}
                  title="No upcoming events"
                  badge="Phase 3"
                  description="Club events and registrations launch in Phase 3."
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="mb-2 text-sm font-semibold text-slate-900">My Registrations</h3>
                  <EmptyState
                    icon={Ticket}
                    title="No registrations"
                    badge="Phase 3"
                    description="Event passes appear here."
                  />
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="mb-2 text-sm font-semibold text-slate-900">My Attendance</h3>
                  <EmptyState
                    icon={CheckSquare}
                    title="No attendance logs"
                    badge="Upcoming"
                    description="QR attendance launches later."
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
