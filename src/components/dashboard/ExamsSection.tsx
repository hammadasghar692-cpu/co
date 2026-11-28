import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { computeExamGrade, mobilePortalApi } from '../../services/mobilePortalApi';
import { AuthApiError } from '../../types/auth';
import type {
  ClassRecord,
  ExamScheduleRecord,
  StudentRecord,
  TeacherRecord,
} from '../../types/campus';

interface ExamsSectionProps {
  token: string;
  exams: ExamScheduleRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  onDataChanged: () => Promise<void>;
  onGoToClasses: () => void;
}

export function ExamsSection({
  token,
  exams,
  classes,
  teachers,
  students,
  onDataChanged,
  onGoToClasses,
}: ExamsSectionProps) {
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('Mid-Term Assessment');
  const [classId, setClassId] = useState('');
  const [subject, setSubject] = useState('');
  const [examDate, setExamDate] = useState('2026-12-12');
  const [timeSlot, setTimeSlot] = useState('09:00 AM – 11:30 AM');
  const [room, setRoom] = useState('Examination Hall A');
  const [invigilator, setInvigilator] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Marks entry modal state
  const [marksExam, setMarksExam] = useState<ExamScheduleRecord | null>(null);
  const [marksLoading, setMarksLoading] = useState(false);
  const [marksDraft, setMarksDraft] = useState<Record<string, { obtained: string; total: string }>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [marksFeedback, setMarksFeedback] = useState<string | null>(null);
  const [marksError, setMarksError] = useState<string | null>(null);

  const openModal = () => {
    setFormError(null);
    setClassId(classes[0]?.id ?? '');
    setInvigilator(teachers[0]?.fullName ?? '');
    setShowModal(true);
  };

  const openMarksModal = async (exam: ExamScheduleRecord) => {
    setMarksExam(exam);
    setMarksLoading(true);
    setMarksFeedback(null);
    setMarksError(null);
    try {
      const { marks } = await campusApi.getExamMarks(exam.id);
      const classStudents = students.filter((s) => s.classId === exam.classId);
      const draft: Record<string, { obtained: string; total: string }> = {};
      classStudents.forEach((s) => {
        const existing = marks.find((m) => m.studentId === s.id);
        draft[s.id] = {
          obtained: existing ? String(existing.obtainedMarks) : '',
          total: existing ? String(existing.totalMarks) : '100',
        };
      });
      setMarksDraft(draft);
    } catch (err) {
      setMarksError(err instanceof AuthApiError ? err.message : 'Unable to load exam marks.');
    } finally {
      setMarksLoading(false);
    }
  };

  const handleSaveStudentMark = async (studentId: string) => {
    if (!marksExam) return;
    const entry = marksDraft[studentId];
    if (!entry || entry.obtained.trim() === '') {
      setMarksError('Enter obtained marks before saving.');
      return;
    }
    setMarksError(null);
    setMarksFeedback(null);
    setSavingStudentId(studentId);
    try {
      const { mark } = await mobilePortalApi.saveExamMarkWithSync({
        examId: marksExam.id,
        studentId,
        obtainedMarks: Number(entry.obtained),
        totalMarks: Number(entry.total || 100),
      });
      setMarksFeedback(`Saved ${mark.obtainedMarks}/${mark.totalMarks} (Grade ${mark.grade}).`);
    } catch (err) {
      setMarksError(err instanceof AuthApiError ? err.message : 'Unable to save marks.');
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim() || !classId || !subject.trim() || !room.trim() || !invigilator.trim()) {
      setFormError('All examination schedule fields are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      await campusApi.addExam(token, {
        title: title.trim(),
        classId,
        subject: subject.trim(),
        examDate,
        timeSlot: timeSlot.trim(),
        room: room.trim(),
        invigilator: invigilator.trim(),
      });
      await onDataChanged();
      setSubject('');
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof AuthApiError ? err.message : 'Unable to schedule exam.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteExam = async (examId: string) => {
    setDeletingId(examId);
    try {
      await campusApi.removeExam(token, examId);
      await onDataChanged();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Examination Date Sheet & Room Allocation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Schedule assessments for your created campus classes
          </p>
        </div>

        <button
          type="button"
          onClick={openModal}
          className="btn-emerald-3d h-10 rounded-xl px-4 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Schedule Exam</span>
        </button>
      </div>

      <div className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        {exams.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <Calendar className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              No Examinations Scheduled Yet
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {classes.length === 0
                ? 'Create your campus classes first to schedule exams and assign invigilators.'
                : 'Schedule your first campus exam paper using the button below.'}
            </p>
            <button
              type="button"
              onClick={classes.length === 0 ? onGoToClasses : openModal}
              className="btn-emerald-3d mt-5 h-10 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{classes.length === 0 ? 'Create a Class First' : 'Schedule First Exam'}</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-3">Date & Slot</th>
                  <th className="py-3.5 px-3">Subject & Term</th>
                  <th className="py-3.5 px-3">Class</th>
                  <th className="py-3.5 px-3">Hall / Room</th>
                  <th className="py-3.5 px-3">Invigilator</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {exams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-emerald-50/35 transition-colors">
                    <td className="py-3.5 pl-6 pr-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-900 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>{exam.examDate}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{exam.timeSlot}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-slate-900">{exam.subject}</p>
                      <p className="text-xs text-slate-500">{exam.title}</p>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 font-medium">{exam.className}</td>
                    <td className="py-3.5 px-3 text-slate-700">{exam.room}</td>
                    <td className="py-3.5 px-3 text-slate-700">{exam.invigilator}</td>
                    <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openMarksModal(exam)}
                          className="h-8 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Marks</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === exam.id}
                          onClick={() => void handleDeleteExam(exam.id)}
                          className="h-8 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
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

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-exam-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div className="enterprise-window-3d w-full max-w-lg rounded-2xl bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-4">
              <h3 id="schedule-exam-title" className="font-display text-lg font-bold text-slate-900">
                Schedule Examination
              </h3>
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
                  Create at least one Class first before scheduling examinations.
                </p>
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
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
                      Assessment Term
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Class
                    </label>
                    <select
                      required
                      value={classId}
                      onChange={(e) => setClassId(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.section})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Subject Paper
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Physics — Paper I"
                    className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Exam Date
                    </label>
                    <input
                      type="date"
                      required
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Time Slot
                    </label>
                    <input
                      type="text"
                      required
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Room / Hall
                    </label>
                    <input
                      type="text"
                      required
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Invigilator
                    </label>
                    <input
                      type="text"
                      required
                      value={invigilator}
                      onChange={(e) => setInvigilator(e.target.value)}
                      placeholder="Teacher name"
                      className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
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
                        <span>Scheduling...</span>
                      </>
                    ) : (
                      <span>Save Exam</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {marksExam && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-marks-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
        >
          <div className="enterprise-window-3d w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-emerald-950/8 bg-[#FAFCFB] px-6 py-4">
              <div>
                <h3 id="exam-marks-title" className="font-display text-lg font-bold text-slate-900">
                  Examination Marks · {marksExam.subject}
                </h3>
                <p className="text-xs text-slate-500">
                  {marksExam.className} · {marksExam.title} · {marksExam.examDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMarksExam(null)}
                aria-label="Close marks modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {marksError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{marksError}</span>
                </div>
              )}

              {marksFeedback && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>{marksFeedback}</span>
                </div>
              )}

              {marksLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-700" aria-hidden="true" />
                  <span>Loading student marks...</span>
                </div>
              ) : (
                (() => {
                  const classStudents = students.filter((s) => s.classId === marksExam.classId);
                  if (classStudents.length === 0) {
                    return (
                      <p className="py-10 text-center text-sm text-slate-500">
                        No students are currently enrolled in {marksExam.className}.
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-emerald-950/8 text-xs font-semibold text-slate-500">
                            <th className="py-2.5 pr-3">Student</th>
                            <th className="py-2.5 px-2">Obtained</th>
                            <th className="py-2.5 px-2">Total</th>
                            <th className="py-2.5 px-2">Grade</th>
                            <th className="py-2.5 pl-2 text-right">Save</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-emerald-950/6 text-sm">
                          {classStudents.map((stu) => {
                            const draft = marksDraft[stu.id] ?? { obtained: '', total: '100' };
                            const previewGrade =
                              draft.obtained.trim() !== ''
                                ? computeExamGrade(Number(draft.obtained), Number(draft.total || 100))
                                : '—';
                            return (
                              <tr key={stu.id}>
                                <td className="py-3 pr-3">
                                  <p className="font-semibold text-slate-900">{stu.fullName}</p>
                                  <p className="text-xs font-mono text-slate-500">{stu.rollNo}</p>
                                </td>
                                <td className="py-3 px-2">
                                  <input
                                    type="number"
                                    min={0}
                                    max={1000}
                                    value={draft.obtained}
                                    onChange={(e) =>
                                      setMarksDraft((prev) => ({
                                        ...prev,
                                        [stu.id]: { ...draft, obtained: e.target.value },
                                      }))
                                    }
                                    placeholder="0"
                                    className="h-9 w-20 rounded-lg border border-slate-300 px-2.5 text-sm font-mono tabular-nums focus:border-emerald-700 focus:outline-none"
                                  />
                                </td>
                                <td className="py-3 px-2">
                                  <input
                                    type="number"
                                    min={1}
                                    max={1000}
                                    value={draft.total}
                                    onChange={(e) =>
                                      setMarksDraft((prev) => ({
                                        ...prev,
                                        [stu.id]: { ...draft, total: e.target.value },
                                      }))
                                    }
                                    className="h-9 w-20 rounded-lg border border-slate-300 px-2.5 text-sm font-mono tabular-nums focus:border-emerald-700 focus:outline-none"
                                  />
                                </td>
                                <td className="py-3 px-2 font-mono text-xs font-bold text-emerald-800">
                                  {previewGrade}
                                </td>
                                <td className="py-3 pl-2 text-right">
                                  <button
                                    type="button"
                                    disabled={savingStudentId === stu.id}
                                    onClick={() => void handleSaveStudentMark(stu.id)}
                                    className="h-9 rounded-lg bg-emerald-800 hover:bg-emerald-900 px-3 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                  >
                                    {savingStudentId === stu.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>Save</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
