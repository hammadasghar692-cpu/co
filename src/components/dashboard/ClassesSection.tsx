import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError } from '../../types/auth';
import type {
  ClassRecord,
  ClassShift,
  StudentRecord,
  TeacherRecord,
} from '../../types/campus';

interface ClassesSectionProps {
  token: string;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  globalQuery: string;
  onDataChanged: () => Promise<void>;
}

export function ClassesSection({
  token,
  classes,
  teachers,
  students,
  globalQuery,
  onDataChanged,
}: ClassesSectionProps) {
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create class form
  const [name, setName] = useState('');
  const [section, setSection] = useState('Section A');
  const [shift, setShift] = useState<ClassShift>('Morning');
  const [room, setRoom] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const effectiveQuery = (search || globalQuery).trim().toLowerCase();

  const filteredClasses = useMemo(() => {
    if (!effectiveQuery) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(effectiveQuery) ||
        c.section.toLowerCase().includes(effectiveQuery) ||
        c.code.toLowerCase().includes(effectiveQuery) ||
        c.room.toLowerCase().includes(effectiveQuery),
    );
  }, [classes, effectiveQuery]);

  const handleCreateClass = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !section.trim() || !room.trim()) {
      setFormError('Please enter class name, section, and classroom.');
      return;
    }

    setIsSubmitting(true);
    try {
      await campusApi.addClass(token, {
        name: name.trim(),
        section: section.trim(),
        shift,
        room: room.trim(),
      });
      await onDataChanged();
      setName('');
      setSection('Section A');
      setRoom('');
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof AuthApiError ? err.message : 'Unable to create class.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClass = async (classId: string) => {
    setActionError(null);
    setDeletingId(classId);
    try {
      await campusApi.removeClass(token, classId);
      setConfirmDeleteId(null);
      await onDataChanged();
    } catch (err) {
      setActionError(err instanceof AuthApiError ? err.message : 'Unable to remove class.');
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
            placeholder="Search classes by name, code, or room..."
            className="input-enterprise h-10 w-full rounded-xl border border-slate-300/90 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowModal(true);
          }}
          className="btn-emerald-3d h-10 rounded-xl px-4 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Create Class</span>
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

      {/* Classes Table or Empty State */}
      <div className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        {classes.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              No Classes Created Yet
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Create your campus classes first (such as FSc Pre-Medical, ICS, or BSCS).
              Once created, you can assign classes to teachers and enroll students.
            </p>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="btn-emerald-3d mt-5 h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create First Class</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-3">Class Code</th>
                  <th className="py-3.5 px-3">Class & Section</th>
                  <th className="py-3.5 px-3">Shift & Room</th>
                  <th className="py-3.5 px-3">Assigned Teachers</th>
                  <th className="py-3.5 px-3 text-right">Students</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {filteredClasses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                      No classes match your search query.
                    </td>
                  </tr>
                ) : (
                  filteredClasses.map((cls) => {
                    const assignedTeachers = teachers.filter((t) =>
                      t.classIds.includes(cls.id),
                    );
                    const enrolledCount = students.filter((s) => s.classId === cls.id).length;

                    return (
                      <tr key={cls.id} className="hover:bg-emerald-50/35 transition-colors">
                        <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-medium text-emerald-900 tabular-nums whitespace-nowrap">
                          {cls.code}
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-semibold text-slate-900">{cls.name}</p>
                          <p className="text-xs text-slate-500">{cls.section}</p>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {cls.shift} · {cls.room}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-700">
                          {assignedTeachers.length === 0 ? (
                            <span className="text-slate-400">No teacher assigned</span>
                          ) : (
                            assignedTeachers.map((t) => t.fullName).join(', ')
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {enrolledCount}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                          {confirmDeleteId === cls.id ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingId === cls.id}
                                onClick={() => void handleDeleteClass(cls.id)}
                                className="h-8 rounded-lg bg-red-600 hover:bg-red-700 px-3 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                              >
                                {deletingId === cls.id ? 'Removing...' : 'Confirm'}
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
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setConfirmDeleteId(cls.id);
                              }}
                              className="h-8 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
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

      {/* Create Class Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-class-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div className="enterprise-window-3d w-full max-w-lg rounded-2xl bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-4">
              <div>
                <h3 id="create-class-title" className="font-display text-lg font-bold text-slate-900">
                  Create New Class
                </h3>
                <p className="text-xs text-slate-500">
                  Superior Group of Colleges · Kabirwala Campus
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateClass} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Class Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. FSc Pre-Medical Part-I, ICS Part-II, BSCS Sem 1"
                  className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Section
                  </label>
                  <input
                    type="text"
                    required
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                    placeholder="Section A"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Shift
                  </label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as ClassShift)}
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Evening">Evening</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Classroom / Block
                </label>
                <input
                  type="text"
                  required
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="e.g. Room 104 · Block A"
                  className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-emerald-950/8">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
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
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Class</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
