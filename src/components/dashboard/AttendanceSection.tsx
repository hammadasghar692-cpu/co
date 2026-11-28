import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Save, UserCheck } from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError } from '../../types/auth';
import type { AttendanceMark, AttendanceSheetResponse, ClassRecord } from '../../types/campus';

const MARKS: AttendanceMark[] = ['Present', 'Absent', 'Leave'];

interface AttendanceSectionProps {
  token: string;
  sheet: AttendanceSheetResponse;
  classes: ClassRecord[];
  onDataChanged: () => Promise<void>;
  onGoToStudents: () => void;
}

export function AttendanceSection({
  token,
  sheet,
  classes,
  onDataChanged,
  onGoToStudents,
}: AttendanceSectionProps) {
  const [draftMarks, setDraftMarks] = useState<Record<string, AttendanceMark>>({});
  const [classFilter, setClassFilter] = useState<string>('All');
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, AttendanceMark> = {};
    for (const entry of sheet.entries) {
      next[entry.studentId] = entry.mark;
    }
    setDraftMarks(next);
  }, [sheet]);

  const filteredEntries = useMemo(() => {
    if (classFilter === 'All') return sheet.entries;
    return sheet.entries.filter((e) => e.classId === classFilter);
  }, [sheet.entries, classFilter]);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (const entry of filteredEntries) {
      const m = draftMarks[entry.studentId] ?? entry.mark;
      if (m === 'Present') present += 1;
      else if (m === 'Absent') absent += 1;
      else leave += 1;
    }
    return { present, absent, leave, total: filteredEntries.length };
  }, [filteredEntries, draftMarks]);

  const handleSave = async () => {
    if (sheet.entries.length === 0) return;
    setIsSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      const payload = sheet.entries.map((entry) => ({
        studentId: entry.studentId,
        mark: draftMarks[entry.studentId] ?? entry.mark,
      }));
      await campusApi.saveAttendance(token, payload);
      await onDataChanged();
      setSavedNotice(`Daily attendance saved for ${sheet.date}.`);
    } catch (err) {
      setErrorMsg(err instanceof AuthApiError ? err.message : 'Unable to save attendance.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div>
            <p className="text-xs font-medium text-slate-500">Attendance Register Date</p>
            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
              {sheet.date}
            </p>
          </div>
          <span aria-hidden="true" className="h-8 w-px bg-emerald-950/10 hidden sm:block" />
          <div className="flex items-center gap-4 text-xs font-semibold tabular-nums">
            <span className="text-emerald-700">Present: {summary.present}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="text-red-600">Absent: {summary.absent}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="text-amber-700">Leave: {summary.leave}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <select
            aria-label="Filter register by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="input-enterprise h-10 rounded-xl border border-slate-300/90 bg-white px-3.5 text-sm font-medium text-slate-700 focus:border-emerald-700 focus:outline-none"
          >
            <option value="All">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.section})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isSaving || sheet.entries.length === 0}
            onClick={() => void handleSave()}
            className="btn-emerald-3d h-10 rounded-xl px-4 text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Attendance</span>
              </>
            )}
          </button>
        </div>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        {sheet.entries.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <UserCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Attendance Register Empty
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Add students to your classes first so you can record daily Present, Absent,
              and Leave attendance here.
            </p>
            <button
              type="button"
              onClick={onGoToStudents}
              className="btn-emerald-3d mt-5 h-10 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
            >
              Go to Students
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-3">Roll No</th>
                  <th className="py-3.5 px-3">Student Name</th>
                  <th className="py-3.5 px-3">Class & Section</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Attendance Mark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {filteredEntries.map((entry) => {
                  const current = draftMarks[entry.studentId] ?? entry.mark;
                  return (
                    <tr key={entry.studentId} className="hover:bg-emerald-50/30 transition-colors">
                      <td className="py-3 pl-6 pr-3 font-mono text-xs font-medium text-emerald-900 tabular-nums whitespace-nowrap">
                        {entry.rollNo}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">{entry.fullName}</td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {entry.className} · {entry.section}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 rounded-lg bg-[#F4F7F5] p-1">
                          {MARKS.map((option) => {
                            const active = current === option;
                            const activeStyle =
                              option === 'Present'
                                ? 'bg-emerald-700 text-white'
                                : option === 'Absent'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-600 text-white';
                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() => {
                                  setSavedNotice(null);
                                  setDraftMarks((prev) => ({
                                    ...prev,
                                    [entry.studentId]: option,
                                  }));
                                }}
                                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                                  active
                                    ? activeStyle
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {option}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
