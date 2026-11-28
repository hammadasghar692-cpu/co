import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Loader2,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError } from '../../types/auth';
import type { ClassRecord, TeacherRecord } from '../../types/campus';

interface TeachersSectionProps {
  token: string;
  teachers: TeacherRecord[];
  classes: ClassRecord[];
  globalQuery: string;
  onDataChanged: () => Promise<void>;
  onGoToClasses: () => void;
}

export function TeachersSection({
  token,
  teachers,
  classes,
  globalQuery,
  onDataChanged,
  onGoToClasses,
}: TeachersSectionProps) {
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [editingClassIds, setEditingClassIds] = useState<string[]>([]);
  const [isUpdatingClasses, setIsUpdatingClasses] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add teacher form state
  const [fullName, setFullName] = useState('');
  const [subject, setSubject] = useState('');
  const [qualification, setQualification] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const classMap = useMemo(() => {
    const map = new Map<string, ClassRecord>();
    for (const c of classes) map.set(c.id, c);
    return map;
  }, [classes]);

  const effectiveQuery = (search || globalQuery).trim().toLowerCase();

  const filteredTeachers = useMemo(() => {
    if (!effectiveQuery) return teachers;
    return teachers.filter(
      (t) =>
        t.fullName.toLowerCase().includes(effectiveQuery) ||
        t.subject.toLowerCase().includes(effectiveQuery) ||
        t.employeeId.toLowerCase().includes(effectiveQuery) ||
        t.qualification.toLowerCase().includes(effectiveQuery),
    );
  }, [teachers, effectiveQuery]);

  const toggleClassSelection = (list: string[], id: string): string[] => {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  };

  const handleAddTeacher = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!fullName.trim() || !subject.trim() || !qualification.trim() || !phone.trim()) {
      setFormError('Teacher name, subject, qualification, and phone number are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      await campusApi.addTeacher(token, {
        fullName: fullName.trim(),
        subject: subject.trim(),
        qualification: qualification.trim(),
        phone: phone.trim(),
        classIds: selectedClassIds,
      });
      await onDataChanged();
      setFullName('');
      setSubject('');
      setQualification('');
      setPhone('');
      setSelectedClassIds([]);
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof AuthApiError ? err.message : 'Unable to add teacher.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAssignedClasses = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingTeacher) return;
    setActionError(null);
    setIsUpdatingClasses(true);
    try {
      await campusApi.updateTeacherClasses(token, editingTeacher.id, editingClassIds);
      await onDataChanged();
      setEditingTeacher(null);
    } catch (err) {
      setActionError(
        err instanceof AuthApiError ? err.message : 'Unable to update assigned classes.',
      );
    } finally {
      setIsUpdatingClasses(false);
    }
  };

  const handleRemoveTeacher = async (teacherId: string) => {
    setActionError(null);
    setDeletingId(teacherId);
    try {
      await campusApi.removeTeacher(token, teacherId);
      setConfirmDeleteId(null);
      await onDataChanged();
    } catch (err) {
      setActionError(err instanceof AuthApiError ? err.message : 'Unable to remove teacher.');
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teachers by name, subject, or ID..."
            className="input-enterprise h-10 w-full rounded-xl border border-slate-300/90 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setSelectedClassIds([]);
            setShowAddModal(true);
          }}
          className="btn-emerald-3d h-10 rounded-xl px-4 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Teacher</span>
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Teachers Table or Empty State */}
      <div className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        {teachers.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              No Teachers Added Yet
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Only the Administrator can add or remove teachers and assign campus classes
              to them.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {classes.length === 0 && (
                <button
                  type="button"
                  onClick={onGoToClasses}
                  className="h-10 rounded-xl border border-emerald-800/20 bg-white px-4 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                >
                  Create Classes First
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add First Teacher</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-3">Teacher ID</th>
                  <th className="py-3.5 px-3">Teacher & Qualification</th>
                  <th className="py-3.5 px-3">Subject</th>
                  <th className="py-3.5 px-3">Assigned Classes</th>
                  <th className="py-3.5 px-3">Contact</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                      No teachers match your search query.
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((teacher) => {
                    const assignedClassNames = teacher.classIds
                      .map((id) => classMap.get(id))
                      .filter((c): c is ClassRecord => Boolean(c))
                      .map((c) => `${c.name} (${c.section})`);

                    return (
                      <tr key={teacher.id} className="hover:bg-emerald-50/35 transition-colors">
                        <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-medium text-emerald-900 tabular-nums whitespace-nowrap">
                          {teacher.employeeId}
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-semibold text-slate-900">{teacher.fullName}</p>
                          <p className="text-xs text-slate-500">{teacher.qualification}</p>
                        </td>
                        <td className="py-3.5 px-3 text-slate-700 font-medium">
                          {teacher.subject}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-700 max-w-xs">
                          {assignedClassNames.length === 0 ? (
                            <span className="text-slate-400">No classes assigned</span>
                          ) : (
                            <span>{assignedClassNames.join(' · ')}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {teacher.phone}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                          {confirmDeleteId === teacher.id ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingId === teacher.id}
                                onClick={() => void handleRemoveTeacher(teacher.id)}
                                className="h-8 rounded-lg bg-red-600 hover:bg-red-700 px-3 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                              >
                                {deletingId === teacher.id ? 'Removing...' : 'Confirm Remove'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActionError(null);
                                  setEditingTeacher(teacher);
                                  setEditingClassIds(teacher.classIds);
                                }}
                                className="h-8 rounded-lg border border-emerald-800/20 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Classes</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionError(null);
                                  setConfirmDeleteId(teacher.id);
                                }}
                                className="h-8 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Teacher Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-teacher-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div className="enterprise-window-3d w-full max-w-lg rounded-2xl bg-white overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-4 shrink-0">
              <div>
                <h3 id="add-teacher-title" className="font-display text-lg font-bold text-slate-900">
                  Add Teacher
                </h3>
                <p className="text-xs text-slate-500">
                  Register teacher and assign their classes
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddTeacher} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Teacher Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Prof. Imran Haider"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Physics"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Qualification
                  </label>
                  <input
                    type="text"
                    required
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="e.g. M.Phil Physics"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* Assign Classes Selection */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Assign Classes to Teacher
                  </label>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {selectedClassIds.length} selected
                  </span>
                </div>

                {classes.length === 0 ? (
                  <div className="rounded-xl border border-emerald-950/10 bg-[#FAFCFB] p-3.5 text-xs text-slate-600 flex items-center justify-between gap-3">
                    <span>No classes exist yet. You can create classes first or assign later.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddModal(false);
                        onGoToClasses();
                      }}
                      className="font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap cursor-pointer"
                    >
                      Create Class
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-44 overflow-y-auto">
                    {classes.map((cls) => {
                      const checked = selectedClassIds.includes(cls.id);
                      return (
                        <label
                          key={cls.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-emerald-50/40 cursor-pointer select-none"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedClassIds((prev) =>
                                  toggleClassSelection(prev, cls.id),
                                )
                              }
                              className="sr-only"
                            />
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                            </span>
                            <span className="text-sm font-medium text-slate-800 truncate">
                              {cls.name} ({cls.section})
                            </span>
                          </div>
                          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                            {cls.shift} · {cls.room}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-emerald-950/8">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-75"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Adding...</span>
                    </>
                  ) : (
                    <span>Save Teacher</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Assigned Classes Modal */}
      {editingTeacher && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-classes-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div className="enterprise-window-3d w-full max-w-md rounded-2xl bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-4">
              <div>
                <h3
                  id="assign-classes-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Assign Classes — {editingTeacher.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  Select which classes belong to this teacher
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveAssignedClasses} className="p-6 space-y-4">
              {classes.length === 0 ? (
                <div className="text-center py-4 space-y-3">
                  <p className="text-sm text-slate-600">
                    No classes have been created yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTeacher(null);
                      onGoToClasses();
                    }}
                    className="btn-emerald-3d h-9 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    Go to Classes Module
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {classes.map((cls) => {
                      const checked = editingClassIds.includes(cls.id);
                      return (
                        <label
                          key={cls.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-emerald-50/40 cursor-pointer select-none"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setEditingClassIds((prev) =>
                                  toggleClassSelection(prev, cls.id),
                                )
                              }
                              className="sr-only"
                            />
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                            </span>
                            <span className="text-sm font-medium text-slate-800 truncate">
                              {cls.name} ({cls.section})
                            </span>
                          </div>
                          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                            {cls.shift}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="pt-3 flex items-center justify-end gap-3 border-t border-emerald-950/8">
                    <button
                      type="button"
                      onClick={() => setEditingTeacher(null)}
                      className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingClasses}
                      className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-75"
                    >
                      {isUpdatingClasses ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <span>Update Classes</span>
                      )}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
