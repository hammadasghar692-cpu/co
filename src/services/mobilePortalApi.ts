import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type WriteBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AuthApiError } from '../types/auth';
import type {
  AttendanceHistoryRecord,
  AttendanceMark,
  CampusNoticeRecord,
  ClassRecord,
  ClassTimetableRecord,
  DayOfWeek,
  ExamMarkRecord,
  ExamScheduleRecord,
  FeeStatus,
  FeeVoucherRecord,
  MobileAccountRecord,
  MobileAppAudience,
  MobileAppDownloadChannel,
  MobileAppReleaseRecord,
  MobileUserRole,
  NoticeCategory,
  StudentRecord,
  TeacherRecord,
} from '../types/campus';

const BOOTSTRAPPED_ADMIN_EMAIL = 'hammadasghar692@gmail.com';
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const ALLOWED_ROLES: readonly MobileUserRole[] = ['teacher', 'parent', 'student'];
export const WEEK_DAYS: readonly DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const ALLOWED_MARKS: readonly AttendanceMark[] = ['Present', 'Absent', 'Leave'];
const ALLOWED_NOTICE_CATEGORIES: readonly NoticeCategory[] = [
  'Academic',
  'Examination',
  'Administration',
  'Fee Desk',
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function cleanText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 120);
}

export function computeExamGrade(obtainedMarks: number, totalMarks: number): string {
  if (!Number.isFinite(obtainedMarks) || !Number.isFinite(totalMarks) || totalMarks <= 0) {
    return 'F';
  }
  const pct = (obtainedMarks / totalMarks) * 100;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

function isBootstrappedAdminUser(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL,
  );
}

function requireVerifiedUser(): { uid: string; email: string } {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new AuthApiError(
      'Verified Google authentication is required to access campus records.',
      401,
      'FIREBASE_AUTH_REQUIRED',
    );
  }
  return { uid: user.uid, email: normalizeEmail(user.email) };
}

function adminScopedQuery(collectionName: string): Query<DocumentData> {
  const { uid } = requireVerifiedUser();
  const colRef = collection(db, collectionName);
  if (isBootstrappedAdminUser()) {
    return colRef;
  }
  return query(colRef, where('createdBy', '==', uid));
}

function sameStringSet(existingVal: unknown, nextList: string[]): boolean {
  const current = Array.isArray(existingVal) ? existingVal.map(String) : [];
  if (current.length !== nextList.length) return false;
  const setA = new Set(current);
  for (const item of nextList) {
    if (!setA.has(item)) return false;
  }
  return true;
}

async function commitBatchedOps(ops: Array<(batch: WriteBatch) => void>): Promise<void> {
  const CHUNK_SIZE = 380;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const apply of chunk) {
      apply(batch);
    }
    await batch.commit();
  }
}

