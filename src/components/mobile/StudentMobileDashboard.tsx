import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  LogOut,
  RefreshCw,
  User,
} from 'lucide-react';
import {
  computeExamGrade,
  mobilePortalApi,
  WEEK_DAYS,
  type StudentMobileWorkspace,
} from '../../services/mobilePortalApi';
import type { DayOfWeek, MobileAccountRecord } from '../../types/campus';

type StudentTab = 'profile' | 'timetable' | 'attendance' | 'results' | 'notifications';

interface StudentMobileDashboardProps {
  account: MobileAccountRecord;
  onSignOut: () => Promise<void>;
}

const NAV_ITEMS: ReadonlyArray<{ id: StudentTab; label: string; shortLabel: string; icon: typeof User }> = [
  { id: 'profile', label: 'Profile & Fees', shortLabel: 'Profile', icon: User },
  { id: 'timetable', label: 'Class Timetable', shortLabel: 'Timetable', icon: CalendarClock },
  { id: 'attendance', label: 'Attendance', shortLabel: 'Attendance', icon: ClipboardCheck },
  { id: 'results', label: 'Exam Results', shortLabel: 'Results', icon: FileSpreadsheet },
  { id: 'notifications', label: 'Notifications', shortLabel: 'Notices', icon: Bell },
];

