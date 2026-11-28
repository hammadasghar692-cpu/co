# COLLEGE PRO — Security Specification & Data Invariants

## 1. Data Invariants

1. **Zero-Trust Admin Boundary**: Only email-verified Campus Administrators (the bootstrapped administrator `hammadasghar692@gmail.com` or UIDs explicitly registered in `/admins/{uid}`) may read or mutate campus records. Unauthenticated users and unverified emails are strictly denied.
2. **Unique Student Registration Number**: Every student document created in `/students/{studentId}` must atomically claim a unique lock document in `/studentRollNumbers/{rollNo}` within the same Firestore transaction (`existsAfter` invariant).
3. **Unique Teacher Employee ID**: Every teacher document created in `/teachers/{teacherId}` must atomically claim a unique lock document in `/teacherEmployeeIds/{employeeId}` within the same Firestore transaction (`existsAfter` invariant).
4. **Relational Class Integrity**:
   - Students must reference an existing class document in `/classes/{classId}`.
   - Subjects must reference an existing class document in `/classes/{classId}`.
   - Examinations must reference an existing class document in `/classes/{classId}`.
   - Daily Attendance must reference both an existing student in `/students/{studentId}` and an existing class in `/classes/{classId}`.
   - Examination Marks must reference both an existing examination in `/examinations/{examId}` and an existing student in `/students/{studentId}`.
5. **Atomic Fee Ledger & Immutable Audit Trail**:
   - Fee vouchers must reference a valid student (existing or atomically created in the same admission transaction via `existsAfter`).
   - Collecting a fee updates `/feeVouchers/{voucherId}` to `status: "Paid"` and atomically appends an immutable record in `/feeTransactions/{transactionId}` (`update` and `delete` permanently denied).
6. **PII Isolation & Query Enforcement**:
   - All collections containing phone numbers, emails, or personal student/parent records restrict `get` and `list` strictly to verified Campus Administrators without delegating filtering to the client and without `get()`/`exists()` lookups inside `allow list`.
7. **Temporal & Schema Integrity**:
   - `createdAt` must equal `request.time` on creation and remain immutable on updates.
   - `createdBy` must equal `request.auth.uid` on creation and remain immutable on updates.
   - Every string field enforces strict `.size()` limits, every ID enforces `^[a-zA-Z0-9_\-]+$`, and every array enforces a hard ceiling (`classIds.size() <= 25`, `studentIds.size() <= 10`).

---

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Unauthenticated Student Read**: Anonymous client attempts `get /students/stu_1`.
2. **Unverified Admin Email Spoof**: Signed-in user with `email: "hammadasghar692@gmail.com"` and `email_verified: false` attempts `create /classes/cls_1`.
3. **Self-Assigned Admin Escalation**: Non-admin user attempts `create /admins/{uid}` with `role: "Campus Administrator"`.
4. **Shadow Ghost Field Injection**: Admin attempts `create /classes/cls_1` including extra field `isSuperAdmin: true`.
5. **Oversized Document ID Poisoning**: Admin attempts `create /classes/{200_char_id}` with invalid characters `$bad/id`.
6. **Orphan Student Without Valid Class**: Admin attempts `create /students/stu_1` referencing nonexistent `classId: "cls_nonexistent"`.
7. **Student Created Without Unique Roll Number Lock**: Admin attempts `create /students/stu_1` without atomically writing `/studentRollNumbers/{rollNo}`.
8. **Teacher Created Without Unique Employee ID Lock**: Admin attempts `create /teachers/tch_1` without atomically writing `/teacherEmployeeIds/{employeeId}`.
9. **Teacher Class Array Overflow (Denial of Wallet)**: Admin attempts `update /teachers/tch_1` setting `classIds` with 26 items (limit 25).
10. **Immutable Audit Tampering**: Admin attempts `update` or `delete` on `/feeTransactions/tx_1`.
11. **Backdated Timestamp Forgery**: Admin attempts `create /campusNotices/not_1` with client-forged `createdAt` instead of `serverTimestamp()`.
12. **PII List Scraping by Non-Admin**: Authenticated regular user attempts `list /students` or `list /parentAccounts`.
