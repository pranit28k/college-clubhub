import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  ClipboardCheck,
  Loader2,
  UserCircle,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { NotificationsPanel } from '../../components/NotificationsPanel';
import { RoleBadge, StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club, ClubMembership, User } from '../../types/auth';

export function TeacherDashboardPage() {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<User | null>(null);
  const [assignedClubs, setAssignedClubs] = useState<Club[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ClubMembership[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ClubMembership[]>([]);
  const [loading, setLoading] = useState(true);

  const [rejectTarget, setRejectTarget] = useState<ClubMembership | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.teacher.getOverview();
      setProfile(data.profile);
      setAssignedClubs(data.assignedClubs);
      setPendingApprovals(data.pendingApprovals);
      setApprovalHistory(data.approvalHistory);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Failed to load teacher dashboard.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleApprove = async (reqItem: ClubMembership) => {
    setReviewingId(reqItem.id);
    try {
      await api.teacher.reviewMembership(reqItem.id, 'APPROVED');
      showToast(`Approved ${reqItem.student_name} for ${reqItem.club_name}.`, 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Approval failed.', 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return;
    setReviewingId(rejectTarget.id);
    try {
      await api.teacher.reviewMembership(
        rejectTarget.id,
        'REJECTED',
        rejectionReason.trim() || undefined
      );
      showToast(`Rejected membership request for ${rejectTarget.student_name}.`, 'info');
      setRejectTarget(null);
      setRejectionReason('');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Rejection failed.', 'error');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <AppShell
      title="Faculty Dashboard"
      subtitle="Mentored clubs, pending membership approvals, and decision history"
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
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Faculty Mentor Portal
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">
                  Welcome back, {profile.full_name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {profile.department} · Employee ID:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {profile.student_or_employee_id}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <RoleBadge role={profile.primary_role} />
                <StatusBadge status={profile.account_status} />
              </div>
            </div>
          </div>

          {/* Pending Membership Approvals */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Pending Membership Requests
                </h3>
                <p className="text-xs text-slate-500">
                  Requests submitted by club presidents for clubs you mentor
                </p>
              </div>
              {pendingApprovals.length > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {pendingApprovals.length} pending
                </span>
              )}
            </div>

            {pendingApprovals.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={ClipboardCheck}
                  title="No pending membership approvals"
                  description="When a club president submits a student membership request for your mentored club, it will appear here for review."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">ID & Dept</th>
                      <th className="px-4 py-3">Requesting Club</th>
                      <th className="px-4 py-3">Submitted By</th>
                      <th className="px-5 py-3 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingApprovals.map((reqItem) => (
                      <tr key={reqItem.id}>
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{reqItem.student_name}</p>
                          <p className="text-xs text-slate-500">{reqItem.student_email}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-mono text-xs text-slate-700">{reqItem.student_code}</p>
                          <p className="text-xs text-slate-500">{reqItem.student_department}</p>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {reqItem.club_name}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {reqItem.requested_by_name}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={reviewingId === reqItem.id}
                              onClick={() => void handleApprove(reqItem)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === reqItem.id}
                              onClick={() => {
                                setRejectTarget(reqItem);
                                setRejectionReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* My Assigned Clubs */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
              <h3 className="mb-4 text-base font-semibold text-slate-900">My Assigned Clubs</h3>
              {assignedClubs.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No clubs assigned yet"
                  description="Clubs assigned to you by Administration will appear here."
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {assignedClubs.map((club) => (
                    <div
                      key={club.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <ClubLogo name={club.name} logoUrl={club.logo_url} size="sm" />
                            <div>
                              <h4 className="text-sm font-semibold text-slate-900">{club.name}</h4>
                              <p className="text-xs text-slate-500">{club.category}</p>
                            </div>
                          </div>
                          <StatusBadge status={club.status} />
                        </div>
                        <div className="mt-3 space-y-1 text-xs text-slate-600">
                          <p>
                            President:{' '}
                            <strong className="text-slate-800">
                              {club.president_name || 'Vacant'}
                            </strong>
                          </p>
                          <p>
                            Members:{' '}
                            <strong className="text-slate-800">{club.member_count ?? 0}</strong>
                            {(club.pending_count ?? 0) > 0 && (
                              <span className="ml-1.5 text-amber-700">
                                ({club.pending_count} pending)
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      <Link
                        to={`/teacher/clubs/${club.id}`}
                        className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        <span>Open Mentored Club</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Profile Info */}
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
                  <dt className="text-slate-500">Employee ID</dt>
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
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Approval & Rejection History */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="mb-4 text-base font-semibold text-slate-900">
                Membership Approval History
              </h3>
              {approvalHistory.length === 0 ? (
                <EmptyState
                  icon={ClipboardCheck}
                  title="No review history yet"
                  description="Approved and rejected membership decisions will be logged here."
                />
              ) : (
                <div className="space-y-2.5">
                  {approvalHistory.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {item.student_name} · {item.club_name}
                        </p>
                        <p className="text-slate-500">
                          {item.student_code} ·{' '}
                          {item.approved_at ? new Date(item.approved_at).toLocaleString() : ''}
                        </p>
                        {item.rejection_reason && (
                          <p className="mt-1 text-rose-700">Remark: {item.rejection_reason}</p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          item.membership_status === 'APPROVED'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {item.membership_status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <NotificationsPanel compact />
          </div>

          {/* Phase 3 Events placeholder */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="mb-3 text-base font-semibold text-slate-900">Assigned Events</h3>
            <EmptyState
              icon={Calendar}
              title="No assigned events"
              badge="Phase 3"
              description="Event supervision and venue approvals will be introduced in Phase 3."
            />
          </div>
        </div>
      )}

      {/* Rejection Remark Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Reject Membership Request
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Declining {rejectTarget.student_name} for {rejectTarget.club_name}. You may add an
              optional remark for the student and club president.
            </p>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Optional rejection remark..."
              className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-rose-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewingId === rejectTarget.id}
                onClick={() => void handleRejectConfirm()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {reviewingId === rejectTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm Rejection</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
