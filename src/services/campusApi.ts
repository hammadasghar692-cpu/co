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
  type Query,
  type DocumentData,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AuthApiError } from '../types/auth';
import type {
  AttendanceEntry,
  AttendanceMark,
  AttendanceSheetResponse,
  CampusNoticeRecord,
  CampusOverviewResponse,
  ClassRecord,
  ClassShift,
  ExamMarkRecord,
  ExamScheduleRecord,
  FeeStatus,
  FeeTransactionRecord,
  FeeVoucherRecord,
  NoticeCategory,
  ParentAccountRecord,
  StudentRecord,
  SubjectRecord,
  TeacherRecord,
} from '../types/campus';
import { mobilePortalApi } from './mobilePortalApi';

const BOOTSTRAPPED_ADMIN_EMAIL = 'hammadasghar692@gmail.com';
const ALLOWED_SHIFTS: readonly ClassShift[] = ['Morning', 'Evening'];
const ALLOWED_ATTENDANCE_MARKS: readonly AttendanceMark[] = ['Present', 'Absent', 'Leave'];
const ALLOWED_NOTICE_CATEGORIES: readonly NoticeCategory[] = [
  'Academic',
  'Examination',
  'Administration',
  'Fee Desk',
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function currentBillingMonth(): string {
  return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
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

function generateCode(prefix: string): string {
  const nowPart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = Math.floor(100 + Math.random() * 900).toString();
  return `${prefix}-${nowPart}${randPart}`;
}

function cleanText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function isBootstrappedAdminUser(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL,
  );
}

function requireAdminUid(): string {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new AuthApiError(
      'Verified campus administrator authentication is required for persistent database access.',
      401,
      'FIREBASE_AUTH_REQUIRED',
    );
  }
  return user.uid;
}

