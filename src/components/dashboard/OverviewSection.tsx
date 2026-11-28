import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  Users,
} from 'lucide-react';
import type { CampusOverviewResponse } from '../../types/campus';

export type DashboardTab =
  | 'overview'
  | 'classes'
  | 'teachers'
  | 'students'
  | 'fees'
  | 'attendance'
  | 'exams'
  | 'timetables'
  | 'notices'
  | 'mobile-access'
  | 'mobile-app';

interface OverviewSectionProps {
  overview: CampusOverviewResponse;
  onNavigate: (tab: DashboardTab) => void;
}

function formatPkr(amount: number): string {
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function OverviewSection({ overview, onNavigate }: OverviewSectionProps) {
  const { metrics, classBreakdown, recentVouchers, upcomingExams, recentNotices } = overview;

  return (
    <div className="space-y-6">
      {/* Executive 4-Column KPI Strip */}
      <section
        aria-label="Key campus metrics"
        className="rounded-2xl border border-emerald-950/10 bg-white grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-emerald-950/8"
      >
        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Classes</span>
            <BookOpen className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {metrics.totalClasses}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('classes')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <span>Manage Classes</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Teachers</span>
            <Users className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {metrics.totalTeachers}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('teachers')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <span>Add / Assign Teachers</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Enrolled Students</span>
            <GraduationCap className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {metrics.totalStudents}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <span>Manage Students</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Fee Collected</span>
            <CreditCard className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatPkr(metrics.totalCollectedPkr)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {metrics.collectionRate}% collected · {metrics.pendingVouchers} pending
          </p>
        </div>
      </section>

      {/* Main Split: Classes Summary & Recent Fee Challans */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-5 rounded-2xl border border-emerald-950/10 bg-white flex flex-col">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-emerald-950/8">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Campus Classes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Teachers and students per class
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              Open Classes
            </button>
          </div>

          {classBreakdown.length === 0 ? (
            <div className="p-8 text-center my-auto space-y-3">
              <p className="text-sm font-medium text-slate-700">No classes created yet</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                Start by creating classes for Kabirwala Campus, then add teachers and
                assign classes to them.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('classes')}
                className="btn-emerald-3d h-9 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Create First Class
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-emerald-950/6">
              {classBreakdown.map((item) => (
                <li
                  key={item.classId}
                  className="px-6 py-3.5 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="font-semibold text-slate-900 truncate">
                    {item.className}
                  </span>
                  <span className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap shrink-0">
                    {item.teacherCount}T · {item.studentCount}S
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="xl:col-span-7 rounded-2xl border border-emerald-950/10 bg-white flex flex-col">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-emerald-950/8">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Recent Fee Challans
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Generated automatically when students are added
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Fee Ledger</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentVouchers.length === 0 ? (
            <div className="p-8 text-center my-auto space-y-2">
              <p className="text-sm font-medium text-slate-700">No fee records yet</p>
              <p className="text-xs text-slate-500">
                Fee challans will appear here as soon as the Administrator enrolls students.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-emerald-950/8 text-xs font-semibold text-slate-500 bg-[#FAFCFB]">
                    <th className="py-3 pl-6 pr-3">Challan</th>
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 pl-3 pr-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/6 text-sm">
                  {recentVouchers.map((voucher) => (
                    <tr key={voucher.id} className="hover:bg-emerald-50/35 transition-colors">
                      <td className="py-3 pl-6 pr-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {voucher.challanNo}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-900">{voucher.studentName}</p>
                        <p className="text-xs text-slate-500">{voucher.className}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatPkr(voucher.amountPkr)}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            voucher.status === 'Paid'
                              ? 'text-emerald-700'
                              : voucher.status === 'Overdue'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {voucher.status === 'Paid' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : voucher.status === 'Overdue' ? (
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{voucher.status}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Upcoming Examinations + Notices */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 rounded-2xl border border-emerald-950/10 bg-white">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-emerald-950/8">
            <h2 className="font-display text-base font-bold text-slate-900">
              Upcoming Examinations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('exams')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              Manage Exams
            </button>
          </div>

          {upcomingExams.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No examinations scheduled yet.
            </p>
          ) : (
            <ul className="divide-y divide-emerald-950/6">
              {upcomingExams.map((exam) => (
                <li
                  key={exam.id}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{exam.subject}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {exam.className} · {exam.room} · {exam.invigilator}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-emerald-800 font-mono tabular-nums whitespace-nowrap shrink-0">
                    <Calendar className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>{exam.examDate}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="xl:col-span-5 rounded-2xl border border-emerald-950/10 bg-white">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-emerald-950/8">
            <h2 className="font-display text-base font-bold text-slate-900">
              Campus Notices
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notices')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              All Notices
            </button>
          </div>

          {recentNotices.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No campus notices published yet.
            </p>
          ) : (
            <ul className="divide-y divide-emerald-950/6">
              {recentNotices.map((notice) => (
                <li key={notice.id} className="px-6 py-4 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-emerald-800">{notice.category}</span>
                    <span className="font-mono tabular-nums">{notice.publishedAt}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{notice.title}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
