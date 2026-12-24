import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  MessageSquare,
  Search,
  Share2,
  X,
} from 'lucide-react';
import type {
  Committee,
  DerivedMemberRow,
  Member,
  PaymentRecord,
  PaymentStatus,
} from '../types/poolpay';
import { flagLabel, formatPkr, getCycleMonthLabel, getOrdinal } from '../lib/format';

interface LedgerOverviewProps {
  committee: Committee;
  members: Member[];
  rows: DerivedMemberRow[];
  onCycleChange: (cycle: number) => void;
  onOpenSimulator: (memberId?: string) => void;
  onOpenShare: () => void;
  onRunNudge: () => void;
  onManualApprove: (member: Member, payment: PaymentRecord | null) => Promise<void>;
  onFlagOrReject: (payment: PaymentRecord, status: PaymentStatus) => Promise<void>;
  busyAction: boolean;
}

export function LedgerOverview({
  committee,
  members,
  rows,
  onCycleChange,
  onOpenSimulator,
  onOpenShare,
  onRunNudge,
  onManualApprove,
  onFlagOrReject,
  busyAction,
}: LedgerOverviewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'flagged'>('all');
  const [selectedRow, setSelectedRow] = useState<DerivedMemberRow | null>(null);

  const stats = useMemo(() => {
    const totalPool = committee.monthlyAmount * members.length;
    const paidRows = rows.filter((r) => r.displayStatus === 'paid');
    const flaggedRows = rows.filter((r) => r.displayStatus === 'flagged');
    const pendingRows = rows.filter((r) => r.displayStatus === 'pending');
    const collected = paidRows.reduce(
      (sum, r) => sum + (r.latestPayment?.amountPkr || committee.monthlyAmount),
      0
    );
    const pct = totalPool > 0 ? Math.min(100, Math.round((collected / totalPool) * 100)) : 0;
    const recipient = members.find((m) => m.payoutTurn === committee.currentCycle);
    return {
      totalPool,
      collected,
      paidCount: paidRows.length,
      flaggedCount: flaggedRows.length,
      pendingCount: pendingRows.length,
      pct,
      recipient,
    };
  }, [committee, members, rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.displayStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        row.member.name.toLowerCase().includes(q) ||
        row.member.preferredRail.toLowerCase().includes(q) ||
        (row.latestPayment?.transactionId || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Cycle strip & quick summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E5E0D5]">
        <div>
          <p className="text-xs text-[#78716C]">
            Cycle {committee.currentCycle} of {committee.totalCycles}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {getCycleMonthLabel(committee.startDate, committee.currentCycle)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            Auto-nudge {getOrdinal(committee.nudgeDay)} of month ({committee.nudgeLanguage === 'roman_ur' ? 'Roman Urdu' : 'English'})
          </p>
          <p className="text-sm text-[#57534E] mt-1">{committee.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="cycle-select" className="text-xs text-[#78716C] whitespace-nowrap">
            Active cycle
          </label>
          <select
            id="cycle-select"
            value={committee.currentCycle}
            onChange={(e) => onCycleChange(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#D5CEC0] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
          >
            {Array.from({ length: committee.totalCycles }, (_, i) => i + 1).map((num) => (
              <option key={num} value={num}>
                Cycle {num} · {getCycleMonthLabel(committee.startDate, num)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Flat single-elevation KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E0D5] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E0D5]">
        <div className="p-5">
          <p className="text-xs text-[#78716C]">Monthly pool value</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
            {formatPkr(stats.totalPool)}
          </p>
          <p className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
            {members.length} members · {formatPkr(committee.monthlyAmount)}/mo
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[#78716C]">Collected this cycle</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#047857]">
            {formatPkr(stats.collected)}
          </p>
          <div className="mt-2 h-1.5 w-full bg-[#EFEBE2] rounded-xs overflow-hidden">
            <div
              className="h-full bg-[#047857] transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-[#57534E] tabular-nums">
            {stats.pct}% · {stats.paidCount} of {members.length} verified
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[#78716C]">Awaiting payment</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
            {stats.pendingCount + stats.flaggedCount}
          </p>
          <p className="mt-1 text-xs text-[#57534E] tabular-nums">
            <span className="text-[#B45309] font-medium">{stats.pendingCount} pending</span>
            <span className="mx-1.5 text-[#D5CEC0]" aria-hidden="true">·</span>
            <span className={stats.flaggedCount > 0 ? 'text-[#B91C1C] font-medium' : ''}>
              {stats.flaggedCount} flagged
            </span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[#78716C]">Cycle {committee.currentCycle} payout recipient</p>
          <p className="mt-1.5 text-lg font-semibold text-[#1C1917] truncate">
            {stats.recipient?.name || 'Unassigned'}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">
            {stats.recipient?.payoutDisbursed
              ? `Disbursed · ${stats.recipient.payoutReference}`
              : stats.recipient
              ? `Turn #${stats.recipient.payoutTurn} · ${stats.recipient.preferredRail}`
              : 'Assign in Payout Rotation'}
          </p>
        </div>
      </div>

      {/* Action toolbar + Filter bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member, rail, or TID"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E0D5] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#047857] w-64"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EFEBE2] rounded-lg">
            {(
              [
                ['all', `All (${rows.length})`],
                ['paid', `Paid (${stats.paidCount})`],
                ['pending', `Pending (${stats.pendingCount})`],
                ['flagged', `Flagged (${stats.flaggedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums border ${
                  statusFilter === key
                    ? 'bg-white text-[#1C1917] border-[#D5CEC0]'
                    : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onRunNudge}
            disabled={busyAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F1EDE5] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Bell className="w-3.5 h-3.5" />
            Nudge late payers
          </button>
          <button
            onClick={onOpenShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F1EDE5] transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share link
          </button>
        </div>
      </div>

      {/* High-density live ledger table */}
      <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-xs font-medium text-[#57534E]">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4 whitespace-nowrap">Payout Turn</th>
                <th className="py-3 px-4 whitespace-nowrap">Rail</th>
                <th className="py-3 px-4 whitespace-nowrap">Reference / TID</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Verified Amount</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBE2] text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-sm text-[#78716C]">
                    No members match your current filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const { member, latestPayment, displayStatus } = row;
                  const isCurrentRecipient = member.payoutTurn === committee.currentCycle;
                  return (
                    <tr
                      key={member.id}
                      onClick={() => setSelectedRow(row)}
                      className="hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          {member.avatarUrl ? (
                            <img
                              src={member.avatarUrl}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#E5E0D5]"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#EFEBE2] text-[#1C1917] text-xs font-semibold flex items-center justify-center shrink-0">
                              {member.initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[#1C1917] truncate">
                              {member.name}
                              {isCurrentRecipient && (
                                <span className="ml-2 text-xs font-normal text-[#047857]">
                                  · Payout turn
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#78716C] font-mono tabular-nums">
                              {member.fullPhone || member.maskedPhone}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#57534E] whitespace-nowrap">
                        Month {member.payoutTurn}
                        <span className="text-[#A8A29E] ml-1.5">
                          {getCycleMonthLabel(committee.startDate, member.payoutTurn)}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-xs text-[#57534E] whitespace-nowrap">
                        {latestPayment?.provider || member.preferredRail}
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-[#57534E] whitespace-nowrap">
                        {latestPayment?.transactionId || '—'}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-[#1C1917] whitespace-nowrap">
                        {latestPayment ? formatPkr(latestPayment.amountPkr) : '—'}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {displayStatus === 'paid' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857]">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {latestPayment?.status === 'manual' ? 'Manual paid' : 'Verified'}
                          </span>
                        )}
                        {displayStatus === 'flagged' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            Flagged
                          </span>
                        )}
                        {displayStatus === 'pending' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309]">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Pending
                          </span>
                        )}
                      </td>

                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {displayStatus === 'pending' ? (
                          <button
                            onClick={() => onOpenSimulator(member.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] hover:text-[#065F46] transition-colors whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Send receipt
                          </button>
                        ) : (
                          <button
                            onClick={() => setSelectedRow(row)}
                            className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors whitespace-nowrap"
                          >
                            Inspect
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inline inspection drawer modal */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E0D5]">
              <div>
                <h3 className="text-base font-semibold text-[#1C1917]">
                  {selectedRow.member.name}
                </h3>
                <p className="text-xs text-[#78716C] mt-0.5">
                  Cycle {committee.currentCycle} · Payout turn #{selectedRow.member.payoutTurn} ·{' '}
                  {selectedRow.member.fullPhone || selectedRow.member.maskedPhone}
                </p>
              </div>
              <button
                onClick={() => setSelectedRow(null)}
                aria-label="Close member details"
                className="p-2 text-[#78716C] hover:text-[#1C1917] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {selectedRow.latestPayment ? (
                <>
                  <div className="divide-y divide-[#EFEBE2] text-sm border-y border-[#EFEBE2]">
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#78716C]">Status</span>
                      <span className="font-medium capitalize text-[#1C1917]">
                        {selectedRow.latestPayment.status}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#78716C]">Amount detected</span>
                      <span className="font-mono tabular-nums font-medium text-[#1C1917]">
                        {formatPkr(selectedRow.latestPayment.amountPkr)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#78716C]">Payment rail</span>
                      <span className="text-[#1C1917]">{selectedRow.latestPayment.provider}</span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#78716C]">Reference / TID</span>
                      <span className="font-mono text-[#1C1917]">
                        {selectedRow.latestPayment.transactionId || 'Unreadable'}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#78716C]">OCR confidence</span>
                      <span className="font-mono tabular-nums text-[#1C1917]">
                        {Math.round(selectedRow.latestPayment.ocrConfidence * 100)}%
                      </span>
                    </div>
                  </div>

                  {selectedRow.latestPayment.flags.length > 0 && (
                    <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
                      <p className="font-medium mb-1">Review flags</p>
                      <p>{selectedRow.latestPayment.flags.map(flagLabel).join(' · ')}</p>
                    </div>
                  )}

                  <p className="text-xs text-[#57534E] leading-relaxed">
                    {selectedRow.latestPayment.summary}
                  </p>
                </>
              ) : (
                <p className="text-sm text-[#57534E] leading-relaxed">
                  No receipt submitted yet for Cycle {committee.currentCycle}. Open the WhatsApp bot
                  simulator to upload a transfer screenshot, or mark it paid manually below.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => {
                    const id = selectedRow.member.id;
                    setSelectedRow(null);
                    onOpenSimulator(id);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0] transition-colors whitespace-nowrap"
                >
                  Open in WhatsApp Bot
                </button>

                {selectedRow.latestPayment && selectedRow.displayStatus === 'flagged' && (
                  <button
                    disabled={busyAction}
                    onClick={async () => {
                      await onFlagOrReject(selectedRow.latestPayment!, 'rejected');
                      setSelectedRow(null);
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2] transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    Reject
                  </button>
                )}

                {selectedRow.displayStatus !== 'paid' && (
                  <button
                    disabled={busyAction}
                    onClick={async () => {
                      await onManualApprove(selectedRow.member, selectedRow.latestPayment);
                      setSelectedRow(null);
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    Approve {formatPkr(committee.monthlyAmount)}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
