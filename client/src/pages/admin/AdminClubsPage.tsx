import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Loader2,
  Plus,
  Power,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club, ClubStatus, User } from '../../types/auth';

const CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Literary', 'Social Impact', 'Entrepreneurship', 'Other'];

export function AdminClubsPage() {
  const { showToast } = useToast();

  const [clubs, setClubs] = useState<Club[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    id: '',
    category: 'Technical',
    department: '',
    description: '',
    contact_details: '',
    logo_url: '',
    teacher_mentor_id: '',
    president_student_id: '',
    status: 'ACTIVE' as ClubStatus,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [clubsRes, teachersRes, studentsRes] = await Promise.all([
        api.admin.listClubs(),
        api.admin.listUsers({ role: 'TEACHER', status: 'ACTIVE' }),
        api.admin.listUsers({ role: 'STUDENT', status: 'ACTIVE' }),
      ]);
      setClubs(clubsRes.clubs);
      setTeachers(teachersRes.users);
      setStudents(studentsRes.users);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to load clubs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredClubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubs.filter((club) => {
      if (categoryFilter !== 'ALL' && club.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && club.status !== statusFilter) return false;
      if (!q) return true;
      return (
        club.name.toLowerCase().includes(q) ||
        club.id.toLowerCase().includes(q) ||
        (club.department ?? '').toLowerCase().includes(q) ||
        (club.mentor_name ?? '').toLowerCase().includes(q) ||
        (club.president_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [clubs, search, categoryFilter, statusFilter]);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 450 * 1024) {
      showToast('Logo file must be under 450KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, logo_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.admin.createClub({
        name: form.name.trim(),
        id: form.id.trim() || undefined,
        category: form.category,
        department: form.department.trim() || null,
        description: form.description.trim(),
        contact_details: form.contact_details.trim() || null,
        logo_url: form.logo_url.trim() || null,
        teacher_mentor_id: form.teacher_mentor_id || null,
        president_student_id: form.president_student_id || null,
        status: form.status,
      });
      showToast('Club created successfully.', 'success');
      setCreateOpen(false);
      setForm({
        name: '',
        id: '',
        category: 'Technical',
        department: '',
        description: '',
        contact_details: '',
        logo_url: '',
        teacher_mentor_id: '',
        president_student_id: '',
        status: 'ACTIVE',
      });
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to create club.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleClubStatus = async (club: Club) => {
    const nextStatus: ClubStatus = club.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.admin.updateClub(club.id, { status: nextStatus });
      showToast(
        `${club.name} is now ${nextStatus.toLowerCase()}.`,
        nextStatus === 'ACTIVE' ? 'success' : 'info'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update club status.', 'error');
    }
  };

  return (
    <AppShell
      title="Club Management"
      subtitle="Create college clubs, assign teacher mentors & presidents, and manage club status"
    >
      <div className="space-y-5">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search club, mentor, president..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create Club</span>
          </button>
        </div>

        {/* Clubs Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : filteredClubs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Building2}
                title="No clubs found"
                description="Create your first college club or adjust the active filters."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Club</th>
                    <th className="px-4 py-3">Category / Dept</th>
                    <th className="px-4 py-3">Teacher Mentor</th>
                    <th className="px-4 py-3">Club President</th>
                    <th className="px-4 py-3">Members</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClubs.map((club) => (
                    <tr key={club.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <ClubLogo name={club.name} logoUrl={club.logo_url} size="sm" />
                          <div>
                            <Link
                              to={`/admin/clubs/${club.id}`}
                              className="font-semibold text-slate-900 hover:text-indigo-600"
                            >
                              {club.name}
                            </Link>
                            <p className="font-mono text-xs text-slate-400">{club.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{club.category}</p>
                        <p className="text-xs text-slate-500">{club.department || 'All Departments'}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {club.mentor_name || (
                          <span className="text-xs italic text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {club.president_name ? (
                          <div>
                            <p className="font-medium text-slate-900">{club.president_name}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {club.president_code}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs italic text-slate-400">Vacant</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-medium tabular-nums text-slate-800">
                        {club.member_count ?? 0}
                        {(club.pending_count ?? 0) > 0 && (
                          <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                            +{club.pending_count} pending
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={club.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleClubStatus(club)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                              club.status === 'ACTIVE'
                                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{club.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</span>
                          </button>
                          <Link
                            to={`/admin/clubs/${club.id}`}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            <span>Manage</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create Club Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Create New College Club</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateClub} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Club Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., Coding & Algorithms Society"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Club ID / Slug (Optional)
                  </label>
                  <input
                    type="text"
                    pattern="[A-Za-z0-9-]*"
                    value={form.id}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    placeholder="Auto-generated if empty"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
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
                    Department (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="e.g., Computer Science"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Description *
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Describe the club's mission, activities, and goals..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contact Details
                  </label>
                  <input
                    type="text"
                    value={form.contact_details}
                    onChange={(e) => setForm({ ...form, contact_details: e.target.value })}
                    placeholder="club@college.edu · Room B-102"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Assign Teacher Mentor
                  </label>
                  <select
                    value={form.teacher_mentor_id}
                    onChange={(e) => setForm({ ...form, teacher_mentor_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Assign Later --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Assign Club President
                  </label>
                  <select
                    value={form.president_student_id}
                    onChange={(e) => setForm({ ...form, president_student_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Assign Later --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.student_or_employee_id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Club Logo (Image URL or Upload File)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={form.logo_url}
                      onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                      placeholder="https://... or upload an image file"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Create Club</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
