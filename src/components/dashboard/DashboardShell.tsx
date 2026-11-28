import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CreditCard,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Smartphone,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError, type AdminSession } from '../../types/auth';
import type {
  AttendanceSheetResponse,
  CampusNoticeRecord,
  CampusOverviewResponse,
  ClassRecord,
  ExamScheduleRecord,
  FeeVoucherRecord,
  StudentRecord,
  TeacherRecord,
} from '../../types/campus';
import { AttendanceSection } from './AttendanceSection';
import { ClassesSection } from './ClassesSection';
import { ExamsSection } from './ExamsSection';
import { FeesSection } from './FeesSection';
import { MobileAccessSection } from './MobileAccessSection';
import { MobileAppSection } from './MobileAppSection';
import { NoticesSection } from './NoticesSection';
import { OverviewSection, type DashboardTab } from './OverviewSection';
import { StudentsSection } from './StudentsSection';
import { TeachersSection } from './TeachersSection';
import { TimetableSection } from './TimetableSection';

interface DashboardShellProps {
  session: AdminSession;
  authToken: string;
  onSignOut: () => Promise<void>;
  onSessionExpired: () => void;
}

const NAV_ITEMS: Array<{
  id: DashboardTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'classes', label: 'Classes', icon: BookOpen },
  { id: 'teachers', label: 'Teachers', icon: Users },
  { id: 'students', label: 'Students', icon: GraduationCap },
  { id: 'fees', label: 'Fee Ledger', icon: CreditCard },
  { id: 'attendance', label: 'Daily Attendance', icon: UserCheck },
  { id: 'exams', label: 'Examinations', icon: CalendarDays },
  { id: 'timetables', label: 'Class Timetables', icon: CalendarClock },
  { id: 'notices', label: 'Campus Notices', icon: Bell },
  { id: 'mobile-access', label: 'Mobile Access', icon: KeyRound },
  { id: 'mobile-app', label: 'Mobile App Management', icon: Smartphone },
];