function mapMobileAccountDoc(id: string, data: DocumentData): MobileAccountRecord {
  const role: MobileUserRole = ALLOWED_ROLES.includes(data.role)
    ? (data.role as MobileUserRole)
    : 'student';
  return {
    email: normalizeEmail(String(data.email ?? id)),
    role,
    displayName: String(data.displayName ?? ''),
    entityId: String(data.entityId ?? ''),
    classIds: Array.isArray(data.classIds) ? data.classIds.map(String) : [],
    studentIds: Array.isArray(data.studentIds) ? data.studentIds.map(String) : [],
    active: Boolean(data.active),
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapTimetableDoc(id: string, data: DocumentData): ClassTimetableRecord {
  const dayOfWeek: DayOfWeek = WEEK_DAYS.includes(data.dayOfWeek)
    ? (data.dayOfWeek as DayOfWeek)
    : 'Monday';
  return {
    id,
    classId: String(data.classId ?? ''),
    className: String(data.className ?? ''),
    dayOfWeek,
    startTime: String(data.startTime ?? ''),
    endTime: String(data.endTime ?? ''),
    subject: String(data.subject ?? ''),
    teacherName: String(data.teacherName ?? ''),
    room: String(data.room ?? ''),
  };
}

function mapClassDoc(id: string, data: DocumentData): ClassRecord {
  return {
    id,
    code: String(data.code ?? ''),
    name: String(data.name ?? ''),
    section: String(data.section ?? ''),
    shift: data.shift === 'Evening' ? 'Evening' : 'Morning',
    room: String(data.room ?? ''),
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapTeacherDoc(id: string, data: DocumentData): TeacherRecord {
  return {
    id,
    employeeId: String(data.employeeId ?? ''),
    fullName: String(data.fullName ?? ''),
    subject: String(data.subject ?? ''),
    qualification: String(data.qualification ?? ''),
    phone: String(data.phone ?? ''),
    classIds: Array.isArray(data.classIds) ? data.classIds.map(String) : [],
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapStudentDoc(id: string, data: DocumentData): StudentRecord {
  const feeStatus: FeeStatus =
    data.feeStatus === 'Paid' || data.feeStatus === 'Overdue' ? data.feeStatus : 'Pending';
  return {
    id,
    rollNo: String(data.rollNo ?? ''),
    fullName: String(data.fullName ?? ''),
    fatherName: String(data.fatherName ?? ''),
    classId: String(data.classId ?? ''),
    className: String(data.className ?? ''),
    section: String(data.section ?? ''),
    phone: String(data.phone ?? ''),
    feeStatus,
    enrolledDate: String(data.enrolledDate ?? todayIso()),
  };
}

function mapVoucherDoc(id: string, data: DocumentData): FeeVoucherRecord {
  const status: FeeStatus =
    data.status === 'Paid' || data.status === 'Overdue' ? data.status : 'Pending';
  return {
    id,
    challanNo: String(data.challanNo ?? ''),
    studentId: String(data.studentId ?? ''),
    studentName: String(data.studentName ?? ''),
    rollNo: String(data.rollNo ?? ''),
    className: String(data.className ?? ''),
    billingMonth: String(data.billingMonth ?? ''),
    amountPkr: Number(data.amountPkr ?? 0),
    dueDate: String(data.dueDate ?? todayIso()),
    status,
    paidAt: typeof data.paidAt === 'string' ? data.paidAt : null,
  };
}

function mapAttendanceDoc(id: string, data: DocumentData): AttendanceHistoryRecord {
  const mark: AttendanceMark = ALLOWED_MARKS.includes(data.mark)
    ? (data.mark as AttendanceMark)
    : 'Present';
  return {
    id,
    date: String(data.date ?? todayIso()),
    studentId: String(data.studentId ?? ''),
    rollNo: String(data.rollNo ?? ''),
    fullName: String(data.fullName ?? ''),
    classId: String(data.classId ?? ''),
    className: String(data.className ?? ''),
    section: String(data.section ?? ''),
    mark,
  };
}

function mapExamDoc(id: string, data: DocumentData): ExamScheduleRecord {
  return {
    id,
    title: String(data.title ?? ''),
    classId: String(data.classId ?? ''),
    className: String(data.className ?? ''),
    subject: String(data.subject ?? ''),
    examDate: String(data.examDate ?? ''),
    timeSlot: String(data.timeSlot ?? ''),
    room: String(data.room ?? ''),
    invigilator: String(data.invigilator ?? ''),
  };
}

function mapExamMarkDoc(id: string, data: DocumentData): ExamMarkRecord {
  return {
    id,
    examId: String(data.examId ?? ''),
    studentId: String(data.studentId ?? ''),
    obtainedMarks: Number(data.obtainedMarks ?? 0),
    totalMarks: Number(data.totalMarks ?? 100),
    grade: String(data.grade ?? 'F'),
  };
}

function mapNoticeDoc(id: string, data: DocumentData): CampusNoticeRecord {
  const category: NoticeCategory = ALLOWED_NOTICE_CATEGORIES.includes(data.category)
    ? (data.category as NoticeCategory)
    : 'Administration';
  return {
    id,
    title: String(data.title ?? ''),
    category,
    publishedAt: String(data.publishedAt ?? todayIso()),
    summary: String(data.summary ?? ''),
  };
}

function mapReleaseDoc(id: string, data: DocumentData): MobileAppReleaseRecord {
  const audience: MobileAppAudience =
    data.audience === 'Teachers, Parents & Students'
      ? 'Teachers, Parents & Students'
      : 'Teachers & Parents';
  return {
    id,
    appName: String(data.appName ?? 'COLLEGE PRO MOBILE'),
    audience,
    versionName: String(data.versionName ?? ''),
    versionCode: Number(data.versionCode ?? 1),
    releaseDate: String(data.releaseDate ?? todayIso()),
    downloadUrl: String(data.downloadUrl ?? ''),
    storagePath: String(data.storagePath ?? ''),
    fileName: String(data.fileName ?? ''),
    fileSizeBytes: Number(data.fileSizeBytes ?? 0),
    sha256: String(data.sha256 ?? ''),
    minAndroidVersion: String(data.minAndroidVersion ?? 'Android 8.0+'),
    updateAnnouncement: String(data.updateAnnouncement ?? ''),
    installationInstructions: String(data.installationInstructions ?? ''),
    isActive: Boolean(data.isActive),
    downloadCount: Number(data.downloadCount ?? 0),
    lastDownloadedAt: data.lastDownloadedAt ? timestampToIso(data.lastDownloadedAt) : null,
    createdAt: timestampToIso(data.createdAt),
  };
}

export interface TeacherMobileWorkspace {
  teacher: TeacherRecord | null;
  classes: ClassRecord[];
  students: StudentRecord[];
  studentViewerEmailsById: Record<string, string[]>;
  attendanceHistory: AttendanceHistoryRecord[];
  exams: ExamScheduleRecord[];
  examMarks: ExamMarkRecord[];
  timetables: ClassTimetableRecord[];
  notices: CampusNoticeRecord[];
  activeRelease: MobileAppReleaseRecord | null;
}

export interface ParentMobileWorkspace {
  children: StudentRecord[];
  classes: ClassRecord[];
  attendanceHistory: AttendanceHistoryRecord[];
  vouchers: FeeVoucherRecord[];
  exams: ExamScheduleRecord[];
  examMarks: ExamMarkRecord[];
  timetables: ClassTimetableRecord[];
  notices: CampusNoticeRecord[];
  activeRelease: MobileAppReleaseRecord | null;
}

export interface StudentMobileWorkspace {
  student: StudentRecord | null;
  classRecord: ClassRecord | null;
  attendanceHistory: AttendanceHistoryRecord[];
  vouchers: FeeVoucherRecord[];
  exams: ExamScheduleRecord[];
  examMarks: ExamMarkRecord[];
  timetables: ClassTimetableRecord[];
  notices: CampusNoticeRecord[];
  activeRelease: MobileAppReleaseRecord | null;
}

export const mobilePortalApi = {
  // ===========================================================================
  // Admin: Mobile Account Provisioning & Viewer Email Synchronization
  // ===========================================================================
  async getMobileAccounts(): Promise<{ accounts: MobileAccountRecord[] }> {
    try {
      const snap = await getDocs(adminScopedQuery('mobileAccounts'));
      const accounts = snap.docs
        .map((d) => mapMobileAccountDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { accounts };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'mobileAccounts');
    }
  },

  async saveMobileAccount(payload: {
    email: string;
    role: MobileUserRole;
    displayName: string;
    entityId: string;
    classIds: string[];
    studentIds: string[];
    active: boolean;
  }): Promise<{ account: MobileAccountRecord }> {
    const { uid } = requireVerifiedUser();
    const email = normalizeEmail(payload.email);
    const displayName = cleanText(payload.displayName, 80);
    const entityId = cleanText(payload.entityId, 128);
    const classIds = Array.from(new Set(payload.classIds.map((id) => cleanText(id, 128)).filter(Boolean))).slice(0, 25);
    const studentIds = Array.from(new Set(payload.studentIds.map((id) => cleanText(id, 128)).filter(Boolean))).slice(0, 10);

    if (!EMAIL_REGEX.test(email)) {
      throw new AuthApiError('Enter a valid Google email address (e.g. name@gmail.com).', 400);
    }
    if (!ALLOWED_ROLES.includes(payload.role)) {
      throw new AuthApiError('Select a valid mobile role (Teacher, Parent, or Student).', 400);
    }
    if (!displayName || !entityId) {
      throw new AuthApiError('Select a campus record and provide a display name.', 400);
    }
    if (payload.role === 'parent' && studentIds.length === 0) {
      throw new AuthApiError('Link at least one enrolled student to this Parent account.', 400);
    }

    const accountRef = doc(db, 'mobileAccounts', email);
    try {
      const existingSnap = await getDoc(accountRef);
      if (existingSnap.exists()) {
        await updateDoc(accountRef, {
          role: payload.role,
          displayName,
          entityId,
          classIds,
          studentIds,
          active: payload.active,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(accountRef, {
          email,
          role: payload.role,
          displayName,
          entityId,
          classIds,
          studentIds,
          active: payload.active,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }

      await mobilePortalApi.syncAllViewerEmails();

      return {
        account: {
          email,
          role: payload.role,
          displayName,
          entityId,
          classIds,
          studentIds,
          active: payload.active,
          createdAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.WRITE, `mobileAccounts/${email}`);
    }
  },

  async toggleMobileAccountActive(email: string, active: boolean): Promise<void> {
    requireVerifiedUser();
    const emailKey = normalizeEmail(email);
    try {
      await updateDoc(doc(db, 'mobileAccounts', emailKey), {
        active,
        updatedAt: serverTimestamp(),
      });
      await mobilePortalApi.syncAllViewerEmails();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `mobileAccounts/${emailKey}`);
    }
  },

  async deleteMobileAccount(email: string): Promise<void> {
    requireVerifiedUser();
    const emailKey = normalizeEmail(email);
    try {
      await deleteDoc(doc(db, 'mobileAccounts', emailKey));
      await mobilePortalApi.syncAllViewerEmails();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `mobileAccounts/${emailKey}`);
    }
  },

  /**
   * Synchronizes per-document viewerEmails arrays across campus collections based on active
   * /mobileAccounts assignments. Guarantees zero-trust Firestore list isolation with zero get()
   * calls inside allow list rules.
   */
  async syncAllViewerEmails(): Promise<void> {
    requireVerifiedUser();
    try {
      const [
        accountsSnap,
        teachersSnap,
        studentsSnap,
        vouchersSnap,
        attendanceSnap,
        examsSnap,
        marksSnap,
        timetablesSnap,
        noticesSnap,
        releasesSnap,
      ] = await Promise.all([
        getDocs(adminScopedQuery('mobileAccounts')),
        getDocs(adminScopedQuery('teachers')),
        getDocs(adminScopedQuery('students')),
        getDocs(adminScopedQuery('feeVouchers')),
        getDocs(adminScopedQuery('attendance')),
        getDocs(adminScopedQuery('examinations')),
        getDocs(adminScopedQuery('examinationMarks')),
        getDocs(adminScopedQuery('classTimetables')),
        getDocs(adminScopedQuery('campusNotices')),
        getDocs(adminScopedQuery('mobileAppReleases')),
      ]);

      const teacherClassMap = new Map<string, string[]>();
      teachersSnap.forEach((d) => {
        const ids = Array.isArray(d.data().classIds) ? d.data().classIds.map(String) : [];
        teacherClassMap.set(d.id, ids);
      });

      const studentClassMap = new Map<string, string>();
      studentsSnap.forEach((d) => {
        studentClassMap.set(d.id, String(d.data().classId ?? ''));
      });

      const examClassMap = new Map<string, string>();
      examsSnap.forEach((d) => {
        examClassMap.set(d.id, String(d.data().classId ?? ''));
      });

      const allActiveEmails = new Set<string>();
      const teacherEmailsByClass = new Map<string, Set<string>>();
      const studentParentEmailsByStudent = new Map<string, Set<string>>();
      const classViewerEmails = new Map<string, Set<string>>();

      const addToMapSet = (map: Map<string, Set<string>>, key: string, email: string) => {
        if (!key || !email) return;
        let bucket = map.get(key);
        if (!bucket) {
          bucket = new Set<string>();
          map.set(key, bucket);
        }
        bucket.add(email);
      };

      const ops: Array<(batch: WriteBatch) => void> = [];

      // Keep teacher/parent/student account classIds synchronized with latest campus assignments
      accountsSnap.forEach((d) => {
        const acc = mapMobileAccountDoc(d.id, d.data());
        let resolvedClassIds = acc.classIds;
        if (acc.role === 'teacher') {
          const latestClasses = teacherClassMap.get(acc.entityId);
          if (latestClasses) {
            resolvedClassIds = latestClasses;
          }
        } else if (acc.role === 'student') {
          const stuClass = studentClassMap.get(acc.entityId);
          resolvedClassIds = stuClass ? [stuClass] : acc.classIds;
        } else if (acc.role === 'parent') {
          const childClasses = new Set<string>();
          acc.studentIds.forEach((sid) => {
            const cId = studentClassMap.get(sid);
            if (cId) childClasses.add(cId);
          });
          resolvedClassIds = Array.from(childClasses).slice(0, 25);
        }

        if (!sameStringSet(acc.classIds, resolvedClassIds)) {
          ops.push((batch) =>
            batch.update(d.ref, {
              classIds: resolvedClassIds,
              updatedAt: serverTimestamp(),
            }),
          );
        }

        if (!acc.active) return;
        allActiveEmails.add(acc.email);

        if (acc.role === 'teacher') {
          resolvedClassIds.forEach((cid) => {
            addToMapSet(teacherEmailsByClass, cid, acc.email);
            addToMapSet(classViewerEmails, cid, acc.email);
          });
        } else if (acc.role === 'student') {
          addToMapSet(studentParentEmailsByStudent, acc.entityId, acc.email);
          resolvedClassIds.forEach((cid) => addToMapSet(classViewerEmails, cid, acc.email));
        } else if (acc.role === 'parent') {
          acc.studentIds.forEach((sid) => {
            addToMapSet(studentParentEmailsByStudent, sid, acc.email);
          });
          resolvedClassIds.forEach((cid) => addToMapSet(classViewerEmails, cid, acc.email));
        }
      });

      const getStudentViewers = (studentId: string, classId: string): string[] => {
        const set = new Set<string>();
        studentParentEmailsByStudent.get(studentId)?.forEach((e) => set.add(e));
        teacherEmailsByClass.get(classId)?.forEach((e) => set.add(e));
        return Array.from(set).slice(0, 50);
      };

      const getFeeViewers = (studentId: string): string[] => {
        const set = new Set<string>();
        studentParentEmailsByStudent.get(studentId)?.forEach((e) => set.add(e));
        return Array.from(set).slice(0, 50);
      };

      const getClassViewers = (classId: string): string[] => {
        return Array.from(classViewerEmails.get(classId) ?? []).slice(0, 500);
      };

      const campusWideEmails = Array.from(allActiveEmails).slice(0, 500);

      studentsSnap.forEach((d) => {
        const next = getStudentViewers(d.id, String(d.data().classId ?? ''));
        if (!sameStringSet(d.data().viewerEmails, next)) {
          ops.push((batch) =>
            batch.update(d.ref, { viewerEmails: next, updatedAt: serverTimestamp() }),
          );
        }
      });

      vouchersSnap.forEach((d) => {
        const next = getFeeViewers(String(d.data().studentId ?? ''));
        if (!sameStringSet(d.data().viewerEmails, next)) {
          ops.push((batch) =>
            batch.update(d.ref, { viewerEmails: next, updatedAt: serverTimestamp() }),
          );
        }
      });

      attendanceSnap.forEach((d) => {
        const sid = String(d.data().studentId ?? '');
        const cid = String(d.data().classId ?? studentClassMap.get(sid) ?? '');
        const next = getStudentViewers(sid, cid);
        if (!sameStringSet(d.data().viewerEmails, next)) {
          ops.push((batch) =>
            batch.update(d.ref, { viewerEmails: next, updatedAt: serverTimestamp() }),
          );
        }
      });

      marksSnap.forEach((d) => {
        const sid = String(d.data().studentId ?? '');
        const eid = String(d.data().examId ?? '');
        const cid = examClassMap.get(eid) ?? studentClassMap.get(sid) ?? '';
        const next = getStudentViewers(sid, cid);
        if (!sameStringSet(d.data().viewerEmails, next)) {
          ops.push((batch) =>
            batch.update(d.ref, { viewerEmails: next, updatedAt: serverTimestamp() }),
          );
        }
      });

      examsSnap.forEach((d) => {
        const next = getClassViewers(String(d.data().classId ?? ''));
        if (!sameStringSet(d.data().viewerEmails, next)) {
          ops.push((batch) => batch.update(d.ref, { viewerEmails: next }));
        }
      });

      timetablesSnap.forEach((d) => {
        const next = getClassViewers(String(d.data().classId ?? ''));
        if (!sameStringSet(d.data().viewerEmails, next)) {
          ops.push((batch) =>
            batch.update(d.ref, { viewerEmails: next, updatedAt: serverTimestamp() }),
          );
        }
      });

      noticesSnap.forEach((d) => {
        if (!sameStringSet(d.data().viewerEmails, campusWideEmails)) {
          ops.push((batch) => batch.update(d.ref, { viewerEmails: campusWideEmails }));
        }
      });

      releasesSnap.forEach((d) => {
        if (!sameStringSet(d.data().viewerEmails, campusWideEmails)) {
          ops.push((batch) =>
            batch.update(d.ref, {
              viewerEmails: campusWideEmails,
              updatedAt: serverTimestamp(),
            }),
          );
        }
      });

      if (ops.length > 0) {
        await commitBatchedOps(ops);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'mobileAccessSync');
    }
  },

  // ===========================================================================
  // Admin: Class Timetables
  // ===========================================================================
  async getTimetables(): Promise<{ slots: ClassTimetableRecord[] }> {
    try {
      const snap = await getDocs(adminScopedQuery('classTimetables'));
      const dayOrder = new Map(WEEK_DAYS.map((day, idx) => [day, idx]));
      const slots = snap.docs
        .map((d) => mapTimetableDoc(d.id, d.data()))
        .sort((a, b) => {
          const dayDiff = (dayOrder.get(a.dayOfWeek) ?? 0) - (dayOrder.get(b.dayOfWeek) ?? 0);
          if (dayDiff !== 0) return dayDiff;
          return a.startTime.localeCompare(b.startTime);
        });
      return { slots };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'classTimetables');
    }
  },

  async addTimetableSlot(payload: {
    classId: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    subject: string;
    teacherName: string;
    room: string;
  }): Promise<{ slot: ClassTimetableRecord }> {
    const { uid } = requireVerifiedUser();
    const classId = cleanText(payload.classId, 128);
    const startTime = cleanText(payload.startTime, 16);
    const endTime = cleanText(payload.endTime, 16);
    const subject = cleanText(payload.subject, 80);
    const teacherName = cleanText(payload.teacherName, 80);
    const room = cleanText(payload.room, 60);

    if (
      !classId ||
      !WEEK_DAYS.includes(payload.dayOfWeek) ||
      startTime.length < 4 ||
      endTime.length < 4 ||
      !subject ||
      !teacherName ||
      !room
    ) {
      throw new AuthApiError('Complete all class timetable fields before saving.', 400);
    }

    try {
      const classSnap = await getDoc(doc(db, 'classes', classId));
      if (!classSnap.exists()) {
        throw new AuthApiError('Selected class does not exist.', 400);
      }
      const cls = classSnap.data();
      const className = `${String(cls.name ?? '')} (${String(cls.section ?? '')})`;

      // Compute viewerEmails for this class immediately
      const accountsSnap = await getDocs(adminScopedQuery('mobileAccounts'));
      const viewerSet = new Set<string>();
      accountsSnap.forEach((accDoc) => {
        const acc = mapMobileAccountDoc(accDoc.id, accDoc.data());
        if (acc.active && acc.classIds.includes(classId)) {
          viewerSet.add(acc.email);
        }
      });

      const slotRef = doc(collection(db, 'classTimetables'));
      await setDoc(slotRef, {
        classId,
        className,
        dayOfWeek: payload.dayOfWeek,
        startTime,
        endTime,
        subject,
        teacherName,
        room,
        viewerEmails: Array.from(viewerSet).slice(0, 500),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      return {
        slot: {
          id: slotRef.id,
          classId,
          className,
          dayOfWeek: payload.dayOfWeek,
          startTime,
          endTime,
          subject,
          teacherName,
          room,
        },
      };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.CREATE, 'classTimetables');
    }
  },

  async removeTimetableSlot(slotId: string): Promise<void> {
    requireVerifiedUser();
    const cleanId = cleanText(slotId, 128);
    try {
      await deleteDoc(doc(db, 'classTimetables', cleanId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classTimetables/${cleanId}`);
    }
  },

  // ===========================================================================
  // Admin: Exam Marks Entry with viewerEmails Sync
  // ===========================================================================
  async saveExamMarkWithSync(payload: {
    examId: string;
    studentId: string;
    obtainedMarks: number;
    totalMarks: number;
  }): Promise<{ mark: ExamMarkRecord }> {
    const { uid } = requireVerifiedUser();
    const examId = cleanText(payload.examId, 128);
    const studentId = cleanText(payload.studentId, 128);
    const obtainedMarks = Number(payload.obtainedMarks);
    const totalMarks = Number(payload.totalMarks);

    if (
      !examId ||
      !studentId ||
      !Number.isFinite(obtainedMarks) ||
      !Number.isFinite(totalMarks) ||
      totalMarks <= 0 ||
      totalMarks > 1000 ||
      obtainedMarks < 0 ||
      obtainedMarks > totalMarks
    ) {
      throw new AuthApiError('Obtained marks must be between 0 and total marks (max 1000).', 400);
    }

    const grade = computeExamGrade(obtainedMarks, totalMarks);
    const markId = `${examId.slice(0, 60)}_${studentId.slice(0, 60)}`;
    const markRef = doc(db, 'examinationMarks', markId);

    try {
      const [existingSnap, studentSnap] = await Promise.all([
        getDoc(markRef),
        getDoc(doc(db, 'students', studentId)),
      ]);
      const viewerEmails =
        studentSnap.exists() && Array.isArray(studentSnap.data().viewerEmails)
          ? (studentSnap.data().viewerEmails as string[]).slice(0, 50)
          : [];

      if (existingSnap.exists()) {
        await updateDoc(markRef, {
          obtainedMarks,
          totalMarks,
          grade,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(markRef, {
          examId,
          studentId,
          obtainedMarks,
          totalMarks,
          grade,
          ...(viewerEmails.length > 0 ? { viewerEmails } : {}),
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }

      return {
        mark: {
          id: markId,
          examId,
          studentId,
          obtainedMarks,
          totalMarks,
          grade,
        },
      };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.WRITE, `examinationMarks/${markId}`);
    }
  },

  // ===========================================================================
  // Mobile Portal: Role Resolution
  // ===========================================================================
  async resolveCurrentMobileAccount(): Promise<MobileAccountRecord | null> {
    const { email } = requireVerifiedUser();
    try {
      const snap = await getDoc(doc(db, 'mobileAccounts', email));
      if (!snap.exists()) return null;
      return mapMobileAccountDoc(snap.id, snap.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `mobileAccounts/${email}`);
    }
  },

  // ===========================================================================
  // Mobile Portal: Teacher Workspace & Mutations
  // ===========================================================================
  async loadTeacherWorkspace(account: MobileAccountRecord): Promise<TeacherMobileWorkspace> {
    const { email } = requireVerifiedUser();
    try {
      const teacherSnapPromise = account.entityId
        ? getDoc(doc(db, 'teachers', account.entityId)).catch(() => null)
        : Promise.resolve(null);

      const classSnapsPromise = Promise.all(
        account.classIds.map((cid) => getDoc(doc(db, 'classes', cid)).catch(() => null)),
      );

      const viewerQuery = (colName: string) =>
        query(collection(db, colName), where('viewerEmails', 'array-contains', email));

      const [
        teacherSnap,
        classSnaps,
        studentsSnap,
        attendanceSnap,
        examsSnap,
        marksSnap,
        timetablesSnap,
        noticesSnap,
        releasesSnap,
      ] = await Promise.all([
        teacherSnapPromise,
        classSnapsPromise,
        getDocs(viewerQuery('students')),
        getDocs(viewerQuery('attendance')),
        getDocs(viewerQuery('examinations')),
        getDocs(viewerQuery('examinationMarks')),
        getDocs(viewerQuery('classTimetables')),
        getDocs(viewerQuery('campusNotices')),
        getDocs(viewerQuery('mobileAppReleases')),
      ]);

      const teacher =
        teacherSnap && teacherSnap.exists()
          ? mapTeacherDoc(teacherSnap.id, teacherSnap.data())
          : null;

      const classes = classSnaps
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
        .map((s) => mapClassDoc(s.id, s.data()!));

      const assignedSet = new Set(account.classIds);
      const studentViewerEmailsById: Record<string, string[]> = {};
      const students = studentsSnap.docs
        .filter((d) => assignedSet.has(String(d.data().classId ?? '')))
        .map((d) => {
          const data = d.data();
          const rawEmails = Array.isArray(data.viewerEmails)
            ? data.viewerEmails.map(String)
            : [email];
          if (!rawEmails.includes(email)) rawEmails.push(email);
          studentViewerEmailsById[d.id] = Array.from(new Set(rawEmails)).slice(0, 50);
          return mapStudentDoc(d.id, data);
        })
        .sort((a, b) => a.rollNo.localeCompare(b.rollNo));

      const attendanceHistory = attendanceSnap.docs
        .map((d) => mapAttendanceDoc(d.id, d.data()))
        .filter((a) => assignedSet.has(a.classId))
        .sort((a, b) => b.date.localeCompare(a.date));

      const exams = examsSnap.docs
        .map((d) => mapExamDoc(d.id, d.data()))
        .filter((e) => assignedSet.has(e.classId))
        .sort((a, b) => a.examDate.localeCompare(b.examDate));

      const examIdSet = new Set(exams.map((e) => e.id));
      const examMarks = marksSnap.docs
        .map((d) => mapExamMarkDoc(d.id, d.data()))
        .filter((m) => examIdSet.has(m.examId));

      const dayOrder = new Map(WEEK_DAYS.map((day, idx) => [day, idx]));
      const timetables = timetablesSnap.docs
        .map((d) => mapTimetableDoc(d.id, d.data()))
        .filter((t) => assignedSet.has(t.classId))
        .sort((a, b) => {
          const dDiff = (dayOrder.get(a.dayOfWeek) ?? 0) - (dayOrder.get(b.dayOfWeek) ?? 0);
          return dDiff !== 0 ? dDiff : a.startTime.localeCompare(b.startTime);
        });

      const notices = noticesSnap.docs
        .map((d) => mapNoticeDoc(d.id, d.data()))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

      const releases = releasesSnap.docs
        .map((d) => mapReleaseDoc(d.id, d.data()))
        .sort((a, b) => (a.isActive === b.isActive ? b.createdAt.localeCompare(a.createdAt) : a.isActive ? -1 : 1));

      return {
        teacher,
        classes,
        students,
        studentViewerEmailsById,
        attendanceHistory,
        exams,
        examMarks,
        timetables,
        notices,
        activeRelease: releases.find((r) => r.isActive) ?? releases[0] ?? null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'teacherMobileWorkspace');
    }
  },

  async saveTeacherAttendance(
    date: string,
    entries: Array<{ student: StudentRecord; mark: AttendanceMark }>,
    studentViewerEmailsById: Record<string, string[]>,
  ): Promise<void> {
    const { uid, email } = requireVerifiedUser();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || entries.length === 0) {
      throw new AuthApiError('Select a valid date and class roster to save attendance.', 400);
    }

    try {
      const existingSnaps = await Promise.all(
        entries.map(({ student }) => getDoc(doc(db, 'attendance', `${date}_${student.id}`))),
      );

      const batch = writeBatch(db);
      entries.forEach(({ student, mark }, idx) => {
        const attId = `${date}_${student.id}`;
        const attRef = doc(db, 'attendance', attId);
        const existingSnap = existingSnaps[idx];

        if (existingSnap.exists()) {
          batch.update(attRef, {
            mark,
            updatedAt: serverTimestamp(),
          });
        } else {
          const viewers = Array.from(
            new Set([...(studentViewerEmailsById[student.id] ?? []), email]),
          ).slice(0, 50);

          batch.set(attRef, {
            date,
            studentId: student.id,
            rollNo: student.rollNo,
            fullName: student.fullName,
            classId: student.classId,
            className: student.className,
            section: student.section,
            mark,
            viewerEmails: viewers,
            createdBy: uid,
            createdAt: serverTimestamp(),
          });
        }
      });

      await batch.commit();
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.WRITE, 'attendance');
    }
  },

  async saveTeacherExamMark(
    examId: string,
    studentId: string,
    obtainedMarks: number,
    totalMarks: number,
    studentViewerEmailsById: Record<string, string[]>,
  ): Promise<ExamMarkRecord> {
    const { uid, email } = requireVerifiedUser();
    const cleanExamId = cleanText(examId, 128);
    const cleanStudentId = cleanText(studentId, 128);

    if (
      !cleanExamId ||
      !cleanStudentId ||
      !Number.isFinite(obtainedMarks) ||
      !Number.isFinite(totalMarks) ||
      totalMarks <= 0 ||
      totalMarks > 1000 ||
      obtainedMarks < 0 ||
      obtainedMarks > totalMarks
    ) {
      throw new AuthApiError('Obtained marks must be between 0 and total marks.', 400);
    }

    const grade = computeExamGrade(obtainedMarks, totalMarks);
    const markId = `${cleanExamId.slice(0, 60)}_${cleanStudentId.slice(0, 60)}`;
    const markRef = doc(db, 'examinationMarks', markId);

    try {
      const existingSnap = await getDoc(markRef);
      if (existingSnap.exists()) {
        await updateDoc(markRef, {
          obtainedMarks,
          totalMarks,
          grade,
          updatedAt: serverTimestamp(),
        });
      } else {
        const viewers = Array.from(
          new Set([...(studentViewerEmailsById[cleanStudentId] ?? []), email]),
        ).slice(0, 50);

        await setDoc(markRef, {
          examId: cleanExamId,
          studentId: cleanStudentId,
          obtainedMarks,
          totalMarks,
          grade,
          viewerEmails: viewers,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }

      return {
        id: markId,
        examId: cleanExamId,
        studentId: cleanStudentId,
        obtainedMarks,
        totalMarks,
        grade,
      };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.WRITE, `examinationMarks/${markId}`);
    }
  },

  // ===========================================================================
  // Mobile Portal: Parent Workspace (Strictly Read-Only)
  // ===========================================================================
  async loadParentWorkspace(account: MobileAccountRecord): Promise<ParentMobileWorkspace> {
    const { email } = requireVerifiedUser();
    try {
      const viewerQuery = (colName: string) =>
        query(collection(db, colName), where('viewerEmails', 'array-contains', email));

      const [
        childSnaps,
        classSnaps,
        attendanceSnap,
        vouchersSnap,
        examsSnap,
        marksSnap,
        timetablesSnap,
        noticesSnap,
        releasesSnap,
      ] = await Promise.all([
        Promise.all(
          account.studentIds.map((sid) => getDoc(doc(db, 'students', sid)).catch(() => null)),
        ),
        Promise.all(
          account.classIds.map((cid) => getDoc(doc(db, 'classes', cid)).catch(() => null)),
        ),
        getDocs(viewerQuery('attendance')),
        getDocs(viewerQuery('feeVouchers')),
        getDocs(viewerQuery('examinations')),
        getDocs(viewerQuery('examinationMarks')),
        getDocs(viewerQuery('classTimetables')),
        getDocs(viewerQuery('campusNotices')),
        getDocs(viewerQuery('mobileAppReleases')),
      ]);

      const linkedStudentSet = new Set(account.studentIds);
      const children = childSnaps
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
        .map((s) => mapStudentDoc(s.id, s.data()!));

      const classes = classSnaps
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
        .map((s) => mapClassDoc(s.id, s.data()!));

      const attendanceHistory = attendanceSnap.docs
        .map((d) => mapAttendanceDoc(d.id, d.data()))
        .filter((a) => linkedStudentSet.has(a.studentId))
        .sort((a, b) => b.date.localeCompare(a.date));

      const vouchers = vouchersSnap.docs
        .map((d) => mapVoucherDoc(d.id, d.data()))
        .filter((v) => linkedStudentSet.has(v.studentId))
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate));

      const childClassSet = new Set(children.map((c) => c.classId));
      const exams = examsSnap.docs
        .map((d) => mapExamDoc(d.id, d.data()))
        .filter((e) => childClassSet.has(e.classId))
        .sort((a, b) => a.examDate.localeCompare(b.examDate));

      const examMarks = marksSnap.docs
        .map((d) => mapExamMarkDoc(d.id, d.data()))
        .filter((m) => linkedStudentSet.has(m.studentId));

      const dayOrder = new Map(WEEK_DAYS.map((day, idx) => [day, idx]));
      const timetables = timetablesSnap.docs
        .map((d) => mapTimetableDoc(d.id, d.data()))
        .filter((t) => childClassSet.has(t.classId))
        .sort((a, b) => {
          const dDiff = (dayOrder.get(a.dayOfWeek) ?? 0) - (dayOrder.get(b.dayOfWeek) ?? 0);
          return dDiff !== 0 ? dDiff : a.startTime.localeCompare(b.startTime);
        });

      const notices = noticesSnap.docs
        .map((d) => mapNoticeDoc(d.id, d.data()))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

      const releases = releasesSnap.docs
        .map((d) => mapReleaseDoc(d.id, d.data()))
        .sort((a, b) => (a.isActive === b.isActive ? b.createdAt.localeCompare(a.createdAt) : a.isActive ? -1 : 1));

      return {
        children,
        classes,
        attendanceHistory,
        vouchers,
        exams,
        examMarks,
        timetables,
        notices,
        activeRelease: releases.find((r) => r.isActive) ?? releases[0] ?? null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'parentMobileWorkspace');
    }
  },

  // ===========================================================================
  // Mobile Portal: Student Workspace (Strictly Read-Only)
  // ===========================================================================
  async loadStudentWorkspace(account: MobileAccountRecord): Promise<StudentMobileWorkspace> {
    const { email } = requireVerifiedUser();
    try {
      const viewerQuery = (colName: string) =>
        query(collection(db, colName), where('viewerEmails', 'array-contains', email));

      const studentSnap = await getDoc(doc(db, 'students', account.entityId)).catch(() => null);
      const student =
        studentSnap && studentSnap.exists()
          ? mapStudentDoc(studentSnap.id, studentSnap.data())
          : null;

      const resolvedClassId = student?.classId || account.classIds[0] || '';

      const [
        classSnap,
        attendanceSnap,
        vouchersSnap,
        examsSnap,
        marksSnap,
        timetablesSnap,
        noticesSnap,
        releasesSnap,
      ] = await Promise.all([
        resolvedClassId ? getDoc(doc(db, 'classes', resolvedClassId)).catch(() => null) : Promise.resolve(null),
        getDocs(viewerQuery('attendance')),
        getDocs(viewerQuery('feeVouchers')),
        getDocs(viewerQuery('examinations')),
        getDocs(viewerQuery('examinationMarks')),
        getDocs(viewerQuery('classTimetables')),
        getDocs(viewerQuery('campusNotices')),
        getDocs(viewerQuery('mobileAppReleases')),
      ]);

      const classRecord =
        classSnap && classSnap.exists() ? mapClassDoc(classSnap.id, classSnap.data()) : null;

      const attendanceHistory = attendanceSnap.docs
        .map((d) => mapAttendanceDoc(d.id, d.data()))
        .filter((a) => a.studentId === account.entityId)
        .sort((a, b) => b.date.localeCompare(a.date));

      const vouchers = vouchersSnap.docs
        .map((d) => mapVoucherDoc(d.id, d.data()))
        .filter((v) => v.studentId === account.entityId)
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate));

      const exams = examsSnap.docs
        .map((d) => mapExamDoc(d.id, d.data()))
        .filter((e) => !resolvedClassId || e.classId === resolvedClassId)
        .sort((a, b) => a.examDate.localeCompare(b.examDate));

      const examMarks = marksSnap.docs
        .map((d) => mapExamMarkDoc(d.id, d.data()))
        .filter((m) => m.studentId === account.entityId);

      const dayOrder = new Map(WEEK_DAYS.map((day, idx) => [day, idx]));
      const timetables = timetablesSnap.docs
        .map((d) => mapTimetableDoc(d.id, d.data()))
        .filter((t) => !resolvedClassId || t.classId === resolvedClassId)
        .sort((a, b) => {
          const dDiff = (dayOrder.get(a.dayOfWeek) ?? 0) - (dayOrder.get(b.dayOfWeek) ?? 0);
          return dDiff !== 0 ? dDiff : a.startTime.localeCompare(b.startTime);
        });

      const notices = noticesSnap.docs
        .map((d) => mapNoticeDoc(d.id, d.data()))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

      const releases = releasesSnap.docs
        .map((d) => mapReleaseDoc(d.id, d.data()))
        .sort((a, b) => (a.isActive === b.isActive ? b.createdAt.localeCompare(a.createdAt) : a.isActive ? -1 : 1));

      return {
        student,
        classRecord,
        attendanceHistory,
        vouchers,
        exams,
        examMarks,
        timetables,
        notices,
        activeRelease: releases.find((r) => r.isActive) ?? releases[0] ?? null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'studentMobileWorkspace');
    }
  },

  async recordMobileApkDownload(releaseId: string, role: MobileUserRole): Promise<void> {
    const { uid } = requireVerifiedUser();
    const channel: MobileAppDownloadChannel =
      role === 'teacher' ? 'Teacher' : role === 'parent' ? 'Parent' : 'Student';
    const releaseRef = doc(db, 'mobileAppReleases', cleanText(releaseId, 128));
    const logRef = doc(collection(db, 'mobileAppDownloads'));

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(releaseRef);
        if (!snap.exists()) return;
        const data = snap.data();
        const nextCount = Number(data.downloadCount ?? 0) + 1;
        tx.update(releaseRef, {
          downloadCount: nextCount,
          lastDownloadedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(logRef, {
          releaseId: releaseRef.id,
          versionName: String(data.versionName ?? '1.0.0'),
          channel,
          downloadedDate: todayIso(),
          recordedBy: uid,
          createdAt: serverTimestamp(),
        });
      });
    } catch {
      // Allow download to proceed even if analytics counter fails transiently
    }
  },
};
