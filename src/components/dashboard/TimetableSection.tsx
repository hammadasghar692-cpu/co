import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { mobilePortalApi, WEEK_DAYS } from '../../services/mobilePortalApi';
import { AuthApiError } from '../../types/auth';
import type {
  ClassRecord,
  ClassTimetableRecord,
  DayOfWeek,
  TeacherRecord,
} from '../../types/campus';

interface TimetableSectionProps {
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  onGoToClasses: () => void;
}

export function TimetableSection({
  classes,
  teachers,
  onGoToClasses,
}: TimetableSectionProps) {
  const [slots, setSlots] = useState<ClassTimetableRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');

  const [classId, setClassId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>('Monday');
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('09:15');
  const [subject, setSubject] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [room, setRoom] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const loadTimetables = useCallback(async () => {
    try {
      const res = await mobilePortalApi.getTimetables();
      setSlots(res.slots);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTimetables();
  }, [loadTimetables]);

  useEffect(() => {
    if (!classId && classes.length > 0) {
      setClassId(classes[0].id);
      setRoom(classes[0].room);
    }
  }, [classes, classId]);

  useEffect(() => {
    if (!teacherName && teachers.length > 0) {
      setTeacherName(teachers[0].fullName);
    }
  }, [teachers, teacherName]);

  const handleClassSelect = (nextClassId: string) => {
    setClassId(nextClassId);
    const cls = classes.find((c) => c.id === nextClassId);
    if (cls && !room.trim()) {
      setRoom(cls.room);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!classId || !subject.trim() || !teacherName.trim() || !room.trim()) {
      setFormError('Complete class, subject, teacher, time slot, and room before saving.');
      return;
    }

    setIsSaving(true);
    try {
      await mobilePortalApi.addTimetableSlot({
        classId,
        dayOfWeek,
        startTime,
        endTime,
        subject: subject.trim(),
        teacherName: teacherName.trim(),
        room: room.trim(),
      });
      await loadTimetables();
      setSubject('');
      setFormSuccess('Class timetable period saved and published to COLLEGE PRO MOBILE.');
    } catch (err) {
      setFormError(err instanceof AuthApiError ? err.message : 'Unable to save timetable slot.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (slotId: string) => {
    setDeletingId(slotId);
    try {
      await mobilePortalApi.removeTimetableSlot(slotId);
      await loadTimetables();
    } finally {
      setDeletingId(null);
    }
  };

  const filteredSlots =
    selectedClassFilter === 'all'
      ? slots
      : slots.filter((slot) => slot.classId === selectedClassFilter);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-600">Loading class timetables...</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Weekly Schedule Table */}
      <section className="xl:col-span-7 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Weekly Class Timetables
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Displayed live in Student, Parent, and Teacher mobile schedules
            </p>
          </div>
          <select
            value={selectedClassFilter}
            onChange={(e) => setSelectedClassFilter(e.target.value)}
            aria-label="Filter timetable by class"
            className="h-9 rounded-lg border border-slate-200 bg-[#FAFCFB] px-3 text-xs font-semibold text-slate-700 focus:border-emerald-700 focus:outline-none"
          >
            <option value="all">All Classes ({slots.length})</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name} ({cls.section})
              </option>
            ))}
          </select>
        </div>

        {filteredSlots.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <CalendarClock className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-slate-900">No Timetable Periods Scheduled</p>
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
              {classes.length === 0
                ? 'Create campus classes first before scheduling weekly timetable slots.'
                : 'Add weekly subject periods on the right so Students can view their Class Timetable in COLLEGE PRO MOBILE.'}
            </p>
            {classes.length === 0 && (
              <button
                type="button"
                onClick={onGoToClasses}
                className="btn-emerald-3d mt-4 h-9 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Create Class First
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-emerald-950/8 bg-[#FAFCFB] text-xs font-semibold text-slate-500">
                  <th className="py-3 pl-6 pr-3">Day & Time</th>
                  <th className="py-3 px-3">Subject & Class</th>
                  <th className="py-3 px-3">Teacher & Room</th>
                  <th className="py-3 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {filteredSlots.map((slot) => (
                  <tr key={slot.id} className="hover:bg-emerald-50/35 transition-colors">
                    <td className="py-3.5 pl-6 pr-3 whitespace-nowrap">
                      <p className="text-xs font-semibold text-emerald-900">{slot.dayOfWeek}</p>
                      <p className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-500 tabular-nums">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {slot.startTime} – {slot.endTime}
                        </span>
                      </p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-slate-900">{slot.subject}</p>
                      <p className="text-xs text-slate-500">{slot.className}</p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="text-xs font-medium text-slate-800">{slot.teacherName}</p>
                      <p className="text-xs text-slate-500">{slot.room}</p>
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={deletingId === slot.id}
                        onClick={() => void handleDelete(slot.id)}
                        aria-label={`Remove ${slot.subject}`}
                        className="h-8 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Right 5 cols: Add Period Form */}
      <section className="xl:col-span-5 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/8 bg-[#FAFCFB]">
          <h2 className="font-display text-base font-bold text-slate-900">Add Timetable Period</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign a weekly lecture slot to a class and teacher
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Class</label>
            <select
              required
              value={classId}
              onChange={(e) => handleClassSelect(e.target.value)}
              disabled={classes.length === 0}
              className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none disabled:bg-slate-50"
            >
              {classes.length === 0 ? (
                <option value="">No classes available</option>
              ) : (
                classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.section}) · {c.shift}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Day</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value as DayOfWeek)}
                className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
              >
                {WEEK_DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Start</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-mono focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">End</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-mono focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Computer Science"
              className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Teacher</label>
              <input
                type="text"
                required
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Teacher name"
                className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Room / Lab</label>
              <input
                type="text"
                required
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g. Room 104"
                className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving || classes.length === 0}
            className="btn-emerald-3d w-full h-11 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving Period...</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Timetable Slot</span>
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
