import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  GraduationCap,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError } from '../../types/auth';
import type { ClassRecord, StudentRecord } from '../../types/campus';

interface StudentsSectionProps {
  token: string;
  students: StudentRecord[];
  classes: ClassRecord[];
  globalQuery: string;
  onDataChanged: () => Promise<void>;
  onGoToClasses: () => void;
}

export function StudentsSection({
  token,
  students,
  classes,
  globalQuery,
  onDataChanged,
  onGoToClasses,
}: StudentsSectionProps) {
  const [search, setSearch] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('All');
  const [showModal, setShowModal] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Admin-only Add Student state
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [classId, setClassId] = useState('');
  const [phone, setPhone] = useState('');
  const [tuitionAmountPkr, setTuitionAmountPkr] = useState('14500');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const effectiveQuery = (search || globalQuery).trim().toLowerCase();

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesClass = selectedClassId === 'All' || s.classId === selectedClassId;
      const matchesQuery =
        !effectiveQuery ||
        s.fullName.toLowerCase().includes(effectiveQuery) ||
        s.fatherName.toLowerCase().includes(effectiveQuery) ||
        s.rollNo.toLowerCase().includes(effectiveQuery) ||
        s.className.toLowerCase().includes(effectiveQuery);
      return matchesClass && matchesQuery;
    });
  }, [students, selectedClassId, effectiveQuery]);

  const openAddModal = () => {
    setFormError(null);
    setClassId(classes[0]?.id ?? '');
    setShowModal(true);
  };

  const handleExportCsv = () => {
    if (filteredStudents.length === 0) return;
    const header = [
      'Roll No',
      'Student Name',
      'Father Name',
      'Class',
      'Section',
      'Phone',
      'Fee Status',
    ];
    const rows = filteredStudents.map((s) => [
      s.rollNo,
      s.fullName,
      s.fatherName,
      s.className,
      s.section,
      s.phone,
      s.feeStatus,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'college-pro-kabirwala-students.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddStudent = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!fullName.trim() || !fatherName.trim() || !phone.trim() || !classId) {
      setFormError('Please complete all required fields and select a class.');
      return;
    }

    setIsSubmitting(true);
    try {
      await campusApi.addStudent(token, {
        fullName: fullName.trim(),
        fatherName: fatherName.trim(),
        classId,
        phone: phone.trim(),
        tuitionAmountPkr: Number(tuitionAmountPkr) || 0,
      });
      await onDataChanged();
      setFullName('');
      setFatherName('');
      setPhone('');
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof AuthApiError ? err.message : 'Unable to add student.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveStudent = async (studentId: string) => {
    setActionError(null);
    setDeletingId(studentId);
    try {
      await campusApi.removeStudent(token, studentId);
      setConfirmDeleteId(null);
      await onDataChanged();
    } catch (err) {
      setActionError(err instanceof AuthApiError ? err.message : 'Unable to remove student.');
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by roll number, name, or father name..."
              className="input-enterprise h-10 w-full rounded-xl border border-slate-300/90 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by class"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="input-enterprise h-10 rounded-xl border border-slate-300/90 bg-white px-3.5 text-sm font-medium text-slate-700 focus:border-emerald-700 focus:outline-none"
          >
            <option value="All">All Classes ({students.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.section})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {filteredStudents.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 rounded-xl border border-emerald-950/15 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="btn-emerald-3d h-10 rounded-xl px-4 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Student</span>
          </button>
        </div>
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

      {/* Students Table or Empty State */}
      <div className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        {students.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              No Students Added Yet
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {classes.length === 0
                ? 'Create at least one Class first so the Administrator can enroll students directly into that class.'
                : 'Only the Administrator adds students. Click below to register your first student into an existing class.'}
            </p>
            <div className="mt-5">
              {classes.length === 0 ? (
                <button
                  type="button"
                  onClick={onGoToClasses}
                  className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create a Class First</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add First Student</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-3">Roll No</th>
                  <th className="py-3.5 px-3">Student & Guardian</th>
                  <th className="py-3.5 px-3">Class & Section</th>
                  <th className="py-3.5 px-3">Contact</th>
                  <th className="py-3.5 px-3 text-right">Fee Status</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                      No students match your search or selected class.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student) => (
                    <tr key={student.id} className="hover:bg-emerald-50/35 transition-colors">
                      <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-medium text-emerald-900 tabular-nums whitespace-nowrap">
                        {student.rollNo}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-900">{student.fullName}</p>
                        <p className="text-xs text-slate-500">S/D of {student.fatherName}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="text-slate-800 font-medium">{student.className}</p>
                        <p className="text-xs text-slate-500">{student.section}</p>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {student.phone}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            student.feeStatus === 'Paid'
                              ? 'text-emerald-700'
                              : student.feeStatus === 'Overdue'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {student.feeStatus === 'Paid' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : student.feeStatus === 'Overdue' ? (
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{student.feeStatus}</span>
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                        {confirmDeleteId === student.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === student.id}
                              onClick={() => void handleRemoveStudent(student.id)}
                              className="h-8 rounded-lg bg-red-600 hover:bg-red-700 px-3 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                            >
                              {deletingId === student.id ? 'Removing...' : 'Confirm'}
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
                              setConfirmDeleteId(student.id);
                            }}
                            className="h-8 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Student Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-student-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div className="enterprise-window-3d w-full max-w-lg rounded-2xl bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-4">
              <div>
                <h3 id="add-student-title" className="font-display text-lg font-bold text-slate-900">
                  Add Student
                </h3>
                <p className="text-xs text-slate-500">
                  Admin-controlled student registration · Kabirwala Campus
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

            {classes.length === 0 ? (
              <div className="p-6 text-center space-y-4">
                <p className="text-sm text-slate-600">
                  No classes exist yet. Please create a class before adding students.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowModal(false);
                      onGoToClasses();
                    }}
                    className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
                  >
                    Create Class Now
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAddStudent} className="p-6 space-y-4">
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
                      Student Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Ali Hassan"
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Father Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fatherName}
                      onChange={(e) => setFatherName(e.target.value)}
                      placeholder="e.g. Muhammad Akram"
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Assign Class
                  </label>
                  <select
                    required
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.section}) — {c.shift}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Guardian Mobile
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
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Fee Challan Amount (PKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      required
                      value={tuitionAmountPkr}
                      onChange={(e) => setTuitionAmountPkr(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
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
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Save Student</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
