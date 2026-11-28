import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { mobilePortalApi } from '../../services/mobilePortalApi';
import { AuthApiError } from '../../types/auth';
import type {
  ClassRecord,
  MobileAccountRecord,
  MobileUserRole,
  StudentRecord,
  TeacherRecord,
} from '../../types/campus';

interface MobileAccessSectionProps {
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
}

const ROLE_LABELS: Record<MobileUserRole, string> = {
  teacher: 'Teacher',
  parent: 'Parent',
  student: 'Student',
};

export function MobileAccessSection({
  classes,
  teachers,
  students,
}: MobileAccessSectionProps) {
  const [accounts, setAccounts] = useState<MobileAccountRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [roleFilter, setRoleFilter] = useState<'all' | MobileUserRole>('all');
  const [role, setRole] = useState<MobileUserRole>('teacher');
  const [email, setEmail] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentStudentIds, setParentStudentIds] = useState<string[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const loadAccounts = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await mobilePortalApi.getMobileAccounts();
      setAccounts(res.accounts);
    } catch (err) {
      setLoadError(
        err instanceof AuthApiError
          ? err.message
          : 'Unable to load authorized mobile accounts from Firestore.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (!selectedTeacherId && teachers.length > 0) {
      setSelectedTeacherId(teachers[0].id);
    }
  }, [teachers, selectedTeacherId]);

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(students[0].id);
    }
  }, [students, selectedStudentId]);

  const toggleParentStudent = (studentId: string) => {
    setParentStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : prev.length < 10
          ? [...prev, studentId]
          : prev,
    );
  };

  const handleAssignAccount = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setFormError('Enter the Google email address for this mobile user.');
      return;
    }

    let displayName = '';
    let entityId = '';
    let classIds: string[] = [];
    let studentIds: string[] = [];

    if (role === 'teacher') {
      const teacher = teachers.find((t) => t.id === selectedTeacherId);
      if (!teacher) {
        setFormError('Select a registered teacher first (add teachers in the Teachers module).');
        return;
      }
      displayName = teacher.fullName;
      entityId = teacher.id;
      classIds = teacher.classIds;
    } else if (role === 'student') {
      const student = students.find((s) => s.id === selectedStudentId);
      if (!student) {
        setFormError('Select an enrolled student first (add students in the Students module).');
        return;
      }
      displayName = student.fullName;
      entityId = student.id;
      classIds = student.classId ? [student.classId] : [];
      studentIds = [student.id];
    } else {
      if (!parentName.trim()) {
        setFormError('Enter the parent or guardian full name.');
        return;
      }
      if (parentStudentIds.length === 0) {
        setFormError('Select at least one enrolled child to link to this parent account.');
        return;
      }
      displayName = parentName.trim();
      entityId = `parent_${Date.now().toString(36)}`;
      studentIds = parentStudentIds;
      classIds = Array.from(
        new Set(
          parentStudentIds
            .map((sid) => studentById.get(sid)?.classId)
            .filter((cid): cid is string => Boolean(cid)),
        ),
      );
    }

    setIsSaving(true);
    try {
      await mobilePortalApi.saveMobileAccount({
        email: trimmedEmail,
        role,
        displayName,
        entityId,
        classIds,
        studentIds,
        active: true,
      });
      await loadAccounts();
      setEmail('');
      setParentName('');
      setParentStudentIds([]);
      setFormSuccess(
        `${ROLE_LABELS[role]} mobile access granted to ${trimmedEmail} and synced to Firestore.`,
      );
    } catch (err) {
      setFormError(
        err instanceof AuthApiError
          ? err.message
          : 'Unable to save mobile access account. Verify fields and try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (account: MobileAccountRecord) => {
    setBusyEmail(account.email);
    try {
      await mobilePortalApi.toggleMobileAccountActive(account.email, !account.active);
      await loadAccounts();
    } finally {
      setBusyEmail(null);
    }
  };

  const handleDelete = async (emailKey: string) => {
    setBusyEmail(emailKey);
    try {
      await mobilePortalApi.deleteMobileAccount(emailKey);
      await loadAccounts();
    } finally {
      setBusyEmail(null);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setFormSuccess(null);
    setFormError(null);
    try {
      await mobilePortalApi.syncAllViewerEmails();
      await loadAccounts();
      setFormSuccess('All mobile permissions and campus record visibility have been synchronized.');
    } catch (err) {
      setFormError(
        err instanceof AuthApiError ? err.message : 'Unable to synchronize permissions right now.',
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const filteredAccounts =
    roleFilter === 'all' ? accounts : accounts.filter((a) => a.role === roleFilter);

  const teacherCount = accounts.filter((a) => a.role === 'teacher' && a.active).length;
  const parentCount = accounts.filter((a) => a.role === 'parent' && a.active).length;
  const studentCount = accounts.filter((a) => a.role === 'student' && a.active).length;

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Loading Mobile Access directory...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="rounded-2xl border border-emerald-950/10 bg-white grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-emerald-950/8">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Active Mobile Accounts</p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {accounts.filter((a) => a.active).length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {accounts.length} total assigned Google accounts
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Teachers Enabled</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-800 tabular-nums">
            {teacherCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Attendance, rosters & exam marks</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Parents Enabled</p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {parentCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Linked children, fees & results</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Students Enabled</p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {studentCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Profile, timetable, marks & fees</p>
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Directory */}
        <section className="xl:col-span-7 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-emerald-950/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                COLLEGE PRO MOBILE Authorized Accounts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only Google emails registered here can sign in to Teacher, Parent, or Student dashboards
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void handleManualSync()}
                className="h-9 rounded-lg border border-emerald-950/12 bg-white hover:bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Sync Access</span>
              </button>
              <a
                href="/mobile"
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 rounded-lg bg-emerald-800 hover:bg-emerald-900 px-3 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Open Mobile App</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Interactive Role Filter Bar */}
          <div className="px-6 py-3 border-b border-emerald-950/6 bg-[#FAFCFB] flex flex-wrap items-center gap-1.5">
            {(['all', 'teacher', 'parent', 'student'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRoleFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  roleFilter === tab
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900'
                }`}
              >
                {tab === 'all' ? 'All Roles' : `${ROLE_LABELS[tab]}s`}
              </button>
            ))}
          </div>

          {filteredAccounts.length === 0 ? (
            <div className="py-14 px-6 text-center max-w-md mx-auto">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-900">No Mobile Accounts Assigned</p>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                Assign a Teacher, Parent, or Student Google email using the form on the right to
                enable secure login in COLLEGE PRO MOBILE.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                    <th className="py-3 pl-6 pr-3">Account & Email</th>
                    <th className="py-3 px-3">Role & Scope</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/6 text-sm">
                  {filteredAccounts.map((acc) => {
                    const scopeText =
                      acc.role === 'teacher'
                        ? acc.classIds
                            .map((id) => classById.get(id)?.name)
                            .filter(Boolean)
                            .join(', ') || `${acc.classIds.length} classes`
                        : acc.role === 'parent'
                          ? acc.studentIds
                              .map((id) => studentById.get(id)?.fullName)
                              .filter(Boolean)
                              .join(', ') || `${acc.studentIds.length} students`
                          : studentById.get(acc.entityId)?.className || 'Enrolled Student';

                    return (
                      <tr key={acc.email} className="hover:bg-emerald-50/35 transition-colors">
                        <td className="py-3.5 pl-6 pr-3">
                          <p className="font-semibold text-slate-900">{acc.displayName}</p>
                          <p className="text-xs font-mono text-slate-500">{acc.email}</p>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="text-xs font-semibold text-emerald-800">
                            {ROLE_LABELS[acc.role]}
                          </p>
                          <p className="text-xs text-slate-500 truncate max-w-[200px]">
                            {scopeText}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              acc.active ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {acc.active ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyEmail === acc.email}
                              onClick={() => void handleToggleActive(acc)}
                              title={acc.active ? 'Suspend mobile access' : 'Activate mobile access'}
                              className="h-8 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 px-2.5 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {acc.active ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                                  <span>Suspend</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                  <span>Enable</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busyEmail === acc.email}
                              onClick={() => void handleDelete(acc.email)}
                              aria-label={`Remove ${acc.email}`}
                              className="h-8 w-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
        </section>

        {/* Right 5 cols: Assign Mobile Access Form */}
        <section className="xl:col-span-5 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-emerald-950/8 bg-[#FAFCFB]">
            <h2 className="font-display text-base font-bold text-slate-900">
              Assign Mobile Login Account
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Link a verified Google email to a Teacher, Parent, or Student profile
            </p>
          </div>

          <form onSubmit={handleAssignAccount} className="p-6 space-y-4">
            {/* Role Selector */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F2F6F3] border border-emerald-950/8">
              {(['teacher', 'parent', 'student'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRole(r);
                    setFormError(null);
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    role === r
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{formSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Google Account Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. user.kabirwala@gmail.com"
                className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
              />
            </div>

            {role === 'teacher' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Select Campus Teacher
                </label>
                {teachers.length === 0 ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    No teachers found. Add teachers in the Teachers module first.
                  </p>
                ) : (
                  <select
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} · {t.subject} ({t.classIds.length} classes)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {role === 'student' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Select Enrolled Student
                </label>
                {students.length === 0 ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    No students enrolled yet. Add students in the Students module first.
                  </p>
                ) : (
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.rollNo}) · {s.className}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {role === 'parent' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Parent / Guardian Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="e.g. Muhammad Asghar"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Link Children ({parentStudentIds.length} selected)
                  </label>
                  {students.length === 0 ? (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      Enroll students first before creating a Parent account.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                      {students.map((s) => {
                        const checked = parentStudentIds.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className="flex items-center gap-3 px-3.5 py-2.5 text-xs hover:bg-emerald-50/40 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleParentStudent(s.id)}
                              className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{s.fullName}</p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {s.rollNo} · {s.className} ({s.section})
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="btn-emerald-3d w-full h-11 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Granting Access & Syncing...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Grant {ROLE_LABELS[role]} Mobile Access</span>
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
