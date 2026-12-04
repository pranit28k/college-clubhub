import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Clock,
  GraduationCap,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { ClubPresidentWorkspace, StudentSearchResult } from '../../types/auth';

type TabKey = 'members' | 'add' | 'requests' | 'history';

export function PresidentWorkspacePage() {
  const { clubId } = useParams<{ clubId: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [workspace, setWorkspace] = useState<ClubPresidentWorkspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('members');

  const [studentQuery, setStudentQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StudentSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [submittingStudentId, setSubmittingStudentId] = useState<string | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.student.getPresidentWorkspace(clubId);
      setWorkspace(data);
    } catch (err) {
      setWorkspace(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'You are not authorized to access this club workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const runStudentSearch = useCallback(
    async (query: string) => {
      if (!clubId || !workspace) return;
      setSearching(true);
      try {
        const res = await api.student.searchClubStudents(clubId, query);
        setSearchResults(res.students);
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'Student search failed.', 'error');
      } finally {
        setSearching(false);
      }
    },
    [clubId, workspace, showToast]
  );

  useEffect(() => {
    if (activeTab !== 'add' || !workspace) return;
    const timer = setTimeout(() => {
      void runStudentSearch(studentQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [activeTab, studentQuery, workspace, runStudentSearch]);

  const handleRequestAddStudent = async (student: StudentSearchResult) => {
    if (!clubId) return;
    setSubmittingStudentId(student.id);
    try {
      await api.student.submitMembershipRequest(clubId, student.id);
      showToast(
        `Membership request submitted for ${student.full_name}. Sent to faculty mentor for approval.`,
        'success'
      );
      await loadWorkspace();
      await runStudentSearch(studentQuery);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to submit request.', 'error');
    } finally {
      setSubmittingStudentId(null);
    }
  };

  const handlePositionChange = async (membershipId: string, nextPosition: string) => {
    if (!clubId) return;
    setUpdatingMemberId(membershipId);
    try {
      await api.student.assignMemberPosition(clubId, membershipId, nextPosition);
      showToast(`Assigned position "${nextPosition}".`, 'success');
      await loadWorkspace();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update position.', 'error');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleRemoveMember = async (membershipId: string, studentName: string) => {
    if (!clubId) return;
    const confirmed = window.confirm(`Remove ${studentName} from this club?`);
    if (!confirmed) return;

    setUpdatingMemberId(membershipId);
    try {
      await api.student.removeMember(clubId, membershipId);
      showToast(`${studentName} removed from club.`, 'info');
      await loadWorkspace();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to remove member.', 'error');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  return (
    <AppShell
      title={workspace ? `${workspace.club.name} — President Panel` : 'Club President Workspace'}
      subtitle="Club-scoped member management, teacher approval requests, and position assignment"
    >
      <div className="mb-4">
        <Link
          to="/student"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Student Dashboard</span>
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : error || !workspace ? (
        <div className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">Club Access Denied</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            {error || 'You do not have permission to manage this club.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Club Overview Header */}
          <div className="rounded-xl border border-amber-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <ClubLogo
                  name={workspace.club.name}
                  logoUrl={workspace.club.logo_url}
                  size="lg"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-900">{workspace.club.name}</h2>
                    <StatusBadge status={workspace.club.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {workspace.club.category} · Faculty Mentor:{' '}
                    <span className="font-semibold text-slate-700">
                      {workspace.club.mentor_name || 'Unassigned (Admin approval required)'}
                    </span>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Scoped to {workspace.club.clubId}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs text-slate-500">Official Club Members</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                  {workspace.stats.approvedMembers}
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3">
                <p className="text-xs text-amber-800">Pending Teacher Approval</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-amber-900">
                  {workspace.stats.pendingRequests}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs text-slate-500">Rejected Requests</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                  {workspace.stats.rejectedRequests}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
            {[
              { id: 'members', label: 'Members & Positions', icon: Users },
              { id: 'add', label: 'Add Student', icon: UserPlus },
              { id: 'requests', label: 'Membership Requests', icon: Clock },
              { id: 'history', label: 'Position History', icon: Award },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as TabKey)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: Members & Position Assignment */}
          {activeTab === 'members' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="text-base font-semibold text-slate-900">
                  Approved Members & Position Assignment
                </h3>
                <p className="text-xs text-slate-500">
                  Assign club positions to approved members. The President position is reserved for
                  administration.
                </p>
              </div>

              {workspace.members.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Users}
                    title="No approved members yet"
                    description="Add students under the Add Student tab and wait for faculty mentor approval."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-4 py-3">Student ID</th>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-4 py-3">Assigned Position</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workspace.members.map((m) => {
                        const isSelf = m.student_id === user?.id;
                        return (
                          <tr key={m.id}>
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-slate-900">
                                {m.student_name}
                                {isSelf && (
                                  <span className="ml-2 text-xs font-normal text-amber-700">
                                    (You · President)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500">{m.student_email}</p>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                              {m.student_code}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">{m.student_department}</td>
                            <td className="px-4 py-3.5">
                              {isSelf ? (
                                <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                                  President (Admin Reserved)
                                </span>
                              ) : (
                                <select
                                  disabled={updatingMemberId === m.id}
                                  value={m.position_name}
                                  onChange={(e) => void handlePositionChange(m.id, e.target.value)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                                >
                                  {workspace.availablePositions.map((pos) => (
                                    <option key={pos.id} value={pos.position_name}>
                                      {pos.position_name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              {isSelf ? (
                                <span className="text-xs text-slate-400">Protected</span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={updatingMemberId === m.id}
                                  onClick={() =>
                                    void handleRemoveMember(m.id, m.student_name || 'Member')
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  <span>Remove</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Search & Submit Student Membership Request */}
          {activeTab === 'add' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Add Student to {workspace.club.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Search active students by name, email, or student ID. Submitted requests go to{' '}
                    <span className="font-medium text-slate-700">
                      {workspace.club.mentor_name || 'Administration'}
                    </span>{' '}
                    for approval.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                  <GraduationCap className="h-4 w-4" />
                  <span>Mentor: {workspace.club.mentor_name || 'Unassigned'}</span>
                </div>
              </div>

              <div className="relative mt-4 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Search by name, email, or STU-ID..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="mt-5">
                {searching ? (
                  <div className="flex items-center justify-center py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                  </div>
                ) : searchResults.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No matching active students"
                    description="Verify the student's name, email, or ID number."
                  />
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {searchResults.map((s) => {
                      const alreadyIn =
                        s.existing_membership_status === 'APPROVED' ||
                        s.existing_membership_status === 'PENDING';
                      return (
                        <div
                          key={s.id}
                          className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-900">{s.full_name}</p>
                            <p className="text-xs text-slate-500">
                              <span className="font-mono">{s.student_or_employee_id}</span> ·{' '}
                              {s.email} · {s.department}
                            </p>
                          </div>
                          <div>
                            {alreadyIn ? (
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                  s.existing_membership_status === 'APPROVED'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-amber-200 bg-amber-50 text-amber-700'
                                }`}
                              >
                                {s.existing_membership_status === 'APPROVED'
                                  ? 'Already a Member'
                                  : 'Pending Approval'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={submittingStudentId === s.id}
                                onClick={() => void handleRequestAddStudent(s)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                              >
                                {submittingStudentId === s.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <UserPlus className="h-3.5 w-3.5" />
                                )}
                                <span>Submit for Approval</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Membership Requests (Pending / Approved / Rejected) */}
          {activeTab === 'requests' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="text-base font-semibold text-slate-900">
                  Membership Requests & Decisions
                </h3>
              </div>
              {workspace.requests.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Clock}
                    title="No membership requests yet"
                    description="Submitted student requests will appear here with their approval status."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Student</th>
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Reviewed By</th>
                        <th className="px-5 py-3">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workspace.requests.map((r) => (
                        <tr key={r.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium text-slate-900">{r.student_name}</p>
                            <p className="text-xs text-slate-500">{r.student_email}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700">
                            {r.student_code}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                r.membership_status === 'APPROVED'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : r.membership_status === 'PENDING'
                                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {r.membership_status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {r.approved_by_name || 'Awaiting review'}
                          </td>
                          <td className="px-5 py-3 text-xs text-rose-700">
                            {r.rejection_reason || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Leadership & Position History */}
          {activeTab === 'history' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="text-base font-semibold text-slate-900">
                  Club Leadership & Position Assignment History
                </h3>
              </div>
              {workspace.leadershipHistory.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Award}
                    title="No position history"
                    description="Officer position assignments will be recorded here."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Student</th>
                        <th className="px-4 py-3">Position</th>
                        <th className="px-4 py-3">Assigned At</th>
                        <th className="px-4 py-3">Ended At</th>
                        <th className="px-5 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workspace.leadershipHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium text-slate-900">{h.student_name}</p>
                            <p className="font-mono text-xs text-slate-500">{h.student_code}</p>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">{h.position}</td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {new Date(h.assigned_at).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {h.ended_at ? new Date(h.ended_at).toLocaleString() : '—'}
                          </td>
                          <td className="px-5 py-3">
                            <StatusBadge status={h.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
