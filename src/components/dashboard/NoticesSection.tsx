import { useState, type FormEvent } from 'react';
import { AlertCircle, Bell, CheckCircle2, Loader2, Send, Trash2 } from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError } from '../../types/auth';
import type { CampusNoticeRecord, NoticeCategory } from '../../types/campus';

const CATEGORIES: NoticeCategory[] = [
  'Academic',
  'Examination',
  'Administration',
  'Fee Desk',
];

interface NoticesSectionProps {
  token: string;
  notices: CampusNoticeRecord[];
  onDataChanged: () => Promise<void>;
}

export function NoticesSection({
  token,
  notices,
  onDataChanged,
}: NoticesSectionProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NoticeCategory>('Administration');
  const [summary, setSummary] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handlePublish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!title.trim() || !summary.trim()) {
      setErrorMsg('Please enter both a notice title and message summary.');
      return;
    }

    setIsSubmitting(true);
    try {
      await campusApi.addNotice(token, {
        title: title.trim(),
        category,
        summary: summary.trim(),
      });
      await onDataChanged();
      setTitle('');
      setSummary('');
      setSuccessMsg('Campus notice published successfully.');
    } catch (err) {
      setErrorMsg(err instanceof AuthApiError ? err.message : 'Unable to publish notice.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async (noticeId: string) => {
    setDeletingId(noticeId);
    try {
      await campusApi.removeNotice(token, noticeId);
      await onDataChanged();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <section className="xl:col-span-7 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/8">
          <h2 className="font-display text-base font-bold text-slate-900">
            Official Campus Circulars
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Administrative announcements for Superior Group of Colleges · Kabirwala
          </p>
        </div>

        {notices.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-sm mx-auto">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-slate-800">No Notices Published Yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Use the form on the right to post your first campus announcement.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-emerald-950/8">
            {notices.map((notice) => (
              <li key={notice.id} className="px-6 py-5 space-y-2">
                <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
                  <span className="font-semibold text-emerald-800">{notice.category}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums">{notice.publishedAt}</span>
                    <button
                      type="button"
                      disabled={deletingId === notice.id}
                      onClick={() => void handleRemove(notice.id)}
                      aria-label={`Remove ${notice.title}`}
                      className="text-red-600 hover:text-red-800 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {notice.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">{notice.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="xl:col-span-5 rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/8 bg-[#FAFCFB]">
          <h2 className="font-display text-base font-bold text-slate-900">
            Publish New Notice
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Post an official circular to the campus noticeboard
          </p>
        </div>

        <form onSubmit={handlePublish} className="p-6 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as NoticeCategory)}
              className="input-enterprise h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Circular Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Winter Vacation Schedule 2026"
              className="input-enterprise h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Summary & Instructions
            </label>
            <textarea
              rows={4}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Write clear instructions for students and teachers..."
              className="input-enterprise w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-emerald-3d w-full h-11 rounded-xl px-5 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Publish Circular</span>
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
