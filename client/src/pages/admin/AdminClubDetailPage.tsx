import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Check,
  GraduationCap,
  Loader2,
  Save,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club, ClubMembership, ClubStatus, LeadershipAssignment, User } from '../../types/auth';

const CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Literary', 'Social Impact', 'Entrepreneurship', 'Other'];

export function AdminClubDetailPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const { showToast } = useToast();

  const [club, setClub] = useState<Club | null>(null);
  const [members, setMembers] = useState<ClubMembership[]>([]);
  const [history, setHistory] = useState<LeadershipAssignment[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [editForm, setEditForm] = useState({
    name: '',
    category: 'Technical',
    department: '',
    description: '',
    contact_details: '',
    logo_url: '',
    status: 'ACTIVE' as ClubStatus,
  });
  const [savingClub, setSavingClub] = useState(false);

  const [selectedMentorId, setSelectedMentorId] = useState('');
  const [savingMentor, setSavingMentor] = useState(false);

  const [selectedPresidentId, setSelectedPresidentId] = useState('');
  const [savingPresident, setSavingPresident] = useState(false);

  const loadAll = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    try {
      const [detailRes, teachersRes, studentsRes] = await Promise.all([
        api.admin.getClubDetail(clubId),
        api.admin.listUsers({ role: 'TEACHER', status: 'ACTIVE' }),
        api.admin.listUsers({ role: 'STUDENT', status: 'ACTIVE' }),
      ]);
      setClub(detailRes.club);
      setMembers(detailRes.members);
      setHistory(detailRes.leadershipHistory);
      setTeachers(teachersRes.users);
      setStudents(studentsRes.users);

      setEditForm({
        name: detailRes.club.name,
        category: detailRes.club.category,
        department: detailRes.club.department ?? '',
        description: detailRes.club.description,
        contact_details: detailRes.club.contact_details ?? '',
        logo_url: detailRes.club.logo_url ?? '',
        status: detailRes.club.status,
      });
      setSelectedMentorId(detailRes.club.teacher_mentor_id ?? '');
      setSelectedPresidentId(detailRes.club.president_id ?? '');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to load club details.', 'error');
    } finally {
      setLoading(false);
    }
  }, [clubId, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 450 * 1024) {
      showToast('Logo image must be under 450KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditForm((prev) => ({ ...prev, logo_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubId) return;
    setSavingClub(true);
    try {
      await api.admin.updateClub(clubId, {
        name: editForm.name.trim(),
        category: editForm.category,
        department: editForm.department.trim() || null,
        description: editForm.description.trim(),
        contact_details: editForm.contact_details.trim() || null,
        logo_url: editForm.logo_url.trim() || null,
        status: editForm.status,
      });
      showToast('Club details updated.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update club.', 'error');
    } finally {
      setSavingClub(false);
    }
  };

  const handleSaveMentor = async () => {
    if (!clubId) return;
    setSavingMentor(true);
    try {
      await api.admin.assignMentor(clubId, selectedMentorId || null);
      showToast('Teacher mentor updated.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update mentor.', 'error');
    } finally {
      setSavingMentor(false);
    }
  };

  const handleSavePresident = async (studentIdToAssign: string | null) => {
    if (!clubId) return;
    setSavingPresident(true);
    try {
      await api.admin.assignPresident(clubId, studentIdToAssign);
      showToast(
        studentIdToAssign ? 'Club President assigned.' : 'Club President removed.',
        'success'
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update president.', 'error');
    } finally {
      setSavingPresident(false);
    }
  };

  const handleAdminReview = async (membershipId: string, decision: 'APPROVED' | 'REJECTED') => {
    if (!clubId) return;
    let reason: string | undefined;
    if (decision === 'REJECTED') {
      reason = window.prompt('Optional rejection remark:') ?? undefined;
    }
    try {
      await api.admin.reviewMembership(clubId, membershipId, decision, reason);
      showToast(`Membership request ${decision.toLowerCase()}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to review request.', 'error');
    }
  };

  const approvedMembers = members.filter((m) => m.membership_status === 'APPROVED');

  return (
    <AppShell
      title={club ? club.name : 'Club Details'}
      subtitle={club ? `Club ID: ${club.id} · Administration & Governance` : 'Loading club...'}
    >
      <div className="mb-4">
        <Link
          to="/admin/clubs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Club Management</span>
        </Link>
      </div>

      {loading || !club ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header summary */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <ClubLogo name={club.name} logoUrl={club.logo_url} size="lg" />
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xl font-semibold text-slate-900">{club.name}</h2>
                  <StatusBadge status={club.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {club.category} · {club.department || 'All Departments'} · Created{' '}
                  {new Date(club.created_at).toLocaleDateString()}
                </p>
              </div>
            </div>
            <div className="flex gap-4 text-sm">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-center">
                <p className="text-xs text-slate-500">Approved Members</p>
                <p className="text-lg font-semibold tabular-nums text-slate-900">
                  {approvedMembers.length}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Edit Club Info */}
            <form
              onSubmit={handleSaveClub}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2"
            >
              <h3 className="text-base font-semibold text-slate-900">Club Information & Logo</h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Club Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category
                  </label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Department
                  </label>
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Club Status
                  </label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({ ...editForm, status: e.target.value as ClubStatus })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contact Details
                  </label>
                  <input
                    type="text"
                    value={editForm.contact_details}
                    onChange={(e) => setEditForm({ ...editForm, contact_details: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Logo URL or Upload
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={editForm.logo_url}
                      onChange={(e) => setEditForm({ ...editForm, logo_url: e.target.value })}
                      placeholder="https://... or upload image"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={savingClub}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingClub ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>Save Club Details</span>
                </button>
              </div>
            </form>

            {/* Mentor & President Assignments */}
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-emerald-600" />
                  <h3 className="text-base font-semibold text-slate-900">Teacher Mentor</h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Approves club membership requests submitted by the president.
                </p>
                <div className="mt-4 space-y-3">
                  <select
                    value={selectedMentorId}
                    onChange={(e) => setSelectedMentorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- No Mentor Assigned --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.department})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingMentor}
                    onClick={() => void handleSaveMentor()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingMentor && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Update Teacher Mentor</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-white p-6 shadow-xs">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-amber-600" />
                  <h3 className="text-base font-semibold text-slate-900">Club President</h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Only one active president per club. Changing revokes the previous president&apos;s
                  club permissions immediately.
                </p>
                <div className="mt-4 space-y-3">
                  <select
                    value={selectedPresidentId}
                    onChange={(e) => setSelectedPresidentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Vacant --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.student_or_employee_id})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingPresident || !selectedPresidentId}
                      onClick={() => void handleSavePresident(selectedPresidentId)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      {savingPresident && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Assign / Change</span>
                    </button>
                    {club.president_id && (
                      <button
                        type="button"
                        disabled={savingPresident}
                        onClick={() => void handleSavePresident(null)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Complete Membership Roster & Requests */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Complete Club Memberships & Requests
              </h3>
              <p className="text-xs text-slate-500">
                Approved members, pending approval requests, and historical records
              </p>
            </div>
            {members.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Users}
                  title="No membership records"
                  description="Membership requests submitted by the club president will appear here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Position</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Reviewer / Notes</th>
                      <th className="px-5 py-3 text-right">Admin Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">{m.student_name}</p>
                          <p className="text-xs text-slate-500">{m.student_email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {m.student_code}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{m.position_name}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                              m.membership_status === 'APPROVED'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : m.membership_status === 'PENDING'
                                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                            }`}
                          >
                            {m.membership_status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {m.approved_by_name && <p>By: {m.approved_by_name}</p>}
                          {m.rejection_reason && (
                            <p className="text-rose-700">Reason: {m.rejection_reason}</p>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {m.membership_status === 'PENDING' ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleAdminReview(m.id, 'APPROVED')}
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleAdminReview(m.id, 'REJECTED')}
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Leadership & Position History */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Leadership & Position History
              </h3>
            </div>
            {history.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Award}
                  title="No leadership history"
                  description="President and officer position assignments will be tracked here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">Position</th>
                      <th className="px-4 py-3">Assigned By</th>
                      <th className="px-4 py-3">Assigned At</th>
                      <th className="px-4 py-3">Ended At</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">{h.student_name}</p>
                          <p className="font-mono text-xs text-slate-500">{h.student_code}</p>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{h.position}</td>
                        <td className="px-4 py-3 text-slate-600">{h.assigned_by_name}</td>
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
        </div>
      )}
    </AppShell>
  );
}
