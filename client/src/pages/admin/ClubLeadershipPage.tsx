import React, { useCallback, useEffect, useState } from 'react';
import { Award, Ban, Loader2, PlusCircle } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club, LeadershipAssignment, User } from '../../types/auth';

export function ClubLeadershipPage() {
  const { showToast } = useToast();

  const [assignments, setAssignments] = useState<LeadershipAssignment[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);

  const [studentId, setStudentId] = useState('');
  const [clubId, setClubId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [leadershipRes, studentsRes, clubsRes] = await Promise.all([
        api.admin.listLeadership(),
        api.admin.listUsers({ role: 'STUDENT', status: 'ACTIVE' }),
        api.admin.listClubs(),
      ]);
      setAssignments(leadershipRes.assignments);
      setStudents(studentsRes.users);
      setClubs(clubsRes.clubs);
      if (!studentId && studentsRes.users.length > 0) {
        setStudentId(studentsRes.users[0].id);
      }
      if (!clubId && clubsRes.clubs.length > 0) {
        setClubId(clubsRes.clubs[0].id);
      }
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Failed to load club leadership assignments.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast, studentId, clubId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAssignPresident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !clubId) {
      showToast('Please select both a club and an active student.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await api.admin.assignPresident(clubId, studentId);
      showToast('Club President assigned successfully.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to assign president.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (assignment: LeadershipAssignment) => {
    try {
      await api.admin.revokeLeadership(assignment.id);
      showToast(`Revoked ${assignment.position} role for ${assignment.club_name}.`, 'info');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to revoke assignment.', 'error');
    }
  };

  return (
    <AppShell
      title="Club Leadership Registry"
      subtitle="Assign or change Club Presidents and inspect campus-wide leadership history"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAssignPresident}
          className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Assign / Change President</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            The selected student retains STUDENT as primary role and receives Club President
            permissions for the selected club. Any previous president for that club is revoked.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Club</label>
              <select
                required
                value={clubId}
                onChange={(e) => setClubId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {clubs.length === 0 ? (
                  <option value="">No clubs created yet</option>
                ) : (
                  clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Active Student
              </label>
              <select
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {students.length === 0 ? (
                  <option value="">No active students available</option>
                ) : (
                  students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.student_or_employee_id})
                    </option>
                  ))
                )}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || students.length === 0 || clubs.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Assign Club President</span>
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Leadership Registry</h2>
            <p className="text-xs text-slate-500">
              Active and historical leadership assignments across all clubs
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : assignments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Award}
                title="No leadership assignments yet"
                description="Assign a student as president of a club using the form on the left."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Club</th>
                    <th className="px-4 py-3">Position</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{item.student_name}</p>
                        <p className="text-xs text-slate-500">
                          {item.student_code} · {item.student_department}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{item.club_name}</p>
                        <p className="font-mono text-xs text-slate-500">{item.club_id}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          {item.position}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {item.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            onClick={() => void handleRevoke(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Revoke</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Ended {item.ended_at ? new Date(item.ended_at).toLocaleDateString() : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
