import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Loader2,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { EmptyState } from '../../components/EmptyState';
import { NotificationsPanel } from '../../components/NotificationsPanel';
import { StatCard } from '../../components/StatCard';
import { RoleBadge, StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { AdminOverviewStats, User } from '../../types/auth';

export function AdminOverviewPage() {
  const { showToast } = useToast();
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [recentUsers, setRecentUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.admin
      .getOverview()
      .then((data) => {
        if (!active) return;
        setStats(data.stats);
        setRecentUsers(data.recentUsers);
      })
      .catch((err) => {
        if (!active) return;
        showToast(err instanceof ApiError ? err.message : 'Failed to load admin overview.', 'error');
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
      title="Administration Overview"
      subtitle="Centralized user governance, club management, and leadership oversight"
    >
      {loading || !stats ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Primary KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Clubs"
              value={stats.totalClubs}
              hint={`${stats.activeClubs} active clubs`}
              icon={Building2}
              accent="indigo"
            />
            <StatCard
              label="Active Clubs"
              value={stats.activeClubs}
              hint="Currently accepting members"
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              label="Total Club Members"
              value={stats.totalClubMembers}
              hint="Approved memberships"
              icon={Users}
              accent="sky"
            />
            <StatCard
              label="Assigned Presidents"
              value={stats.totalAssignedPresidents}
              hint={`${stats.totalAssignedMentors} teacher mentors assigned`}
              icon={Award}
              accent="amber"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Students"
              value={stats.totalStudents}
              hint={`${stats.activeStudents} active accounts`}
              icon={Users}
              accent="sky"
            />
            <StatCard
              label="Total Teachers"
              value={stats.totalTeachers}
              hint={`${stats.activeTeachers} active faculty`}
              icon={GraduationCap}
              accent="emerald"
            />
            <StatCard
              label="Assigned Mentors"
              value={stats.totalAssignedMentors}
              hint="Clubs with faculty mentor"
              icon={UserCheck}
              accent="indigo"
            />
            <StatCard
              label="Total Events"
              value={stats.totalEvents}
              hint="Event scheduling starts in Phase 3"
              icon={Calendar}
              accent="slate"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Quick Actions & Overview */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-semibold text-slate-900">Club & User Controls</h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Phase 2 Club Governance & Membership Approval is active.
              </p>

              <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Total Provisioned Accounts</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">{stats.totalUsers}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Administrator Accounts</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">{stats.totalAdmins}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Active Leadership Roles</dt>
                  <dd className="font-semibold tabular-nums text-amber-700">
                    {stats.activeLeadershipAssignments}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 grid grid-cols-1 gap-2.5">
                <Link
                  to="/admin/clubs"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Building2 className="h-4 w-4" />
                  <span>Manage Clubs & Assignments</span>
                </Link>
                <Link
                  to="/admin/users"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Manage Users & Accounts</span>
                </Link>
                <Link
                  to="/admin/positions"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Award className="h-4 w-4 text-amber-600" />
                  <span>Customize Club Positions</span>
                </Link>
              </div>
            </div>

            {/* Recent Users */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Recently Added Accounts</h2>
                  <p className="text-xs text-slate-500">Latest institutional accounts created</p>
                </div>
                <Link
                  to="/admin/users"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View all
                </Link>
              </div>

              {recentUsers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No users found"
                  description="Create student and teacher accounts from User Management."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="pb-2.5 pr-4">User</th>
                        <th className="pb-2.5 pr-4">ID</th>
                        <th className="pb-2.5 pr-4">Role</th>
                        <th className="pb-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentUsers.map((item) => (
                        <tr key={item.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900">{item.full_name}</p>
                            <p className="text-xs text-slate-500">{item.email}</p>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                            {item.student_or_employee_id}
                          </td>
                          <td className="py-3 pr-4">
                            <RoleBadge role={item.primary_role} />
                          </td>
                          <td className="py-3">
                            <StatusBadge status={item.account_status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <NotificationsPanel title="Governance Notifications" compact />
        </div>
      )}
    </AppShell>
  );
}