function formatPkr(amount: number): string {
  return `PKR ${amount.toLocaleString('en-PK')}`;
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

export function StudentMobileDashboard({ account, onSignOut }: StudentMobileDashboardProps) {
  const [activeTab, setActiveTab] = useState<StudentTab>('profile');
  const [workspace, setWorkspace] = useState<StudentMobileWorkspace | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getDefaultDay);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await mobilePortalApi.loadStudentWorkspace(account);
        setWorkspace(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load your student records from Cloud Firestore.',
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

  const attendanceMetrics = useMemo(() => {
    if (!workspace) return { present: 0, absent: 0, leave: 0, total: 0, rate: null as number | null };
    let present = 0;
    let absent = 0;
    let leave = 0;
    workspace.attendanceHistory.forEach((a) => {
      if (a.mark === 'Present') present += 1;
      else if (a.mark === 'Absent') absent += 1;
      else leave += 1;
    });
    const total = workspace.attendanceHistory.length;
    return { present, absent, leave, total, rate: total > 0 ? Math.round((present / total) * 100) : null };
  }, [workspace]);

  const feeSummary = useMemo(() => {
    if (!workspace) return { totalBilled: 0, totalPaid: 0, totalPending: 0 };
    let totalBilled = 0;
    let totalPaid = 0;
    let totalPending = 0;
    workspace.vouchers.forEach((v) => {
      totalBilled += v.amountPkr;
      if (v.status === 'Paid') totalPaid += v.amountPkr;
      else totalPending += v.amountPkr;
    });
    return { totalBilled, totalPaid, totalPending };
  }, [workspace]);

  const studentResults = useMemo(() => {
    if (!workspace) return [];
    const examMap = new Map(workspace.exams.map((e) => [e.id, e]));
    return workspace.examMarks
      .map((m) => {
        const exam = examMap.get(m.examId);
        const pct = m.totalMarks > 0 ? Math.round((m.obtainedMarks / m.totalMarks) * 100) : 0;
        return {
          ...m,
          examTitle: exam?.title ?? 'Campus Examination',
          subject: exam?.subject ?? 'Subject',
          examDate: exam?.examDate ?? '',
          percentage: pct,
        };
      })
      .sort((a, b) => b.examDate.localeCompare(a.examDate));
  }, [workspace]);

  const overallResult = useMemo(() => {
    if (studentResults.length === 0) return { averagePct: null as number | null, grade: '—' };
    const obtained = studentResults.reduce((sum, r) => sum + r.obtainedMarks, 0);
    const max = studentResults.reduce((sum, r) => sum + r.totalMarks, 0);
    return {
      averagePct: max > 0 ? Math.round((obtained / max) * 100) : 0,
      grade: computeExamGrade(obtained, max),
    };
  }, [studentResults]);

  const daySlots = useMemo(() => {
    if (!workspace) return [];
    return workspace.timetables.filter((slot) => slot.dayOfWeek === selectedDay);
  }, [workspace, selectedDay]);

  const studentName = workspace?.student?.fullName || account.displayName;

  return (
    <div className="min-h-screen bg-[#F2F6F3] text-slate-900 flex flex-col">
      {/* Header */}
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
                Student · {studentName}
              </p>
            </div>
          </div>

          <nav aria-label="Student dashboard navigation" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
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
              aria-label="Refresh student data"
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

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-4 pb-24 lg:py-6 space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-white border border-slate-200/85 p-12 flex flex-col items-center justify-center text-center">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading your student portal...
            </p>
          </div>
        ) : !workspace || !workspace.student ? (
          <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">Student profile not linked</p>
            <p className="mt-1 text-xs text-slate-500">
              Ask the campus administrator to verify your student enrollment and mobile account mapping.
            </p>
          </div>
        ) : (
          <>
            {/* TAB 1: PERSONAL PROFILE + FEE STATUS */}
            {activeTab === 'profile' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-emerald-700">
                        Personal Profile · Superior Group of Colleges Kabirwala
                      </p>
                      <h1 className="mt-1 font-display text-xl font-bold text-slate-900">
                        {workspace.student.fullName}
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        S/D of {workspace.student.fatherName} · Roll No{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-800">
                          {workspace.student.rollNo}
                        </span>
                      </p>
                    </div>
                    <div className="text-left sm:text-right text-xs">
                      <p className="font-semibold text-slate-800">
                        {workspace.student.className} ({workspace.student.section})
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {workspace.classRecord
                          ? `${workspace.classRecord.shift} Shift · Room ${workspace.classRecord.room}`
                          : `Enrolled ${workspace.student.enrolledDate}`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
                    <div>
                      <p className="text-slate-400">Registered Contact</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                        {workspace.student.phone}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Enrollment Date</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                        {workspace.student.enrolledDate}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Mobile Login Email</p>
                      <p className="font-semibold text-slate-800 mt-0.5 truncate">{account.email}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                    <div className="rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Attendance</p>
                      <p className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-800">
                        {attendanceMetrics.rate !== null ? `${attendanceMetrics.rate}%` : '—'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Exam Average</p>
                      <p className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
                        {overallResult.averagePct !== null
                          ? `${overallResult.averagePct}% (${overallResult.grade})`
                          : '—'}
                      </p>
                    </div>
                    <div className="col-span-2 lg:col-span-1 rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Fee Status</p>
                      <p
                        className={`mt-1 font-mono tabular-nums text-xl font-bold ${
                          feeSummary.totalPending > 0 ? 'text-amber-700' : 'text-emerald-800'
                        }`}
                      >
                        {feeSummary.totalPending > 0
                          ? formatPkr(feeSummary.totalPending)
                          : workspace.student.feeStatus}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Fee Status Ledger */}
                <div className="rounded-xl bg-white border border-slate-200/85 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Fee Status & Vouchers
                      </h2>
                      <p className="text-xs text-slate-500">
                        Paid: <span className="font-mono tabular-nums text-emerald-700 font-semibold">{formatPkr(feeSummary.totalPaid)}</span> · Pending:{' '}
                        <span className="font-mono tabular-nums text-amber-700 font-semibold">{formatPkr(feeSummary.totalPending)}</span>
                      </p>
                    </div>
                  </div>

                  {workspace.vouchers.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No fee challans issued for your account yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {workspace.vouchers.map((v) => (
                        <div
                          key={v.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {v.billingMonth} · <span className="font-mono text-xs text-slate-500">#{v.challanNo}</span>
                            </p>
                            <p className="text-xs text-slate-500">
                              Due <span className="font-mono tabular-nums">{v.dueDate}</span>
                              {v.paidAt ? ` · Paid ${v.paidAt}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center sm:flex-col sm:items-end justify-between gap-1">
                            <p className="font-mono tabular-nums text-sm font-bold text-slate-900">
                              {formatPkr(v.amountPkr)}
                            </p>
                            <span
                              className={`text-xs font-semibold inline-flex items-center gap-1 ${
                                v.status === 'Paid'
                                  ? 'text-emerald-700'
                                  : v.status === 'Overdue'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {v.status === 'Paid' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{v.status}</span>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* TAB 2: CLASS TIMETABLE */}
            {activeTab === 'timetable' && (
              <section className="rounded-xl bg-white border border-slate-200/85 p-4 sm:p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Class Timetable · {workspace.student.className} ({workspace.student.section})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Select a day from Monday to Saturday to view scheduled lectures and rooms.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {WEEK_DAYS.map((day) => {
                    const active = selectedDay === day;
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                {daySlots.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No lectures scheduled for {selectedDay}.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {daySlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-900">{slot.subject}</p>
                          <p className="text-xs text-slate-500">
                            {slot.teacherName} · Room {slot.room}
                          </p>
                        </div>
                        <p className="font-mono tabular-nums text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {slot.startTime} – {slot.endTime}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: ATTENDANCE */}
            {activeTab === 'attendance' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Attendance %</p>
                    <p className="font-mono tabular-nums text-xl font-bold text-emerald-800">
                      {attendanceMetrics.rate !== null ? `${attendanceMetrics.rate}%` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Present</p>
                    <p className="font-mono tabular-nums text-xl font-bold text-slate-900">
                      {attendanceMetrics.present}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Absent</p>
                    <p className="font-mono tabular-nums text-xl font-bold text-red-700">
                      {attendanceMetrics.absent}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Leave</p>
                    <p className="font-mono tabular-nums text-xl font-bold text-amber-700">
                      {attendanceMetrics.leave}
                    </p>
                  </div>
                </div>

                {workspace.attendanceHistory.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">No attendance marked yet</p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-white border border-slate-200/85 divide-y divide-slate-100">
                    {workspace.attendanceHistory.map((rec) => (
                      <div
                        key={rec.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                            {rec.date}
                          </p>
                          <p className="text-xs text-slate-500">
                            {rec.className} ({rec.section})
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                            rec.mark === 'Present'
                              ? 'text-emerald-700'
                              : rec.mark === 'Absent'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {rec.mark === 'Present' ? (
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          ) : rec.mark === 'Absent' ? (
                            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Clock className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>{rec.mark}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: EXAMINATION RESULTS */}
            {activeTab === 'results' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Examination Results
                    </h2>
                    {overallResult.averagePct !== null && (
                      <span className="font-mono tabular-nums text-xs font-bold text-emerald-800">
                        Avg {overallResult.averagePct}% · Grade {overallResult.grade}
                      </span>
                    )}
                  </div>

                  {studentResults.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No examination marks have been published yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {studentResults.map((res) => (
                        <div
                          key={res.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {res.subject}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {res.examTitle}
                              {res.examDate ? ` · ${res.examDate}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono tabular-nums text-sm font-bold text-slate-900">
                              {res.obtainedMarks} / {res.totalMarks}
                            </p>
                            <p className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                              {res.percentage}% · Grade {res.grade}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {workspace.exams.length > 0 && (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Scheduled Examinations
                    </h2>
                    <div className="divide-y divide-slate-100">
                      {workspace.exams.map((ex) => (
                        <div
                          key={ex.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {ex.subject} · {ex.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              Room {ex.room} · Invigilator {ex.invigilator}
                            </p>
                          </div>
                          <p className="font-mono tabular-nums text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {ex.examDate} · {ex.timeSlot}
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* TAB 5: NOTIFICATIONS (Campus Notices + App Update Announcements) */}
            {activeTab === 'notifications' && (
              <section className="space-y-4">
                {workspace.activeRelease && workspace.activeRelease.downloadUrl && (
                  <div className="rounded-xl bg-emerald-950 text-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-semibold text-emerald-300">
                        App Update Notification · v{workspace.activeRelease.versionName} · {workspace.activeRelease.releaseDate}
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
                          'student',
                        )
                      }
                      className="min-h-[44px] px-4 rounded-xl bg-white text-emerald-950 hover:bg-emerald-50 text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Download Latest APK</span>
                    </a>
                  </div>
                )}

                {workspace.notices.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">No notifications yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Campus announcements and exam updates will appear here.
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

      {/* Mobile Bottom Nav */}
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
                onClick={() => setActiveTab(item.id)}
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
