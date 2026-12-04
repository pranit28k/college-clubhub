import React, { useCallback, useEffect, useState } from 'react';
import {
  Edit2,
  Loader2,
  Power,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { EmptyState } from '../../components/EmptyState';
import { RoleBadge, StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { AccountStatus, PrimaryRole, User } from '../../types/auth';

interface UserFormState {
  full_name: string;
  email: string;
  student_or_employee_id: string;
  password: string;
  primary_role: PrimaryRole;
  department: string;
  account_status: AccountStatus;
}

const emptyForm = (defaultRole: PrimaryRole = 'STUDENT'): UserFormState => ({
  full_name: '',
  email: '',
  student_or_employee_id: '',
  password: '',
  primary_role: defaultRole,
  department: '',
  account_status: 'ACTIVE',
});

export function UserManagementPage({
  fixedRole,
}: {
  fixedRole?: 'TEACHER' | 'STUDENT';
}) {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>(fixedRole ?? 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyForm(fixedRole ?? 'STUDENT'));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setRoleFilter(fixedRole ?? 'ALL');
  }, [fixedRole]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { users: list } = await api.admin.listUsers({
        role: fixedRole ?? roleFilter,
        status: statusFilter,
        search: search.trim() || undefined,
      });
      setUsers(list);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }, [fixedRole, roleFilter, statusFilter, search, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const openCreateModal = (role: PrimaryRole = fixedRole ?? 'STUDENT') => {
    setEditingUser(null);
    setForm(emptyForm(role));
    setModalOpen(true);
  };

  const openEditModal = (target: User) => {
    setEditingUser(target);
    setForm({
      full_name: target.full_name,
      email: target.email,
      student_or_employee_id: target.student_or_employee_id,
      password: '',
      primary_role: target.primary_role,
      department: target.department,
      account_status: target.account_status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingUser) {
        const payload: Parameters<typeof api.admin.updateUser>[1] = {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          student_or_employee_id: form.student_or_employee_id.trim(),
          primary_role: form.primary_role,
          department: form.department.trim(),
          account_status: form.account_status,
        };
        if (form.password.trim()) {
          payload.password = form.password;
        }
        await api.admin.updateUser(editingUser.id, payload);
        showToast('User account updated.', 'success');
      } else {
        await api.admin.createUser({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          student_or_employee_id: form.student_or_employee_id.trim(),
          password: form.password,
          primary_role: form.primary_role,
          department: form.department.trim(),
          account_status: form.account_status,
        });
        showToast(`${form.primary_role} account created.`, 'success');
      }
      setModalOpen(false);
      await fetchUsers();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to save user.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (target: User) => {
    const nextStatus: AccountStatus =
      target.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.admin.updateUserStatus(target.id, nextStatus);
      showToast(
        `${target.full_name} marked as ${nextStatus.toLowerCase()}.`,
        nextStatus === 'ACTIVE' ? 'success' : 'info'
      );
      await fetchUsers();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update status.', 'error');
    }
  };

  const pageTitle =
    fixedRole === 'TEACHER'
      ? 'Teacher Management'
      : fixedRole === 'STUDENT'
        ? 'Student Management'
        : 'User Management';

  const pageSubtitle =
    fixedRole === 'TEACHER'
      ? 'Create and manage faculty accounts'
      : fixedRole === 'STUDENT'
        ? 'Create and manage student accounts'
        : 'Create, edit, activate, and assign roles across all institutional accounts';

  return (
    <AppShell title={pageTitle} subtitle={pageSubtitle}>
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
                placeholder="Search name, email, ID, dept..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {!fixedRole && (
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                aria-label="Filter by role"
              >
                <option value="ALL">All Roles</option>
                <option value="STUDENT">Students</option>
                <option value="TEACHER">Teachers</option>
                <option value="ADMIN">Admins</option>
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              aria-label="Filter by status"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(!fixedRole || fixedRole === 'STUDENT') && (
              <button
                type="button"
                onClick={() => openCreateModal('STUDENT')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Student</span>
              </button>
            )}
            {(!fixedRole || fixedRole === 'TEACHER') && (
              <button
                type="button"
                onClick={() => openCreateModal('TEACHER')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                  fixedRole === 'TEACHER'
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Teacher</span>
              </button>
            )}
          </div>
        </div>

        {/* Users table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : users.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No matching users"
                description="Try adjusting your search or filter criteria, or create a new user account."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">User</th>
                    <th className="px-4 py-3">ID Number</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((item) => {
                    const isSelf = item.id === currentUser?.id;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">
                            {item.full_name}
                            {isSelf && (
                              <span className="ml-2 text-xs font-normal text-indigo-600">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">{item.email}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                          {item.student_or_employee_id}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{item.department}</td>
                        <td className="px-4 py-3.5">
                          <RoleBadge role={item.primary_role} />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={item.account_status} />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => void handleToggleStatus(item)}
                              title={
                                isSelf
                                  ? 'You cannot deactivate your own account'
                                  : item.account_status === 'ACTIVE'
                                    ? 'Deactivate account'
                                    : 'Activate account'
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                item.account_status === 'ACTIVE'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              <span>
                                {item.account_status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingUser ? 'Edit User Account' : `Create ${form.primary_role} Account`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="e.g., Priya Deshmukh"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Institutional Email
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="user@college.edu"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Student / Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    value={form.student_or_employee_id}
                    onChange={(e) =>
                      setForm({ ...form, student_or_employee_id: e.target.value })
                    }
                    placeholder="STU-2026-010 or FAC-205"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Computer Science"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Primary Role
                  </label>
                  <select
                    value={form.primary_role}
                    onChange={(e) =>
                      setForm({ ...form, primary_role: e.target.value as PrimaryRole })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="STUDENT">STUDENT</option>
                    <option value="TEACHER">TEACHER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {editingUser ? 'New Password (optional)' : 'Initial Password'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingUser ? 'Leave blank to keep unchanged' : 'Min 8 characters'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Account Status
                  </label>
                  <select
                    value={form.account_status}
                    onChange={(e) =>
                      setForm({ ...form, account_status: e.target.value as AccountStatus })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
                  <span>{editingUser ? 'Save Changes' : 'Create Account'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
