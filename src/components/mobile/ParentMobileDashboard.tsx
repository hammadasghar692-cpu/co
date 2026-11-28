import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  LogOut,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import {
  computeExamGrade,
  mobilePortalApi,
  type ParentMobileWorkspace,
} from '../../services/mobilePortalApi';
import type { MobileAccountRecord } from '../../types/campus';

type ParentTab = 'overview' | 'attendance' | 'fees' | 'results' | 'notices';

interface ParentMobileDashboardProps {
  account: MobileAccountRecord;
  onSignOut: () => Promise<void>;
}

const NAV_ITEMS: ReadonlyArray<{ id: ParentTab; label: string; shortLabel: string; icon: typeof UserCheck }> = [
  { id: 'overview', label: 'Child & Performance', shortLabel: 'Profile', icon: UserCheck },
  { id: 'attendance', label: 'Attendance', shortLabel: 'Attendance', icon: ClipboardCheck },
  { id: 'fees', label: 'Fee Vouchers', shortLabel: 'Fees', icon: CreditCard },
  { id: 'results', label: 'Exam Results', shortLabel: 'Results', icon: FileSpreadsheet },
  { id: 'notices', label: 'Campus Notices', shortLabel: 'Notices', icon: Bell },
];

function formatPkr(amount: number): string {
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function ParentMobileDashboard({ account, onSignOut }: ParentMobileDashboardProps) {
  const [activeTab, setActiveTab] = useState<ParentTab>('overview');
  const [workspace, setWorkspace] = useState<ParentMobileWorkspace | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await mobilePortalApi.loadParentWorkspace(account);
        setWorkspace(data);
        setSelectedChildId((prev) =>
          prev && data.children.some((c) => c.id === prev) ? prev : (data.children[0]?.id ?? ''),
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load linked student records from Cloud Firestore.',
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

  const activeChild = useMemo(() => {
    if (!workspace) return null;
    return workspace.children.find((c) => c.id === selectedChildId) ?? workspace.children[0] ?? null;
  }, [workspace, selectedChildId]);

  const childClass = useMemo(() => {
    if (!workspace || !activeChild) return null;
    return workspace.classes.find((c) => c.id === activeChild.classId) ?? null;
  }, [workspace, activeChild]);

  const childAttendance = useMemo(() => {
    if (!workspace || !activeChild) return [];
    return workspace.attendanceHistory.filter((a) => a.studentId === activeChild.id);
  }, [workspace, activeChild]);

  const attendanceMetrics = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    childAttendance.forEach((a) => {
      if (a.mark === 'Present') present += 1;
      else if (a.mark === 'Absent') absent += 1;
      else leave += 1;
    });
    const total = childAttendance.length;
    const rate = total > 0 ? Math.round((present / total) * 100) : null;
    return { present, absent, leave, total, rate };
  }, [childAttendance]);

  const childVouchers = useMemo(() => {
    if (!workspace || !activeChild) return [];
    return workspace.vouchers.filter((v) => v.studentId === activeChild.id);
  }, [workspace, activeChild]);

  const feeSummary = useMemo(() => {
    let totalBilled = 0;
    let totalPaid = 0;
    let totalPending = 0;
    childVouchers.forEach((v) => {
      totalBilled += v.amountPkr;
      if (v.status === 'Paid') totalPaid += v.amountPkr;
      else totalPending += v.amountPkr;
    });
    return { totalBilled, totalPaid, totalPending };
  }, [childVouchers]);

  const childExams = useMemo(() => {
    if (!workspace || !activeChild) return [];
    return workspace.exams.filter((e) => e.classId === activeChild.classId);
  }, [workspace, activeChild]);

  const childResults = useMemo(() => {
    if (!workspace || !activeChild) return [];
    const examMap = new Map(workspace.exams.map((e) => [e.id, e]));
    return workspace.examMarks
      .filter((m) => m.studentId === activeChild.id)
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
  }, [workspace, activeChild]);

  const academicPerformance = useMemo(() => {
    if (childResults.length === 0) {
      return { averagePct: null as number | null, overallGrade: '—', totalObtained: 0, totalMax: 0 };
    }
    const totalObtained = childResults.reduce((acc, r) => acc + r.obtainedMarks, 0);
    const totalMax = childResults.reduce((acc, r) => acc + r.totalMarks, 0);
    const averagePct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
    return {
      averagePct,
      overallGrade: computeExamGrade(totalObtained, totalMax),
      totalObtained,
      totalMax,
    };
  }, [childResults]);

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
                Parent · {account.displayName}
              </p>
            </div>
          </div>

          <nav aria-label="Parent dashboard navigation" className="hidden lg:flex items-center gap-1">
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
              aria-label="Refresh records"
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
        {/* Multi-child selector when more than 1 linked student */}
        {workspace && workspace.children.length > 1 && (
          <section className="rounded-xl bg-white border border-slate-200/85 p-3 flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-semibold text-slate-500 shrink-0 px-1">
              Linked Children:
            </span>
            {workspace.children.map((child) => {
              const active = child.id === activeChild?.id;
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedChildId(child.id)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {child.fullName} · {child.rollNo}
                </button>
              );
            })}
          </section>
        )}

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
              Loading your child&apos;s campus records...
            </p>
          </div>
        ) : !workspace || !activeChild ? (
          <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">No linked student profile found</p>
            <p className="mt-1 text-xs text-slate-500">
              Contact Superior Group of Colleges — Kabirwala administration to link your parent email to an enrolled student.
            </p>
          </div>
        ) : (
          <>
            {/* TAB 1: CHILD PROFILE + ACADEMIC PERFORMANCE */}
            {activeTab === 'overview' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-emerald-700">
                        Child Profile · Superior Group of Colleges Kabirwala
                      </p>
                      <h1 className="mt-1 font-display text-xl font-bold text-slate-900">
                        {activeChild.fullName}
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Father: {activeChild.fatherName} · Roll No{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-800">
                          {activeChild.rollNo}
                        </span>
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-semibold text-slate-800">
                        {activeChild.className} ({activeChild.section})
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {childClass
                          ? `${childClass.shift} Shift · Room ${childClass.room}`
                          : `Enrolled ${activeChild.enrolledDate}`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                    <div className="rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Attendance Rate</p>
                      <p className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-800">
                        {attendanceMetrics.rate !== null ? `${attendanceMetrics.rate}%` : '—'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {attendanceMetrics.present} / {attendanceMetrics.total} days present
                      </p>
                    </div>

                    <div className="rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Academic Average</p>
                      <p className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
                        {academicPerformance.averagePct !== null
                          ? `${academicPerformance.averagePct}%`
                          : '—'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Overall Grade: {academicPerformance.overallGrade}
                      </p>
                    </div>

                    <div className="rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Pending Fee Balance</p>
                      <p
                        className={`mt-1 font-mono tabular-nums text-xl font-bold ${
                          feeSummary.totalPending > 0 ? 'text-amber-700' : 'text-emerald-800'
                        }`}
                      >
                        {formatPkr(feeSummary.totalPending)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {childVouchers.length} voucher{childVouchers.length === 1 ? '' : 's'}
                      </p>
                    </div>

                    <div className="rounded-lg bg-[#F7FAF8] border border-slate-200/70 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Graded Exams</p>
                      <p className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
                        {childResults.length}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {childExams.length} scheduled
                      </p>
                    </div>
                  </div>
                </div>

                {/* Academic Performance Breakdown */}
                <div className="rounded-xl bg-white border border-slate-200/85 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Academic Performance
                      </h2>
                      <p className="text-xs text-slate-500">
                        Live subject-level performance computed from official examination marks.
                      </p>
                    </div>
                    <Award className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
                  </div>

                  {childResults.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No graded examination results have been published for {activeChild.fullName} yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {childResults.map((res) => (
                        <div key={res.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 truncate">
                              {res.subject} · {res.examTitle}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                              {res.obtainedMarks}/{res.totalMarks} ({res.percentage}%) · {res.grade}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-700 transition-all"
                              style={{ width: `${Math.min(100, Math.max(0, res.percentage))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* TAB 2: ATTENDANCE RECORDS */}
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

                {childAttendance.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">No attendance records yet</p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-white border border-slate-200/85 divide-y divide-slate-100">
                    {childAttendance.map((rec) => (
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

            {/* TAB 3: FEE VOUCHERS */}
            {activeTab === 'fees' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Total Billed</p>
                    <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                      {formatPkr(feeSummary.totalBilled)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Total Paid</p>
                    <p className="font-mono tabular-nums text-lg font-bold text-emerald-700">
                      {formatPkr(feeSummary.totalPaid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Outstanding Dues</p>
                    <p
                      className={`font-mono tabular-nums text-lg font-bold ${
                        feeSummary.totalPending > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatPkr(feeSummary.totalPending)}
                    </p>
                  </div>
                </div>

                {childVouchers.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-8 text-center">
                    <p className="text-sm font-semibold text-slate-800">No fee vouchers issued</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {childVouchers.map((voucher) => (
                      <article
                        key={voucher.id}
                        className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono tabular-nums text-xs font-semibold text-slate-500">
                              Challan #{voucher.challanNo}
                            </p>
                            <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                              {voucher.billingMonth}
                            </h3>
                          </div>
                          <p className="font-mono tabular-nums text-base font-bold text-slate-900">
                            {formatPkr(voucher.amountPkr)}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500">
                            Due <span className="font-mono tabular-nums text-slate-700">{voucher.dueDate}</span>
                            {voucher.paidAt ? ` · Paid ${voucher.paidAt}` : ''}
                          </span>
                          <span
                            className={`font-semibold inline-flex items-center gap-1 ${
                              voucher.status === 'Paid'
                                ? 'text-emerald-700'
                                : voucher.status === 'Overdue'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {voucher.status === 'Paid' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{voucher.status}</span>
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: EXAMINATION RESULTS */}
            {activeTab === 'results' && (
              <section className="space-y-4">
                <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-3">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Published Results
                  </h2>
                  {childResults.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No examination marks recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {childResults.map((res) => (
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

                {childExams.length > 0 && (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-4 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Examination Schedule
                    </h2>
                    <div className="divide-y divide-slate-100">
                      {childExams.map((ex) => (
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

            {/* TAB 5: CAMPUS NOTICES */}
            {activeTab === 'notices' && (
              <section className="space-y-4">
                {workspace.activeRelease && workspace.activeRelease.downloadUrl && (
                  <div className="rounded-xl bg-emerald-950 text-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-semibold text-emerald-300">
                        Android App Release · v{workspace.activeRelease.versionName} · {workspace.activeRelease.releaseDate}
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
                          'parent',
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
