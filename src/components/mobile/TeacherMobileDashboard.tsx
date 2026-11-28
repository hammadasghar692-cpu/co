import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  LogOut,
  RefreshCw,
  Save,
  Search,
  Users,
} from 'lucide-react';
import {
  computeExamGrade,
  mobilePortalApi,
  WEEK_DAYS,
  type TeacherMobileWorkspace,
} from '../../services/mobilePortalApi';
import type { AttendanceMark, DayOfWeek, MobileAccountRecord } from '../../types/campus';

type TeacherTab = 'attendance' | 'students' | 'classes' | 'results' | 'notices';

interface TeacherMobileDashboardProps {
  account: MobileAccountRecord;
  onSignOut: () => Promise<void>;
}

interface MarkDraft {
  obtained: string;
  total: string;
}

const ATTENDANCE_OPTIONS: readonly AttendanceMark[] = ['Present', 'Absent', 'Leave'];

const NAV_ITEMS: ReadonlyArray<{ id: TeacherTab; label: string; shortLabel: string; icon: typeof ClipboardCheck }> = [
  { id: 'attendance', label: 'Attendance', shortLabel: 'Attendance', icon: ClipboardCheck },
  { id: 'students', label: 'Student Records', shortLabel: 'Students', icon: Users },
  { id: 'classes', label: 'Class Info', shortLabel: 'Classes', icon: BookOpen },
  { id: 'results', label: 'Exam Results', shortLabel: 'Results', icon: FileSpreadsheet },
  { id: 'notices', label: 'Campus Notices', shortLabel: 'Notices', icon: Bell },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultDay(): DayOfWeek {
  const jsDay = new Date().getDay();
  const map: Record<number, DayOfWeek> = {
    1: 'Monday',
    2: 'Tuesday',
    3: 'Wednesday',
    4: 'Thursday',
    5: 'Friday',
    6: 'Saturday',
  };
  return map[jsDay] ?? 'Monday';
}

export function TeacherMobileDashboard({ account, onSignOut }: TeacherMobileDashboardProps) {
  const [activeTab, setActiveTab] = useState<TeacherTab>('attendance');
  const [workspace, setWorkspace] = useState<TeacherMobileWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Attendance state
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [attendanceDate, setAttendanceDate] = useState<string>(todayIso);
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, AttendanceMark>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Student search state
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState<string>('ALL');

  // Class timetable day state
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getDefaultDay);

  // Exam results state
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [markDrafts, setMarkDrafts] = useState<Record<string, MarkDraft>>({});
  const [savingStudentMarkId, setSavingStudentMarkId] = useState<string | null>(null);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await mobilePortalApi.loadTeacherWorkspace(account);
        setWorkspace(data);
        setSelectedClassId((prev) =>
          prev && data.classes.some((c) => c.id === prev) ? prev : (data.classes[0]?.id ?? ''),
        );
        setSelectedExamId((prev) =>
          prev && data.exams.some((e) => e.id === prev) ? prev : (data.exams[0]?.id ?? ''),
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load assigned campus records from Firestore.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [account],
  );

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  // Students in currently selected attendance class
  const attendanceClassStudents = useMemo(() => {
    if (!workspace || !selectedClassId) return [];
    return workspace.students.filter((s) => s.classId === selectedClassId);
  }, [workspace, selectedClassId]);

  // Populate attendance draft when class, date, or history changes
  useEffect(() => {
    if (!workspace || !selectedClassId) {
      setAttendanceDraft({});
      return;
    }
    const byStudent = new Map<string, AttendanceMark>();
    workspace.attendanceHistory.forEach((rec) => {
      if (rec.date === attendanceDate && rec.classId === selectedClassId) {
        byStudent.set(rec.studentId, rec.mark);
      }
    });
    const nextDraft: Record<string, AttendanceMark> = {};
    attendanceClassStudents.forEach((stu) => {
      nextDraft[stu.id] = byStudent.get(stu.id) ?? 'Present';
    });
    setAttendanceDraft(nextDraft);
  }, [workspace, selectedClassId, attendanceDate, attendanceClassStudents]);

  const attendanceSummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    attendanceClassStudents.forEach((stu) => {
      const m = attendanceDraft[stu.id] ?? 'Present';
      if (m === 'Present') present += 1;
      else if (m === 'Absent') absent += 1;
      else leave += 1;
    });
    return { present, absent, leave, total: attendanceClassStudents.length };
  }, [attendanceClassStudents, attendanceDraft]);

  const handleSaveAttendance = async () => {
    if (!workspace || attendanceClassStudents.length === 0) return;
    setSavingAttendance(true);
    setError(null);
    setStatusBanner(null);
    try {
      const entries = attendanceClassStudents.map((student) => ({
        student,
        mark: attendanceDraft[student.id] ?? 'Present',
      }));
      await mobilePortalApi.saveTeacherAttendance(
        attendanceDate,
        entries,
        workspace.studentViewerEmailsById,
      );
      setStatusBanner(
        `Attendance saved for ${entries.length} student${entries.length === 1 ? '' : 's'} on ${attendanceDate}.`,
      );
      await loadWorkspace(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setSavingAttendance(false);
    }
  };

  // Per-student attendance rate map
  const studentAttendanceStats = useMemo(() => {
    const map = new Map<string, { present: number; total: number }>();
    if (!workspace) return map;
    workspace.attendanceHistory.forEach((rec) => {
      const cur = map.get(rec.studentId) ?? { present: 0, total: 0 };
      cur.total += 1;
      if (rec.mark === 'Present') cur.present += 1;
      map.set(rec.studentId, cur);
    });
    return map;
  }, [workspace]);

  const filteredStudents = useMemo(() => {
    if (!workspace) return [];
    const q = studentSearch.trim().toLowerCase();
    return workspace.students.filter((stu) => {
      if (studentClassFilter !== 'ALL' && stu.classId !== studentClassFilter) return false;
      if (!q) return true;
      return (
        stu.fullName.toLowerCase().includes(q) ||
        stu.rollNo.toLowerCase().includes(q) ||
        stu.fatherName.toLowerCase().includes(q) ||
        stu.className.toLowerCase().includes(q)
      );
    });
  }, [workspace, studentSearch, studentClassFilter]);

  // Selected exam and enrolled students for marks entry
  const selectedExam = useMemo(() => {
    if (!workspace || !selectedExamId) return null;
    return workspace.exams.find((e) => e.id === selectedExamId) ?? null;
  }, [workspace, selectedExamId]);

  const examStudents = useMemo(() => {
    if (!workspace || !selectedExam) return [];
    return workspace.students.filter((s) => s.classId === selectedExam.classId);
  }, [workspace, selectedExam]);

  useEffect(() => {
    if (!workspace || !selectedExam) {
      setMarkDrafts({});
      return;
    }
    const existingByStudent = new Map<string, { obtained: number; total: number }>();
    workspace.examMarks.forEach((m) => {
      if (m.examId === selectedExam.id) {
        existingByStudent.set(m.studentId, { obtained: m.obtainedMarks, total: m.totalMarks });
      }
    });
    const drafts: Record<string, MarkDraft> = {};
    examStudents.forEach((stu) => {
      const existing = existingByStudent.get(stu.id);
      drafts[stu.id] = {
        obtained: existing ? String(existing.obtained) : '',
        total: existing ? String(existing.total) : '100',
      };
    });
    setMarkDrafts(drafts);
  }, [workspace, selectedExam, examStudents]);

  const handleSaveStudentMark = async (studentId: string) => {
    if (!workspace || !selectedExam) return;
    const draft = markDrafts[studentId];
    if (!draft) return;
    const obtained = Number(draft.obtained);
    const total = Number(draft.total);
    if (draft.obtained.trim() === '' || !Number.isFinite(obtained) || !Number.isFinite(total)) {
      setError('Enter valid numeric obtained and total marks before saving.');
      return;
    }
    setSavingStudentMarkId(studentId);
    setError(null);
    setStatusBanner(null);
    try {
      const saved = await mobilePortalApi.saveTeacherExamMark(
        selectedExam.id,
        studentId,
        obtained,
        total,
        workspace.studentViewerEmailsById,
      );
      setWorkspace((prev) => {
        if (!prev) return prev;
        const without = prev.examMarks.filter((m) => m.id !== saved.id);
        return { ...prev, examMarks: [...without, saved] };
      });
      setStatusBanner(`Saved marks (${saved.obtainedMarks}/${saved.totalMarks} · Grade ${saved.grade}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save examination marks.');
    } finally {
      setSavingStudentMarkId(null);
    }
  };

  const dayTimetableSlots = useMemo(() => {
    if (!workspace) return [];
    return workspace.timetables.filter((slot) => slot.dayOfWeek === selectedDay);
  }, [workspace, selectedDay]);

  const teacherName = workspace?.teacher?.fullName || account.displayName;
  const teacherSubject = workspace?.teacher?.subject || 'Faculty Member';

  return (
    <div className="min-h-screen bg-[#F2F6F3] text-slate-900 flex flex-col">
      {/* Top Bar (Compact 56px on Mobile, Full Responsive Desktop Header on lg+) */}
      <header className="sticky top-0 z-30 bg-[#053b29] text-white border-b border-emerald-900/80 shadow-xs">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 lg:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-white/12 border border-white/15 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4 text-emerald-200" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold tracking-[0.02em] leading-tight truncate">
                COLLEGE PRO MOBILE
              </p>
              <p className="text-[11px] text-emerald-200/85 truncate">
                Teacher · {teacherName}
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav aria-label="Teacher dashboard navigation" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setStatusBanner(null);
                  }}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-emerald-950 shadow-xs'
                      : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadWorkspace(true)}
              disabled={refreshing}
              aria-label="Refresh campus data"
              className="min-h-[44px] min-w-[44px] rounded-lg hover:bg-white/10 flex items-center justify-center text-emerald-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              aria-label="Sign out"
              className="min-h-[44px] px-3 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-4 pb-24 lg:py-6 space-y-4">
        {/* Institutional Identity Strip */}
        <section className="rounded-xl bg-white border border-slate-200/85 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-700">
              Superior Group of Colleges · Kabirwala Campus
            </p>
            <h1 className="mt-0.5 font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
              {teacherName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {teacherSubject}
              {workspace?.teacher?.employeeId ? ` · ID ${workspace.teacher.employeeId}` : ''} · {account.email}
            </p>
          </div>

          {workspace && (
            <div className="grid grid-cols-3 gap-3 sm:gap-5 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
              <div>
                <p className="text-[11px] font-medium text-slate-500">Classes</p>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                  {workspace.classes.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Students</p>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                  {workspace.students.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Exams</p>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                  {workspace.exams.length}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Feedback Alerts */}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {statusBanner && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-start gap-2.5"
          >
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{statusBanner}</span>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-white border border-slate-200/85 p-12 flex flex-col items-center justify-center text-center">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading your assigned classes and student records...
            </p>
          </div>
        ) : !workspace ? null : (
          <>
            {/* TAB 1: ATTENDANCE MANAGEMENT */}
            {activeTab === 'attendance' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Daily Attendance Register
                      </h2>
                      <p className="text-xs text-slate-500">
                        Select an assigned class and date to mark student attendance directly in Cloud Firestore.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-700">
                      <span className="text-emerald-700 font-semibold">
                        Present: {attendanceSummary.present}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-red-700 font-semibold">
                        Absent: {attendanceSummary.absent}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-amber-700 font-semibold">
                        Leave: {attendanceSummary.leave}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="teacher-att-class"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Assigned Class
                      </label>
                      <select
                        id="teacher-att-class"
                        value={selectedClassId}
                        onChange={(e) => {
                          setSelectedClassId(e.target.value);
                          setStatusBanner(null);
                        }}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                      >
                        {workspace.classes.length === 0 && (
                          <option value="">No assigned classes</option>
                        )}
                        {workspace.classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name} ({cls.section}) · {cls.shift}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="teacher-att-date"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Attendance Date
                      </label>
                      <input
                        id="teacher-att-date"
                        type="date"
                        value={attendanceDate}
                        onChange={(e) => {
                          setAttendanceDate(e.target.value);
                          setStatusBanner(null);
                        }}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {attendanceClassStudents.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">
                      No students enrolled in the selected class
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Ask the campus administrator to assign classes and enroll students in COLLEGE PRO Desktop.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {attendanceClassStudents.map((stu) => {
                        const currentMark = attendanceDraft[stu.id] ?? 'Present';
                        return (
                          <div
                            key={stu.id}
                            className="rounded-xl bg-white border border-slate-200/85 p-4 flex flex-col gap-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {stu.fullName}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  <span className="font-mono tabular-nums text-slate-700">
                                    {stu.rollNo}
                                  </span>{' '}
                                  · S/D of {stu.fatherName}
                                </p>
                              </div>
                              <span className="text-xs font-semibold text-slate-600 shrink-0">
                                {stu.section}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Attendance for ${stu.fullName}`}>
                              {ATTENDANCE_OPTIONS.map((opt) => {
                                const selected = currentMark === opt;
                                const activeClasses =
                                  opt === 'Present'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : opt === 'Absent'
                                      ? 'bg-red-600 text-white border-red-600'
                                      : 'bg-amber-600 text-white border-amber-600';
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setAttendanceDraft((prev) => ({ ...prev, [stu.id]: opt }))
                                    }
                                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                                      selected
                                        ? activeClasses
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={savingAttendance}
                        onClick={() => void handleSaveAttendance()}
                        className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {savingAttendance ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            <span>Saving Attendance...</span>
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4" aria-hidden="true" />
                            <span>Save Attendance ({attendanceSummary.total})</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: STUDENT RECORDS */}
            {activeTab === 'students' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 relative">
                    <Search
                      className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by student name, roll number, or father name..."
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter students by class"
                    value={studentClassFilter}
                    onChange={(e) => setStudentClassFilter(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="ALL">All Assigned Classes ({workspace.students.length})</option>
                    {workspace.classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.section})
                      </option>
                    ))}
                  </select>
                </div>

                {filteredStudents.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">No matching student records</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Only students enrolled in your assigned classes appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredStudents.map((stu) => {
                      const stats = studentAttendanceStats.get(stu.id);
                      const rate =
                        stats && stats.total > 0
                          ? Math.round((stats.present / stats.total) * 100)
                          : null;
                      return (
                        <article
                          key={stu.id}
                          className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 truncate">
                                {stu.fullName}
                              </h3>
                              <p className="text-xs text-slate-500 truncate">
                                S/D of {stu.fatherName}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums text-xs font-semibold text-emerald-800 shrink-0">
                              {stu.rollNo}
                            </span>
                          </div>

                          <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                            <p>
                              <span className="text-slate-400">Class:</span> {stu.className} ({stu.section})
                            </p>
                            <p>
                              <span className="text-slate-400">Contact:</span>{' '}
                              <span className="font-mono tabular-nums">{stu.phone}</span>
                            </p>
                            <p>
                              <span className="text-slate-400">Enrolled:</span>{' '}
                              <span className="font-mono tabular-nums">{stu.enrolledDate}</span>
                            </p>
                            <p>
                              <span className="text-slate-400">Attendance:</span>{' '}
                              <span className="font-mono tabular-nums font-semibold text-slate-800">
                                {rate !== null ? `${rate}% (${stats!.present}/${stats!.total})` : 'No records yet'}
                              </span>
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: CLASS INFORMATION & TIMETABLE */}
            {activeTab === 'classes' && (
              <section className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {workspace.classes.length === 0 ? (
                    <div className="md:col-span-2 lg:col-span-3 rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                      <p className="text-sm font-semibold text-slate-800">No classes assigned yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Your assigned classes will appear once updated by the Campus Admin.
                      </p>
                    </div>
                  ) : (
                    workspace.classes.map((cls) => {
                      const count = workspace.students.filter((s) => s.classId === cls.id).length;
                      return (
                        <article
                          key={cls.id}
                          className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-xs font-semibold text-emerald-700">
                                {cls.code}
                              </p>
                              <h3 className="font-display text-base font-bold text-slate-900">
                                {cls.name}
                              </h3>
                            </div>
                            <span className="font-mono tabular-nums text-xs font-semibold text-slate-700">
                              {count} students
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            Section {cls.section} · {cls.shift} Shift · Room {cls.room}
                          </p>
                        </article>
                      );
                    })
                  )}
                </div>

                {/* Weekly Schedule for Assigned Classes */}
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Class Timetable
                      </h2>
                      <p className="text-xs text-slate-500">
                        Weekly lecture schedule for your assigned classes.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {WEEK_DAYS.map((day) => {
                      const active = selectedDay === day;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {day.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>

                  {dayTimetableSlots.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No timetable slots scheduled for {selectedDay}.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {dayTimetableSlots.map((slot) => (
                        <div
                          key={slot.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{slot.subject}</p>
                            <p className="text-xs text-slate-500">
                              {slot.className} · {slot.teacherName} · Room {slot.room}
                            </p>
                          </div>
                          <p className="font-mono tabular-nums text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5 shrink-0">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {slot.startTime} – {slot.endTime}
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* TAB 4: EXAMINATION RESULTS */}
            {activeTab === 'results' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Examination Results Entry
                    </h2>
                    <p className="text-xs text-slate-500">
                      Select an examination scheduled for your classes to enter or update student marks.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="teacher-exam-select"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Scheduled Examination
                    </label>
                    <select
                      id="teacher-exam-select"
                      value={selectedExamId}
                      onChange={(e) => {
                        setSelectedExamId(e.target.value);
                        setStatusBanner(null);
                      }}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                    >
                      {workspace.exams.length === 0 && (
                        <option value="">No examinations scheduled</option>
                      )}
                      {workspace.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title} — {ex.subject} · {ex.className} ({ex.examDate})
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedExam && (
                    <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        {selectedExam.examDate}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{selectedExam.timeSlot}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>Room {selectedExam.room}</span>
                    </div>
                  )}
                </div>

                {selectedExam && examStudents.length === 0 && (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">
                      No students enrolled for {selectedExam.className}
                    </p>
                  </div>
                )}

                {selectedExam && examStudents.length > 0 && (
                  <div className="space-y-3">
                    {examStudents.map((stu) => {
                      const draft = markDrafts[stu.id] ?? { obtained: '', total: '100' };
                      const obtainedNum = Number(draft.obtained);
                      const totalNum = Number(draft.total);
                      const hasValid =
                        draft.obtained.trim() !== '' &&
                        Number.isFinite(obtainedNum) &&
                        Number.isFinite(totalNum) &&
                        totalNum > 0 &&
                        obtainedNum >= 0 &&
                        obtainedNum <= totalNum;
                      const previewGrade = hasValid
                        ? computeExamGrade(obtainedNum, totalNum)
                        : '—';
                      const isSaving = savingStudentMarkId === stu.id;

                      return (
                        <div
                          key={stu.id}
                          className="rounded-xl bg-white border border-slate-200/85 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {stu.fullName}
                            </p>
                            <p className="text-xs text-slate-500">
                              <span className="font-mono tabular-nums text-slate-700">
                                {stu.rollNo}
                              </span>{' '}
                              · Grade{' '}
                              <span className="font-mono font-bold text-emerald-800">
                                {previewGrade}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={1000}
                              aria-label={`Obtained marks for ${stu.fullName}`}
                              placeholder="Obtained"
                              value={draft.obtained}
                              onChange={(e) =>
                                setMarkDrafts((prev) => ({
                                  ...prev,
                                  [stu.id]: { ...draft, obtained: e.target.value },
                                }))
                              }
                              className="w-24 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                            />
                            <span className="text-slate-400 font-mono text-sm">/</span>
                            <input
                              type="number"
                              min={1}
                              max={1000}
                              aria-label={`Total marks for ${stu.fullName}`}
                              placeholder="Total"
                              value={draft.total}
                              onChange={(e) =>
                                setMarkDrafts((prev) => ({
                                  ...prev,
                                  [stu.id]: { ...draft, total: e.target.value },
                                }))
                              }
                              className="w-20 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveStudentMark(stu.id)}
                              className="min-h-[44px] px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                            >
                              {isSaving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 5: CAMPUS NOTICES */}
            {activeTab === 'notices' && (
              <section className="space-y-4">
                {workspace.activeRelease && workspace.activeRelease.downloadUrl && (
                  <div className="rounded-xl bg-emerald-950 text-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-semibold text-emerald-300">
                        Android App Update · v{workspace.activeRelease.versionName} · {workspace.activeRelease.releaseDate}
                      </p>
                      <p className="text-sm font-semibold text-white">
                        {workspace.activeRelease.appName}
                      </p>
                      {workspace.activeRelease.updateAnnouncement && (
                        <p className="text-xs text-emerald-100/85 leading-relaxed">
                          {workspace.activeRelease.updateAnnouncement}
                        </p>
                      )}
                    </div>
                    <a
                      href={workspace.activeRelease.downloadUrl}
                      download={workspace.activeRelease.fileName || 'college-pro-mobile.apk'}
                      rel="noopener noreferrer"
                      onClick={() =>
                        void mobilePortalApi.recordMobileApkDownload(
                          workspace.activeRelease!.id,
                          'teacher',
                        )
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-white text-emerald-950 hover:bg-emerald-50 text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Download APK</span>
                    </a>
                  </div>
                )}

                {workspace.notices.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">No campus notices published</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Official circulars posted by the Campus Admin will appear here immediately.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {workspace.notices.map((notice) => (
                      <article
                        key={notice.id}
                        className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-2"
                      >
                        <p className="text-xs font-medium text-emerald-700">
                          {notice.category} · <span className="font-mono tabular-nums text-slate-500">{notice.publishedAt}</span>
                        </p>
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {notice.title}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{notice.summary}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar (Mobile / Tablet) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200/90 px-1 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setStatusBanner(null);
                }}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer transition-colors ${
                  active ? 'text-emerald-800 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] leading-none">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
