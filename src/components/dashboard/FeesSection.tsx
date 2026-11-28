import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Loader2,
} from 'lucide-react';
import { campusApi } from '../../services/campusApi';
import { AuthApiError } from '../../types/auth';
import type { FeeStatus, FeeVoucherRecord } from '../../types/campus';

interface FeesSectionProps {
  token: string;
  vouchers: FeeVoucherRecord[];
  globalQuery: string;
  onDataChanged: () => Promise<void>;
  onGoToStudents: () => void;
}

function formatPkr(amount: number): string {
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

export function FeesSection({
  token,
  vouchers,
  globalQuery,
  onDataChanged,
  onGoToStudents,
}: FeesSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | FeeStatus>('All');
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totals = useMemo(() => {
    const billed = vouchers.reduce((acc, v) => acc + v.amountPkr, 0);
    const collected = vouchers
      .filter((v) => v.status === 'Paid')
      .reduce((acc, v) => acc + v.amountPkr, 0);
    const outstanding = billed - collected;
    return { billed, collected, outstanding };
  }, [vouchers]);

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      const matchesStatus = statusFilter === 'All' || v.status === statusFilter;
      const matchesQuery =
        !q ||
        v.studentName.toLowerCase().includes(q) ||
        v.challanNo.toLowerCase().includes(q) ||
        v.rollNo.toLowerCase().includes(q) ||
        v.className.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [vouchers, statusFilter, globalQuery]);

  const handleCollect = async (voucherId: string) => {
    setErrorMsg(null);
    setCollectingId(voucherId);
    try {
      await campusApi.collectVoucher(token, voucherId);
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof AuthApiError ? err.message : 'Unable to record fee payment.');
    } finally {
      setCollectingId(null);
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const header = [
      'Challan No',
      'Roll No',
      'Student',
      'Class',
      'Billing Cycle',
      'Amount PKR',
      'Due Date',
      'Status',
      'Paid Date',
    ];
    const rows = filtered.map((v) => [
      v.challanNo,
      v.rollNo,
      v.studentName,
      v.className,
      v.billingMonth,
      String(v.amountPkr),
      v.dueDate,
      v.status,
      v.paidAt ?? '',
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'college-pro-kabirwala-fee-ledger.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-950/10 bg-white grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-emerald-950/8">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Billed</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {formatPkr(totals.billed)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Verified Collection</p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {formatPkr(totals.collected)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
          <p className="mt-2 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {formatPkr(totals.outstanding)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4F7F5] p-1">
          {(['All', 'Paid', 'Pending', 'Overdue'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {filtered.length > 0 && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 rounded-xl border border-emerald-950/15 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Fee Report</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="rounded-2xl border border-emerald-950/10 bg-white overflow-hidden">
        {vouchers.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <CreditCard className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              No Fee Vouchers Yet
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Fee challans are generated automatically when the Administrator enrolls a
              student.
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
                  <th className="py-3.5 pl-6 pr-3">Challan No</th>
                  <th className="py-3.5 px-3">Student</th>
                  <th className="py-3.5 px-3">Billing Cycle</th>
                  <th className="py-3.5 px-3">Due Date</th>
                  <th className="py-3.5 px-3 text-right">Amount</th>
                  <th className="py-3.5 px-3 text-right">Status</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/6 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                      No fee challans found for this filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((voucher) => (
                    <tr key={voucher.id} className="hover:bg-emerald-50/35 transition-colors">
                      <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-medium text-emerald-900 tabular-nums whitespace-nowrap">
                        {voucher.challanNo}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-900">{voucher.studentName}</p>
                        <p className="text-xs text-slate-500">
                          {voucher.rollNo} · {voucher.className}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600">{voucher.billingMonth}</td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {voucher.dueDate}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatPkr(voucher.amountPkr)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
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
                      <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                        {voucher.status === 'Paid' ? (
                          <span className="font-mono text-xs text-slate-400 tabular-nums">
                            Paid {voucher.paidAt}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={collectingId === voucher.id}
                            onClick={() => void handleCollect(voucher.id)}
                            className="h-8 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                          >
                            {collectingId === voucher.id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                <span>Recording...</span>
                              </>
                            ) : (
                              <span>Collect Fee</span>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
