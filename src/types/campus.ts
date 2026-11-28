export type FeeStatus = 'Paid' | 'Pending' | 'Overdue';
export type AttendanceMark = 'Present' | 'Absent' | 'Leave';
export type NoticeCategory = 'Academic' | 'Examination' | 'Administration' | 'Fee Desk';
export type ClassShift = 'Morning' | 'Evening';

export interface ClassRecord {
  id: string;
  code: string;
  name: string;
  section: string;
  shift: ClassShift;
  room: string;
  createdAt: string;
}

export interface TeacherRecord {
  id: string;
  employeeId: string;
  fullName: string;
  subject: string;
  qualification: string;
  phone: string;
  classIds: string[];
  createdAt: string;
}

export interface StudentRecord {
  id: string;
  rollNo: string;
  fullName: string;
  fatherName: string;
  classId: string;
  className: string;
  section: string;
  phone: string;
  feeStatus: FeeStatus;
  enrolledDate: string;
}

export interface FeeVoucherRecord {
  id: string;
  challanNo: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  className: string;
  billingMonth: string;
  amountPkr: number;
  dueDate: string;
  status: FeeStatus;
  paidAt: string | null;
}

export interface AttendanceEntry {
  studentId: string;
  rollNo: string;
  fullName: string;
  classId: string;
  className: string;
  section: string;
  mark: AttendanceMark;
}

export interface AttendanceSheetResponse {
  date: string;
  entries: AttendanceEntry[];
}

export interface ExamScheduleRecord {
  id: string;
  title: string;
  classId: string;
  className: string;
  subject: string;
  examDate: string;
  timeSlot: string;
  room: string;
  invigilator: string;
}

export interface CampusNoticeRecord {
  id: string;
  title: string;
  category: NoticeCategory;
  publishedAt: string;
  summary: string;
}

export interface CampusOverviewResponse {
  campus: {
    college: string;
    campusName: string;
    academicSession: string;
  };
  metrics: {
    totalClasses: number;
    totalTeachers: number;
    totalStudents: number;
    totalCollectedPkr: number;
    totalBilledPkr: number;
    collectionRate: number;
    todayAttendanceRate: number;
    pendingVouchers: number;
  };
  classBreakdown: Array<{
    classId: string;
    className: string;
    studentCount: number;
    teacherCount: number;
  }>;
  recentVouchers: FeeVoucherRecord[];
  upcomingExams: ExamScheduleRecord[];
  recentNotices: CampusNoticeRecord[];
}

export interface SubjectRecord {
  id: string;
  code: string;
  name: string;
  classId: string;
  teacherId?: string;
}

export interface FeeTransactionRecord {
  id: string;
  voucherId: string;
  studentId: string;
  challanNo: string;
  amountPkr: number;
  paidDate: string;
  recordedBy: string;
}

export interface ExamMarkRecord {
  id: string;
  examId: string;
  studentId: string;
  obtainedMarks: number;
  totalMarks: number;
  grade: string;
}

export interface ParentAccountRecord {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  studentIds: string[];
}

export type MobileAppDownloadChannel = 'Admin Portal' | 'Teacher' | 'Parent' | 'Student';
export type MobileAppAudience = 'Teachers & Parents' | 'Teachers, Parents & Students';

export interface MobileAppReleaseRecord {
  id: string;
  appName: string;
  audience: MobileAppAudience;
  versionName: string;
  versionCode: number;
  releaseDate: string;
  downloadUrl: string;
  storagePath: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  minAndroidVersion: string;
  updateAnnouncement: string;
  installationInstructions: string;
  isActive: boolean;
  downloadCount: number;
  lastDownloadedAt: string | null;
  createdAt: string;
}

export interface MobileAppDownloadRecord {
  id: string;
  releaseId: string;
  versionName: string;
  channel: MobileAppDownloadChannel;
  downloadedDate: string;
  recordedBy: string;
  createdAt: string;
}

export type MobileUserRole = 'teacher' | 'parent' | 'student';

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export interface MobileAccountRecord {
  email: string;
  role: MobileUserRole;
  displayName: string;
  entityId: string;
  classIds: string[];
  studentIds: string[];
  active: boolean;
  createdAt: string;
}

export interface ClassTimetableRecord {
  id: string;
  classId: string;
  className: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}

export interface AttendanceHistoryRecord {
  id: string;
  date: string;
  studentId: string;
  rollNo: string;
  fullName: string;
  classId: string;
  className: string;
  section: string;
  mark: AttendanceMark;
}