export function DashboardShell({
  session,
  authToken,
  onSignOut,
  onSessionExpired,
}: DashboardShellProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [overview, setOverview] = useState<CampusOverviewResponse | null>(null);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [vouchers, setVouchers] = useState<FeeVoucherRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceSheetResponse | null>(null);
  const [exams, setExams] = useState<ExamScheduleRecord[]>([]);
  const [notices, setNotices] = useState<CampusNoticeRecord[]>([]);

  const loadAllCampusData = useCallback(async () => {
    setLoadError(null);
    try {
      const bundle = await campusApi.getWorkspaceBundle(authToken);
      setOverview(bundle.overview);
      setClasses(bundle.classes);
      setTeachers(bundle.teachers);
      setStudents(bundle.students);
      setVouchers(bundle.vouchers);
      setAttendance(bundle.attendance);
      setExams(bundle.exams);
      setNotices(bundle.notices);
    } catch (err) {
      if (err instanceof AuthApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      let message = 'Unable to load campus records from the database.';
      if (err instanceof AuthApiError) {
        message = err.message;
      } else if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed?.error) {
            message = parsed.error.toLowerCase().includes('permission')
              ? 'Your Google account is not authorized as a campus administrator. Please sign out and sign in with the authorized administrator account.'
              : parsed.error;
          }
        } catch {
          message = err.message;
        }
      }
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, [authToken, onSessionExpired]);

  useEffect(() => {
    void loadAllCampusData();
  }, [loadAllCampusData]);

  const handleSignOutClick = async () => {
    setIsSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#053b29] via-[#043223] to-[#03261a] text-white select-none">
      <div>
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-900 shadow-[0_4px_12px_rgba(0,0,0,0.28)]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2.5L3.5 6.8V12.4C3.5 17.3 7.1 21.1 12 22.5C16.9 21.1 20.5 17.3 20.5 12.4V6.8L12 2.5Z"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.2 11.4L12 9.4L15.8 11.4L12 13.4L8.2 11.4Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold tracking-[0.06em] text-white truncate">
                COLLEGE PRO
              </p>
              <p className="text-[11px] text-emerald-200/85 truncate">
                Superior Group · Kabirwala
              </p>
            </div>
          </div>
        </div>

        <nav aria-label="Campus management modules" className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-emerald-950 font-semibold shadow-[0_4px_12px_rgba(2,32,20,0.28)]'
                    : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-emerald-700' : 'text-emerald-200/80'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="px-2">
          <p className="text-xs font-semibold text-white truncate">{session.displayName}</p>
          <p className="text-[11px] text-emerald-200/75 truncate">
            {session.username} · Kabirwala
          </p>
        </div>
        <button
          type="button"
          disabled={isSigningOut}
          onClick={() => void handleSignOutClick()}
          className="w-full h-10 rounded-xl border border-white/15 bg-white/8 hover:bg-white/15 px-3 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
        >
          {isSigningOut ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Signing Out...</span>
            </>
          ) : (
            <>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#F2F6F3] flex">
      <aside className="hidden lg:block w-[260px] shrink-0 border-r border-emerald-950/15">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[260px] max-w-[82vw] h-full shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="absolute right-3 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              {renderSidebarContent()}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-emerald-950/10 bg-white/95 backdrop-blur-xs px-5 lg:px-8 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-950/10 text-slate-700 hover:bg-emerald-50 cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap shrink-0">
                Superior Group of Colleges · Kabirwala
              </span>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                /
              </span>
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative hidden md:block w-60">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Quick filter directory..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-[#F8FAF9] pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadAllCampusData()}
              aria-label="Refresh campus data"
              className="h-9 rounded-lg border border-emerald-950/12 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1320px] w-full mx-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-700" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-600">
                Loading Kabirwala Campus workspace...
              </p>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="max-w-md mx-auto my-16 rounded-2xl border border-red-200 bg-white p-6 text-center space-y-4"
            >
              <AlertCircle className="h-7 w-7 text-red-600 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-red-800">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadAllCampusData()}
                className="btn-emerald-3d h-10 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
              >
                Retry Loading Workspace
              </button>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeTab === 'overview' && overview && (
                  <OverviewSection overview={overview} onNavigate={setActiveTab} />
                )}
                {activeTab === 'classes' && (
                  <ClassesSection
                    token={authToken}
                    classes={classes}
                    teachers={teachers}
                    students={students}
                    globalQuery={globalQuery}
                    onDataChanged={loadAllCampusData}
                  />
                )}
                {activeTab === 'teachers' && (
                  <TeachersSection
                    token={authToken}
                    teachers={teachers}
                    classes={classes}
                    globalQuery={globalQuery}
                    onDataChanged={loadAllCampusData}
                    onGoToClasses={() => setActiveTab('classes')}
                  />
                )}
                {activeTab === 'students' && (
                  <StudentsSection
                    token={authToken}
                    students={students}
                    classes={classes}
                    globalQuery={globalQuery}
                    onDataChanged={loadAllCampusData}
                    onGoToClasses={() => setActiveTab('classes')}
                  />
                )}
                {activeTab === 'fees' && (
                  <FeesSection
                    token={authToken}
                    vouchers={vouchers}
                    globalQuery={globalQuery}
                    onDataChanged={loadAllCampusData}
                    onGoToStudents={() => setActiveTab('students')}
                  />
                )}
                {activeTab === 'attendance' && attendance && (
                  <AttendanceSection
                    token={authToken}
                    sheet={attendance}
                    classes={classes}
                    onDataChanged={loadAllCampusData}
                    onGoToStudents={() => setActiveTab('students')}
                  />
                )}
                {activeTab === 'exams' && (
                  <ExamsSection
                    token={authToken}
                    exams={exams}
                    classes={classes}
                    teachers={teachers}
                    students={students}
                    onDataChanged={loadAllCampusData}
                    onGoToClasses={() => setActiveTab('classes')}
                  />
                )}
                {activeTab === 'timetables' && (
                  <TimetableSection
                    classes={classes}
                    teachers={teachers}
                    onGoToClasses={() => setActiveTab('classes')}
                  />
                )}
                {activeTab === 'notices' && (
                  <NoticesSection
                    token={authToken}
                    notices={notices}
                    onDataChanged={loadAllCampusData}
                  />
                )}
                {activeTab === 'mobile-access' && (
                  <MobileAccessSection
                    classes={classes}
                    teachers={teachers}
                    students={students}
                  />
                )}
                {activeTab === 'mobile-app' && <MobileAppSection />}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
    </div>
  );
}
