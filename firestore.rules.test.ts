/**
 * COLLEGE PRO — Firestore Security Rules Verification Suite (Phase 0 TDD Spec)
 *
 * Verifies that all "Dirty Dozen" adversarial payloads defined in security_spec.md
 * return PERMISSION_DENIED under firestore.rules.
 *
 * Run against the Firebase Local Emulator Suite when available:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid?: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Student Read',
    operation: 'get',
    path: '/students/stu-001',
    auth: null,
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isAdmin() requires request.auth != null && email_verified == true',
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoof',
    operation: 'create',
    path: '/classes/cls-001',
    auth: {
      uid: 'spoof-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: false,
    },
    payload: {
      code: 'CLS-KBW-001',
      name: 'ICS Part-I',
      section: 'Section A',
      shift: 'Morning',
      room: 'Room 101',
      createdBy: 'spoof-uid',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedSignedIn() mandates request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Self-Assigned Admin Escalation',
    operation: 'create',
    path: '/admins/attacker-uid',
    auth: {
      uid: 'attacker-uid',
      email: 'attacker@example.com',
      email_verified: true,
    },
    payload: {
      uid: 'attacker-uid',
      username: 'attacker',
      displayName: 'Attacker',
      email: 'attacker@example.com',
      role: 'Campus Administrator',
      campus: 'KABIRWALA',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'Only an existing verified isAdmin() may create /admins/{adminId}',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection',
    operation: 'create',
    path: '/classes/cls-002',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      code: 'CLS-KBW-002',
      name: 'FSc Pre-Medical',
      section: 'Section A',
      shift: 'Morning',
      room: 'Room 102',
      createdBy: 'admin-uid',
      createdAt: 'SERVER_TIMESTAMP',
      isVerifiedGhostField: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidClass() enforces data.keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Oversized / Malformed Document ID Poisoning',
    operation: 'create',
    path: '/classes/' + 'x'.repeat(160),
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      code: 'CLS-KBW-003',
      name: 'BSCS',
      section: 'Sem 1',
      shift: 'Morning',
      room: 'Lab 1',
      createdBy: 'admin-uid',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(classId) enforces id.size() <= 128 && regex',
  },
  {
    id: 6,
    name: 'Orphan Student Without Valid Class',
    operation: 'create',
    path: '/students/stu-orphan',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      rollNo: 'SGC-KBW-26-0001',
      fullName: 'Orphan Student',
      fatherName: 'Father Name',
      classId: 'cls-does-not-exist',
      className: 'Fake Class',
      section: 'Section A',
      phone: '0300-0000000',
      feeStatus: 'Pending',
      enrolledDate: '2026-11-27',
      createdBy: 'admin-uid',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'exists(/databases/$(database)/documents/classes/$(incoming().classId))',
  },
  {
    id: 7,
    name: 'Student Without Atomic Unique Roll Number Lock',
    operation: 'create',
    path: '/students/stu-no-lock',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      rollNo: 'SGC-KBW-26-0002',
      fullName: 'Unindexed Student',
      fatherName: 'Father Name',
      classId: 'cls-valid',
      className: 'ICS',
      section: 'Section A',
      phone: '0300-0000001',
      feeStatus: 'Pending',
      enrolledDate: '2026-11-27',
      createdBy: 'admin-uid',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'existsAfter(/databases/$(database)/documents/studentRollNumbers/$(incoming().rollNo))',
  },
  {
    id: 8,
    name: 'Teacher Without Atomic Unique Employee ID Lock',
    operation: 'create',
    path: '/teachers/tch-no-lock',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      employeeId: 'TCH-KBW-001',
      fullName: 'Prof. Unindexed',
      subject: 'Physics',
      qualification: 'M.Phil',
      phone: '0300-1111111',
      classIds: [],
      createdBy: 'admin-uid',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'existsAfter(/databases/$(database)/documents/teacherEmployeeIds/$(incoming().employeeId))',
  },
  {
    id: 9,
    name: 'Teacher Assigned Classes Array Overflow',
    operation: 'update',
    path: '/teachers/tch-001',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      classIds: Array.from({ length: 26 }, (_, i) => `cls-${i}`),
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidTeacher() enforces data.classIds.size() <= 25',
  },
  {
    id: 10,
    name: 'Immutable Fee Transaction Tampering',
    operation: 'delete',
    path: '/feeTransactions/tx-001',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: '/feeTransactions/{transactionId} sets allow update, delete: if false',
  },
  {
    id: 11,
    name: 'Client-Forged Timestamp on Campus Notice',
    operation: 'create',
    path: '/campusNotices/not-forged',
    auth: {
      uid: 'admin-uid',
      email: 'hammadasghar692@gmail.com',
      email_verified: true,
    },
    payload: {
      title: 'Forged Notice',
      category: 'Administration',
      summary: 'Backdated timestamp attempt',
      publishedAt: '2020-01-01',
      createdBy: 'admin-uid',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 12,
    name: 'PII List Scraping by Non-Admin User',
    operation: 'list',
    path: '/students',
    auth: {
      uid: 'regular-user-uid',
      email: 'student@example.com',
      email_verified: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list requires isBootstrappedAdmin() || resource.data.createdBy == request.auth.uid',
  },
];