function scopedQuery(collectionName: string, ownerField = 'createdBy'): Query<DocumentData> {
  const uid = requireAdminUid();
  const colRef = collection(db, collectionName);
  if (isBootstrappedAdminUser()) {
    return colRef;
  }
  return query(colRef, where(ownerField, '==', uid));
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

function computeOverview(
  classes: ClassRecord[],
  teachers: TeacherRecord[],
  students: StudentRecord[],
  vouchers: FeeVoucherRecord[],
  attendanceEntries: AttendanceEntry[],
  exams: ExamScheduleRecord[],
  notices: CampusNoticeRecord[],
): CampusOverviewResponse {
  const totalBilledPkr = vouchers.reduce((sum, v) => sum + v.amountPkr, 0);
  const totalCollectedPkr = vouchers
    .filter((v) => v.status === 'Paid')
    .reduce((sum, v) => sum + v.amountPkr, 0);
  const pendingVouchers = vouchers.filter((v) => v.status !== 'Paid').length;

  const presentCount = attendanceEntries.filter((a) => a.mark === 'Present').length;
  const todayAttendanceRate =
    attendanceEntries.length > 0 ? Math.round((presentCount / attendanceEntries.length) * 100) : 0;

  const classBreakdown = classes.map((cls) => ({
    classId: cls.id,
    className: `${cls.name} (${cls.section})`,
    studentCount: students.filter((s) => s.classId === cls.id).length,
    teacherCount: teachers.filter((t) => t.classIds.includes(cls.id)).length,
  }));

  return {
    campus: {
      college: 'SUPERIOR GROUP OF COLLEGES',
      campusName: 'Kabirwala Campus',
      academicSession: 'Session 2025–2026',
    },
    metrics: {
      totalClasses: classes.length,
      totalTeachers: teachers.length,
      totalStudents: students.length,
      totalCollectedPkr,
      totalBilledPkr,
      collectionRate:
        totalBilledPkr > 0 ? Math.round((totalCollectedPkr / totalBilledPkr) * 100) : 0,
      todayAttendanceRate,
      pendingVouchers,
    },
    classBreakdown,
    recentVouchers: vouchers.slice(0, 5),
    upcomingExams: exams.slice(0, 4),
    recentNotices: notices.slice(0, 4),
  };
}

function buildAttendanceSheet(
  students: StudentRecord[],
  savedMarks: Map<string, AttendanceMark>,
  date: string,
): AttendanceSheetResponse {
  const entries: AttendanceEntry[] = students.map((student) => ({
    studentId: student.id,
    rollNo: student.rollNo,
    fullName: student.fullName,
    classId: student.classId,
    className: student.className,
    section: student.section,
    mark: savedMarks.get(student.id) ?? 'Present',
  }));
  return { date, entries };
}

export interface WorkspaceBundle {
  overview: CampusOverviewResponse;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  vouchers: FeeVoucherRecord[];
  attendance: AttendanceSheetResponse;
  exams: ExamScheduleRecord[];
  notices: CampusNoticeRecord[];
}

const inFlightAdminProfiles = new Map<string, Promise<void>>();

export const campusApi = {
  /** Ensures the authenticated Google Admin has a persisted profile document in /admins/{uid}. */
  async ensureAdminProfile(preferredUsername?: string, preferredDisplayName?: string): Promise<void> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified || !user.email) return;

    const existingPromise = inFlightAdminProfiles.get(user.uid);
    if (existingPromise) {
      return existingPromise;
    }

    const run = (async () => {
      const adminRef = doc(db, 'admins', user.uid);
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(adminRef);
          if (snap.exists()) return;

          const emailPrefix = user.email?.split('@')[0] || 'campus.admin';
          const rawUsername = cleanText(preferredUsername || emailPrefix, 64) || 'campus.admin';
          const safeUsername = rawUsername.length >= 3 ? rawUsername : `adm${rawUsername}`;
          const displayName =
            cleanText(preferredDisplayName || user.displayName || 'Campus Administrator', 80) ||
            'Campus Administrator';

          tx.set(adminRef, {
            uid: user.uid,
            username: safeUsername,
            displayName,
            email: user.email,
            role: 'Campus Administrator',
            campus: 'Superior Group of Colleges — Kabirwala',
            createdAt: serverTimestamp(),
          });
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `admins/${user.uid}`);
      } finally {
        inFlightAdminProfiles.delete(user.uid);
      }
    })();

    inFlightAdminProfiles.set(user.uid, run);
    return run;
  },

  /** Batched initial/refresh loader for the entire dashboard workspace. */
  async getWorkspaceBundle(_token?: string): Promise<WorkspaceBundle> {
    requireAdminUid();
    const date = todayIso();

    const [
      classesRes,
      teachersRes,
      studentsRes,
      vouchersRes,
      examsRes,
      noticesRes,
      attendanceMarks,
    ] = await Promise.all([
      campusApi.getClasses(_token ?? ''),
      campusApi.getTeachers(_token ?? ''),
      campusApi.getStudents(_token ?? ''),
      campusApi.getFees(_token ?? ''),
      campusApi.getExams(_token ?? ''),
      campusApi.getNotices(_token ?? ''),
      (async (): Promise<Map<string, AttendanceMark>> => {
        const uid = requireAdminUid();
        const attQuery = isBootstrappedAdminUser()
          ? query(collection(db, 'attendance'), where('date', '==', date))
          : query(
              collection(db, 'attendance'),
              where('createdBy', '==', uid),
              where('date', '==', date),
            );
        try {
          const snap = await getDocs(attQuery);
          const map = new Map<string, AttendanceMark>();
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            const mark = d.mark as AttendanceMark;
            if (typeof d.studentId === 'string' && ALLOWED_ATTENDANCE_MARKS.includes(mark)) {
              map.set(d.studentId, mark);
            }
          });
          return map;
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, 'attendance');
        }
      })(),
    ]);

    const attendance = buildAttendanceSheet(studentsRes.students, attendanceMarks, date);
    const overview = computeOverview(
      classesRes.classes,
      teachersRes.teachers,
      studentsRes.students,
      vouchersRes.vouchers,
      attendance.entries,
      examsRes.exams,
      noticesRes.notices,
    );

    return {
      overview,
      classes: classesRes.classes,
      teachers: teachersRes.teachers,
      students: studentsRes.students,
      vouchers: vouchersRes.vouchers,
      attendance,
      exams: examsRes.exams,
      notices: noticesRes.notices,
    };
  },

  async getOverview(_token: string): Promise<CampusOverviewResponse> {
    const bundle = await campusApi.getWorkspaceBundle(_token);
    return bundle.overview;
  },

  // --- Classes ---
  async getClasses(_token: string): Promise<{ classes: ClassRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('classes'));
      const classes = snap.docs
        .map((d) => mapClassDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { classes };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'classes');
    }
  },

  async addClass(
    _token: string,
    payload: {
      name: string;
      section: string;
      shift: ClassShift;
      room: string;
    },
  ): Promise<{ classRecord: ClassRecord }> {
    const uid = requireAdminUid();
    const name = cleanText(payload.name, 80);
    const section = cleanText(payload.section, 32);
    const room = cleanText(payload.room, 40);
    const shift = payload.shift;

    if (!name || !section || !room || !ALLOWED_SHIFTS.includes(shift)) {
      throw new AuthApiError(
        'Class name, section, room, and shift (Morning/Evening) are required.',
        400,
      );
    }

    const classRef = doc(collection(db, 'classes'));
    const code = generateCode('CLS');

    try {
      await setDoc(classRef, {
        code,
        name,
        section,
        shift,
        room,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classes/${classRef.id}`);
    }

    return {
      classRecord: {
        id: classRef.id,
        code,
        name,
        section,
        shift,
        room,
        createdAt: new Date().toISOString(),
      },
    };
  },

  async removeClass(_token: string, classId: string): Promise<{ message: string }> {
    const uid = requireAdminUid();
    const cleanClassId = cleanText(classId, 128);
    if (!cleanClassId) {
      throw new AuthApiError('Valid class ID is required.', 400);
    }

    try {
      // Referential integrity check: disallow removing a class with enrolled students
      const studentQuery = isBootstrappedAdminUser()
        ? query(collection(db, 'students'), where('classId', '==', cleanClassId))
        : query(
            collection(db, 'students'),
            where('createdBy', '==', uid),
            where('classId', '==', cleanClassId),
          );
      const enrolledStudents = await getDocs(studentQuery);
      if (!enrolledStudents.empty) {
        throw new AuthApiError(
          'Cannot remove this class while students are still enrolled in it. Remove or reassign students first.',
          400,
        );
      }

      const teachersQuery = isBootstrappedAdminUser()
        ? query(collection(db, 'teachers'), where('classIds', 'array-contains', cleanClassId))
        : query(
            collection(db, 'teachers'),
            where('createdBy', '==', uid),
            where('classIds', 'array-contains', cleanClassId),
          );
      const examsQuery = isBootstrappedAdminUser()
        ? query(collection(db, 'examinations'), where('classId', '==', cleanClassId))
        : query(
            collection(db, 'examinations'),
            where('createdBy', '==', uid),
            where('classId', '==', cleanClassId),
          );
      const subjectsQuery = isBootstrappedAdminUser()
        ? query(collection(db, 'subjects'), where('classId', '==', cleanClassId))
        : query(
            collection(db, 'subjects'),
            where('createdBy', '==', uid),
            where('classId', '==', cleanClassId),
          );

      const [assignedTeachers, classExams, classSubjects] = await Promise.all([
        getDocs(teachersQuery),
        getDocs(examsQuery),
        getDocs(subjectsQuery),
      ]);

      const batch = writeBatch(db);
      assignedTeachers.forEach((teacherDoc) => {
        const currentIds = Array.isArray(teacherDoc.data().classIds)
          ? (teacherDoc.data().classIds as string[])
          : [];
        batch.update(teacherDoc.ref, {
          classIds: currentIds.filter((id) => id !== cleanClassId),
          updatedAt: serverTimestamp(),
        });
      });

      classExams.forEach((examDoc) => batch.delete(examDoc.ref));
      classSubjects.forEach((subjectDoc) => batch.delete(subjectDoc.ref));
      batch.delete(doc(db, 'classes', cleanClassId));

      await batch.commit();
      return { message: 'Class removed successfully.' };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.DELETE, `classes/${cleanClassId}`);
    }
  },

  // --- Teachers (Atomic unique employeeId lock + class assignment) ---
  async getTeachers(_token: string): Promise<{ teachers: TeacherRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('teachers'));
      const teachers = snap.docs
        .map((d) => mapTeacherDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { teachers };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'teachers');
    }
  },

  async addTeacher(
    _token: string,
    payload: {
      fullName: string;
      subject: string;
      qualification: string;
      phone: string;
      classIds: string[];
    },
  ): Promise<{ teacher: TeacherRecord }> {
    const uid = requireAdminUid();
    const fullName = cleanText(payload.fullName, 80);
    const subject = cleanText(payload.subject, 60);
    const qualification = cleanText(payload.qualification, 60);
    const phone = cleanText(payload.phone, 24);

    if (!fullName || !subject || !qualification || phone.length < 5) {
      throw new AuthApiError(
        'Teacher name, subject, qualification, and valid phone number are required.',
        400,
      );
    }

    // Verify all supplied classIds exist
    const { classes } = await campusApi.getClasses(_token);
    const validClassSet = new Set(classes.map((c) => c.id));
    const uniqueValidClassIds = Array.from(
      new Set(payload.classIds.filter((id) => validClassSet.has(id))),
    ).slice(0, 25);

    const employeeId = generateCode('EMP');
    const teacherRef = doc(collection(db, 'teachers'));
    const lockRef = doc(db, 'teacherEmployeeIds', employeeId);

    try {
      await runTransaction(db, async (tx) => {
        const existingLock = await tx.get(lockRef);
        if (existingLock.exists()) {
          throw new AuthApiError('Generated employee ID collided. Please retry.', 409);
        }

        tx.set(lockRef, {
          targetId: teacherRef.id,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });

        tx.set(teacherRef, {
          employeeId,
          fullName,
          subject,
          qualification,
          phone,
          classIds: uniqueValidClassIds,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.CREATE, `teachers/${teacherRef.id}`);
    }

    return {
      teacher: {
        id: teacherRef.id,
        employeeId,
        fullName,
        subject,
        qualification,
        phone,
        classIds: uniqueValidClassIds,
        createdAt: new Date().toISOString(),
      },
    };
  },

  async updateTeacherClasses(
    _token: string,
    teacherId: string,
    classIds: string[],
  ): Promise<{ teacher: TeacherRecord }> {
    requireAdminUid();
    const cleanTeacherId = cleanText(teacherId, 128);
    if (!cleanTeacherId) {
      throw new AuthApiError('Valid teacher ID is required.', 400);
    }

    const { classes } = await campusApi.getClasses(_token);
    const validClassSet = new Set(classes.map((c) => c.id));
    const uniqueValidClassIds = Array.from(
      new Set(classIds.filter((id) => validClassSet.has(id))),
    ).slice(0, 25);

    const teacherRef = doc(db, 'teachers', cleanTeacherId);
    try {
      await updateDoc(teacherRef, {
        classIds: uniqueValidClassIds,
        updatedAt: serverTimestamp(),
      });
      const updatedSnap = await getDoc(teacherRef);
      if (!updatedSnap.exists()) {
        throw new AuthApiError('Teacher not found.', 404);
      }
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);
      return { teacher: mapTeacherDoc(updatedSnap.id, updatedSnap.data()) };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.UPDATE, `teachers/${cleanTeacherId}`);
    }
  },

  async removeTeacher(_token: string, teacherId: string): Promise<{ message: string }> {
    requireAdminUid();
    const cleanTeacherId = cleanText(teacherId, 128);
    if (!cleanTeacherId) {
      throw new AuthApiError('Valid teacher ID is required.', 400);
    }

    const teacherRef = doc(db, 'teachers', cleanTeacherId);
    try {
      await runTransaction(db, async (tx) => {
        const teacherSnap = await tx.get(teacherRef);
        if (!teacherSnap.exists()) {
          throw new AuthApiError('Teacher not found.', 404);
        }
        const empId = String(teacherSnap.data().employeeId ?? '');
        tx.delete(teacherRef);
        if (empId) {
          tx.delete(doc(db, 'teacherEmployeeIds', empId));
        }
      });
      return { message: 'Teacher removed successfully.' };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.DELETE, `teachers/${cleanTeacherId}`);
    }
  },

  // --- Students (Atomic unique rollNo lock + class check + initial fee voucher) ---
  async getStudents(_token: string): Promise<{ students: StudentRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('students'));
      const students = snap.docs
        .map((d) => ({
          record: mapStudentDoc(d.id, d.data()),
          createdAt: timestampToIso(d.data().createdAt),
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => item.record);
      return { students };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
  },

  async addStudent(
    _token: string,
    payload: {
      fullName: string;
      fatherName: string;
      classId: string;
      phone: string;
      tuitionAmountPkr: number;
    },
  ): Promise<{ student: StudentRecord }> {
    const uid = requireAdminUid();
    const fullName = cleanText(payload.fullName, 80);
    const fatherName = cleanText(payload.fatherName, 80);
    const classId = cleanText(payload.classId, 128);
    const phone = cleanText(payload.phone, 24);
    const tuitionAmountPkr = Math.round(Number(payload.tuitionAmountPkr));

    if (
      !fullName ||
      !fatherName ||
      !classId ||
      phone.length < 5 ||
      !Number.isFinite(tuitionAmountPkr) ||
      tuitionAmountPkr < 0 ||
      tuitionAmountPkr > 500000
    ) {
      throw new AuthApiError(
        'Please complete all required student fields and select a valid class.',
        400,
      );
    }

    const rollNo = generateCode('SGC-KBW');
    const challanNo = generateCode('CH-2026');
    const enrolledDate = todayIso();
    const feeStatus: FeeStatus = tuitionAmountPkr > 0 ? 'Pending' : 'Paid';

    const classRef = doc(db, 'classes', classId);
    const rollLockRef = doc(db, 'studentRollNumbers', rollNo);
    const studentRef = doc(collection(db, 'students'));
    const voucherRef = doc(collection(db, 'feeVouchers'));

    let resolvedClassName = '';
    let resolvedSection = '';

    try {
      await runTransaction(db, async (tx) => {
        const [classSnap, rollLockSnap] = await Promise.all([
          tx.get(classRef),
          tx.get(rollLockRef),
        ]);

        if (!classSnap.exists()) {
          throw new AuthApiError(
            'Selected class does not exist. Please create a class first.',
            400,
          );
        }
        if (rollLockSnap.exists()) {
          throw new AuthApiError('Generated registration number collided. Please retry.', 409);
        }

        const cls = classSnap.data();
        resolvedClassName = String(cls.name ?? '');
        resolvedSection = String(cls.section ?? '');

        tx.set(rollLockRef, {
          targetId: studentRef.id,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });

        tx.set(studentRef, {
          rollNo,
          fullName,
          fatherName,
          classId,
          className: resolvedClassName,
          section: resolvedSection,
          phone,
          feeStatus,
          enrolledDate,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });

        if (tuitionAmountPkr > 0) {
          tx.set(voucherRef, {
            challanNo,
            studentId: studentRef.id,
            studentName: fullName,
            rollNo,
            className: `${resolvedClassName} (${resolvedSection})`,
            billingMonth: currentBillingMonth(),
            amountPkr: tuitionAmountPkr,
            dueDate: addDaysIso(10),
            status: 'Pending',
            paidAt: null,
            createdBy: uid,
            createdAt: serverTimestamp(),
          });
        }
      });
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.CREATE, `students/${studentRef.id}`);
    }

    return {
      student: {
        id: studentRef.id,
        rollNo,
        fullName,
        fatherName,
        classId,
        className: resolvedClassName,
        section: resolvedSection,
        phone,
        feeStatus,
        enrolledDate,
      },
    };
  },

  async removeStudent(_token: string, studentId: string): Promise<{ message: string }> {
    const uid = requireAdminUid();
    const cleanStudentId = cleanText(studentId, 128);
    if (!cleanStudentId) {
      throw new AuthApiError('Valid student ID is required.', 400);
    }

    const studentRef = doc(db, 'students', cleanStudentId);
    try {
      const studentSnap = await getDoc(studentRef);
      if (!studentSnap.exists()) {
        throw new AuthApiError('Student not found.', 404);
      }
      const rollNo = String(studentSnap.data().rollNo ?? '');

      const buildChildQuery = (colName: string) =>
        isBootstrappedAdminUser()
          ? query(collection(db, colName), where('studentId', '==', cleanStudentId))
          : query(
              collection(db, colName),
              where('createdBy', '==', uid),
              where('studentId', '==', cleanStudentId),
            );

      const [vouchersSnap, attendanceSnap, marksSnap] = await Promise.all([
        getDocs(buildChildQuery('feeVouchers')),
        getDocs(buildChildQuery('attendance')),
        getDocs(buildChildQuery('examinationMarks')),
      ]);

      const batch = writeBatch(db);
      vouchersSnap.forEach((d) => batch.delete(d.ref));
      attendanceSnap.forEach((d) => batch.delete(d.ref));
      marksSnap.forEach((d) => batch.delete(d.ref));
      if (rollNo) {
        batch.delete(doc(db, 'studentRollNumbers', rollNo));
      }
      batch.delete(studentRef);

      await batch.commit();
      return { message: 'Student removed successfully.' };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.DELETE, `students/${cleanStudentId}`);
    }
  },

  // --- Fee Ledger & Immutable Fee Transactions ---
  async getFees(_token: string): Promise<{ vouchers: FeeVoucherRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('feeVouchers'));
      const vouchers = snap.docs
        .map((d) => ({
          record: mapVoucherDoc(d.id, d.data()),
          createdAt: timestampToIso(d.data().createdAt),
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => item.record);
      return { vouchers };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'feeVouchers');
    }
  },

  async collectVoucher(_token: string, voucherId: string): Promise<{ voucher: FeeVoucherRecord }> {
    const uid = requireAdminUid();
    const cleanVoucherId = cleanText(voucherId, 128);
    if (!cleanVoucherId) {
      throw new AuthApiError('Valid voucher ID is required.', 400);
    }

    const voucherRef = doc(db, 'feeVouchers', cleanVoucherId);
    const paidDate = todayIso();

    try {
      const preSnap = await getDoc(voucherRef);
      if (!preSnap.exists()) {
        throw new AuthApiError('Fee voucher not found.', 404);
      }
      const preVoucher = mapVoucherDoc(preSnap.id, preSnap.data());
      if (preVoucher.status === 'Paid') {
        return { voucher: preVoucher };
      }

      // Check whether this student has any OTHER unpaid vouchers
      const studentVouchersQuery = isBootstrappedAdminUser()
        ? query(collection(db, 'feeVouchers'), where('studentId', '==', preVoucher.studentId))
        : query(
            collection(db, 'feeVouchers'),
            where('createdBy', '==', uid),
            where('studentId', '==', preVoucher.studentId),
          );
      const studentVouchersSnap = await getDocs(studentVouchersQuery);
      const hasOtherUnpaid = studentVouchersSnap.docs.some(
        (d) => d.id !== cleanVoucherId && d.data().status !== 'Paid',
      );

      const studentRef = doc(db, 'students', preVoucher.studentId);
      const txRef = doc(collection(db, 'feeTransactions'));

      await runTransaction(db, async (tx) => {
        const [vSnap, sSnap] = await Promise.all([tx.get(voucherRef), tx.get(studentRef)]);
        if (!vSnap.exists()) {
          throw new AuthApiError('Fee voucher not found.', 404);
        }
        const vData = vSnap.data();
        if (vData.status === 'Paid') {
          return;
        }

        tx.update(voucherRef, {
          status: 'Paid',
          paidAt: paidDate,
          updatedAt: serverTimestamp(),
        });

        const amountPkr = Number(vData.amountPkr ?? 0);
        if (amountPkr > 0) {
          tx.set(txRef, {
            voucherId: cleanVoucherId,
            studentId: String(vData.studentId),
            challanNo: String(vData.challanNo),
            amountPkr,
            paidDate,
            recordedBy: uid,
            createdAt: serverTimestamp(),
          });
        }

        if (!hasOtherUnpaid && sSnap.exists()) {
          tx.update(studentRef, {
            feeStatus: 'Paid',
            updatedAt: serverTimestamp(),
          });
        }
      });

      return {
        voucher: {
          ...preVoucher,
          status: 'Paid',
          paidAt: paidDate,
        },
      };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.UPDATE, `feeVouchers/${cleanVoucherId}`);
    }
  },

  async getFeeTransactions(): Promise<{ transactions: FeeTransactionRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('feeTransactions', 'recordedBy'));
      const transactions: FeeTransactionRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          voucherId: String(data.voucherId ?? ''),
          studentId: String(data.studentId ?? ''),
          challanNo: String(data.challanNo ?? ''),
          amountPkr: Number(data.amountPkr ?? 0),
          paidDate: String(data.paidDate ?? ''),
          recordedBy: String(data.recordedBy ?? ''),
        };
      });
      return { transactions };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'feeTransactions');
    }
  },

  // --- Daily Attendance ---
  async getAttendance(_token: string): Promise<AttendanceSheetResponse> {
    const uid = requireAdminUid();
    const date = todayIso();

    try {
      const [{ students }, attSnap] = await Promise.all([
        campusApi.getStudents(_token),
        getDocs(
          isBootstrappedAdminUser()
            ? query(collection(db, 'attendance'), where('date', '==', date))
            : query(
                collection(db, 'attendance'),
                where('createdBy', '==', uid),
                where('date', '==', date),
              ),
        ),
      ]);

      const savedMarks = new Map<string, AttendanceMark>();
      attSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const mark = d.mark as AttendanceMark;
        if (typeof d.studentId === 'string' && ALLOWED_ATTENDANCE_MARKS.includes(mark)) {
          savedMarks.set(d.studentId, mark);
        }
      });

      return buildAttendanceSheet(students, savedMarks, date);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'attendance');
    }
  },

  async saveAttendance(
    _token: string,
    entries: Array<{ studentId: string; mark: AttendanceMark }>,
  ): Promise<AttendanceSheetResponse> {
    const uid = requireAdminUid();
    if (!Array.isArray(entries) || entries.length === 0 || entries.length > 450) {
      throw new AuthApiError('Provide a valid list of attendance entries.', 400);
    }

    const date = todayIso();
    try {
      const [{ students }, existingSnap] = await Promise.all([
        campusApi.getStudents(_token),
        getDocs(
          isBootstrappedAdminUser()
            ? query(collection(db, 'attendance'), where('date', '==', date))
            : query(
                collection(db, 'attendance'),
                where('createdBy', '==', uid),
                where('date', '==', date),
              ),
        ),
      ]);

      const studentById = new Map(students.map((s) => [s.id, s]));
      const existingDocIds = new Set(existingSnap.docs.map((d) => d.id));
      const updatedMarks = new Map<string, AttendanceMark>();
      existingSnap.forEach((d) => {
        const mark = d.data().mark as AttendanceMark;
        if (typeof d.data().studentId === 'string' && ALLOWED_ATTENDANCE_MARKS.includes(mark)) {
          updatedMarks.set(d.data().studentId, mark);
        }
      });

      const batch = writeBatch(db);
      for (const entry of entries) {
        if (!ALLOWED_ATTENDANCE_MARKS.includes(entry.mark)) {
          throw new AuthApiError('Invalid attendance status.', 400);
        }
        const stu = studentById.get(entry.studentId);
        if (!stu) continue;

        const attId = `${date}_${stu.id}`;
        const attRef = doc(db, 'attendance', attId);
        updatedMarks.set(stu.id, entry.mark);

        if (existingDocIds.has(attId)) {
          batch.update(attRef, {
            mark: entry.mark,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(attRef, {
            date,
            studentId: stu.id,
            rollNo: stu.rollNo,
            fullName: stu.fullName,
            classId: stu.classId,
            className: stu.className,
            section: stu.section,
            mark: entry.mark,
            createdBy: uid,
            createdAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);
      return buildAttendanceSheet(students, updatedMarks, date);
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.WRITE, 'attendance');
    }
  },

  // --- Examinations ---
  async getExams(_token: string): Promise<{ exams: ExamScheduleRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('examinations'));
      const exams = snap.docs
        .map((d) => mapExamDoc(d.id, d.data()))
        .sort((a, b) => a.examDate.localeCompare(b.examDate));
      return { exams };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'examinations');
    }
  },

  async addExam(
    _token: string,
    payload: {
      title: string;
      classId: string;
      subject: string;
      examDate: string;
      timeSlot: string;
      room: string;
      invigilator: string;
    },
  ): Promise<{ exam: ExamScheduleRecord }> {
    const uid = requireAdminUid();
    const title = cleanText(payload.title, 80);
    const classId = cleanText(payload.classId, 128);
    const subject = cleanText(payload.subject, 80);
    const examDate = cleanText(payload.examDate, 10);
    const timeSlot = cleanText(payload.timeSlot, 40);
    const room = cleanText(payload.room, 60);
    const invigilator = cleanText(payload.invigilator, 80);

    if (
      !title ||
      !classId ||
      !subject ||
      !/^\d{4}-\d{2}-\d{2}$/.test(examDate) ||
      !timeSlot ||
      !room ||
      !invigilator
    ) {
      throw new AuthApiError('All examination schedule fields and a valid date are required.', 400);
    }

    try {
      const classSnap = await getDoc(doc(db, 'classes', classId));
      if (!classSnap.exists()) {
        throw new AuthApiError('Selected class does not exist.', 400);
      }
      const cls = classSnap.data();
      const className = `${String(cls.name ?? '')} (${String(cls.section ?? '')})`;

      const examRef = doc(collection(db, 'examinations'));
      await setDoc(examRef, {
        title,
        classId,
        className,
        subject,
        examDate,
        timeSlot,
        room,
        invigilator,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);

      return {
        exam: {
          id: examRef.id,
          title,
          classId,
          className,
          subject,
          examDate,
          timeSlot,
          room,
          invigilator,
        },
      };
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      handleFirestoreError(error, OperationType.CREATE, 'examinations');
    }
  },

  async removeExam(_token: string, examId: string): Promise<{ message: string }> {
    const uid = requireAdminUid();
    const cleanExamId = cleanText(examId, 128);
    if (!cleanExamId) {
      throw new AuthApiError('Valid exam ID is required.', 400);
    }

    try {
      const marksQuery = isBootstrappedAdminUser()
        ? query(collection(db, 'examinationMarks'), where('examId', '==', cleanExamId))
        : query(
            collection(db, 'examinationMarks'),
            where('createdBy', '==', uid),
            where('examId', '==', cleanExamId),
          );
      const marksSnap = await getDocs(marksQuery);
      const batch = writeBatch(db);
      marksSnap.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, 'examinations', cleanExamId));
      await batch.commit();
      return { message: 'Exam removed successfully.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `examinations/${cleanExamId}`);
    }
  },

  // --- Campus Notices ---
  async getNotices(_token: string): Promise<{ notices: CampusNoticeRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('campusNotices'));
      const notices = snap.docs
        .map((d) => ({
          record: mapNoticeDoc(d.id, d.data()),
          createdAt: timestampToIso(d.data().createdAt),
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => item.record);
      return { notices };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'campusNotices');
    }
  },

  async addNotice(
    _token: string,
    payload: {
      title: string;
      category: NoticeCategory;
      summary: string;
    },
  ): Promise<{ notice: CampusNoticeRecord }> {
    const uid = requireAdminUid();
    const title = cleanText(payload.title, 100);
    const summary = cleanText(payload.summary, 400);
    const category = payload.category;

    if (!title || !summary || !ALLOWED_NOTICE_CATEGORIES.includes(category)) {
      throw new AuthApiError('Title, category, and notice summary are required.', 400);
    }

    const publishedAt = todayIso();
    const noticeRef = doc(collection(db, 'campusNotices'));
    try {
      await setDoc(noticeRef, {
        title,
        category,
        summary,
        publishedAt,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      await mobilePortalApi.syncAllViewerEmails().catch(() => undefined);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `campusNotices/${noticeRef.id}`);
    }

    return {
      notice: {
        id: noticeRef.id,
        title,
        category,
        publishedAt,
        summary,
      },
    };
  },

  async removeNotice(_token: string, noticeId: string): Promise<{ message: string }> {
    requireAdminUid();
    const cleanNoticeId = cleanText(noticeId, 128);
    if (!cleanNoticeId) {
      throw new AuthApiError('Valid notice ID is required.', 400);
    }

    try {
      await deleteDoc(doc(db, 'campusNotices', cleanNoticeId));
      return { message: 'Notice removed successfully.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `campusNotices/${cleanNoticeId}`);
    }
  },

  // --- Subjects, Examination Marks, and Parent Accounts (Blueprint Collection Operations) ---
  async getSubjects(): Promise<{ subjects: SubjectRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('subjects'));
      return {
        subjects: snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code ?? ''),
            name: String(data.name ?? ''),
            classId: String(data.classId ?? ''),
            teacherId: typeof data.teacherId === 'string' ? data.teacherId : undefined,
          };
        }),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'subjects');
    }
  },

  async addSubject(payload: {
    name: string;
    classId: string;
    teacherId?: string;
  }): Promise<{ subject: SubjectRecord }> {
    const uid = requireAdminUid();
    const name = cleanText(payload.name, 80);
    const classId = cleanText(payload.classId, 128);
    const code = generateCode('SUB');
    const ref = doc(collection(db, 'subjects'));

    try {
      await setDoc(ref, {
        code,
        name,
        classId,
        ...(payload.teacherId ? { teacherId: cleanText(payload.teacherId, 128) } : {}),
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      return {
        subject: { id: ref.id, code, name, classId, teacherId: payload.teacherId },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subjects/${ref.id}`);
    }
  },

  async getExamMarks(examId: string): Promise<{ marks: ExamMarkRecord[] }> {
    const uid = requireAdminUid();
    const cleanExamId = cleanText(examId, 128);
    try {
      const q = isBootstrappedAdminUser()
        ? query(collection(db, 'examinationMarks'), where('examId', '==', cleanExamId))
        : query(
            collection(db, 'examinationMarks'),
            where('createdBy', '==', uid),
            where('examId', '==', cleanExamId),
          );
      const snap = await getDocs(q);
      return {
        marks: snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            examId: String(data.examId ?? ''),
            studentId: String(data.studentId ?? ''),
            obtainedMarks: Number(data.obtainedMarks ?? 0),
            totalMarks: Number(data.totalMarks ?? 100),
            grade: String(data.grade ?? ''),
          };
        }),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'examinationMarks');
    }
  },

  async saveExamMark(payload: {
    examId: string;
    studentId: string;
    obtainedMarks: number;
    totalMarks: number;
    grade: string;
  }): Promise<{ mark: ExamMarkRecord }> {
    const uid = requireAdminUid();
    const markId = `${cleanText(payload.examId, 60)}_${cleanText(payload.studentId, 60)}`;
    const markRef = doc(db, 'examinationMarks', markId);

    try {
      const existing = await getDoc(markRef);
      if (existing.exists()) {
        await updateDoc(markRef, {
          obtainedMarks: payload.obtainedMarks,
          totalMarks: payload.totalMarks,
          grade: cleanText(payload.grade, 8),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(markRef, {
          examId: cleanText(payload.examId, 128),
          studentId: cleanText(payload.studentId, 128),
          obtainedMarks: payload.obtainedMarks,
          totalMarks: payload.totalMarks,
          grade: cleanText(payload.grade, 8),
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      return {
        mark: {
          id: markId,
          examId: payload.examId,
          studentId: payload.studentId,
          obtainedMarks: payload.obtainedMarks,
          totalMarks: payload.totalMarks,
          grade: cleanText(payload.grade, 8),
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `examinationMarks/${markId}`);
    }
  },

  async getParentAccounts(): Promise<{ parents: ParentAccountRecord[] }> {
    try {
      const snap = await getDocs(scopedQuery('parentAccounts'));
      return {
        parents: snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fullName: String(data.fullName ?? ''),
            phone: String(data.phone ?? ''),
            email: typeof data.email === 'string' ? data.email : undefined,
            studentIds: Array.isArray(data.studentIds) ? data.studentIds.map(String) : [],
          };
        }),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'parentAccounts');
    }
  },

  async addParentAccount(payload: {
    fullName: string;
    phone: string;
    email?: string;
    studentIds: string[];
  }): Promise<{ parent: ParentAccountRecord }> {
    const uid = requireAdminUid();
    const ref = doc(collection(db, 'parentAccounts'));
    const fullName = cleanText(payload.fullName, 80);
    const phone = cleanText(payload.phone, 24);
    const email = payload.email ? cleanText(payload.email, 120) : undefined;
    const studentIds = Array.from(new Set(payload.studentIds)).slice(0, 10);

    try {
      await setDoc(ref, {
        fullName,
        phone,
        ...(email ? { email } : {}),
        studentIds,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      return {
        parent: { id: ref.id, fullName, phone, email, studentIds },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `parentAccounts/${ref.id}`);
    }
  },
};
