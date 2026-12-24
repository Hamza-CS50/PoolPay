import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, AlertCircle, Copy, Check } from 'lucide-react';
import type { PublicLedger } from '../types/poolpay';
import { fetchPublicLedger } from '../lib/firestoreService';
import { formatPkr, getOrdinal } from '../lib/format';

interface PublicLedgerViewProps {
  shareCode: string;
  onExitPublicView: () => void;
}

export function PublicLedgerView({ shareCode, onExitPublicView }: PublicLedgerViewProps) {
  const [ledger, setLedger] = useState<PublicLedger | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchPublicLedger(shareCode)
      .then((data) => {
        if (!active) return;
        setLedger(data);
        if (!data) setError('No live committee ledger matches this link.');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load shared ledger.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [shareCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] p-6">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="h-12 w-48 bg-[#EFEBE2] rounded-lg animate-pulse" />
          <div className="h-28 bg-white border border-[#E5E0D5] rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-[#E5E0D5] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !ledger) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E0D5] rounded-xl p-8 text-center space-y-4">
          <h1 className="text-lg font-semibold text-[#1C1917]">Ledger not found</h1>
          <p className="text-sm text-[#57534E]">{error || 'This link may have expired or been removed.'}</p>
          <button
            onClick={onExitPublicView}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Go to PoolPay
          </button>
        </div>
      </div>
    );
  }

  const totalPool = ledger.monthlyAmount * ledger.memberCount;
  const pct = totalPool > 0 ? Math.min(100, Math.round((ledger.collectedAmount / totalPool) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917]">
      <header className="bg-white border-b border-[#E5E0D5]">
        <div className="max-w-4xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <span className="text-base font-bold tracking-tight text-[#1C1917] whitespace-nowrap">
            PoolPay
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0] whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <button
              onClick={onExitPublicView}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] whitespace-nowrap"
            >
              Start a committee
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 py-8 space-y-6">
        <div>
          <p className="text-xs text-[#78716C]">
            Read-only live ledger · Cycle {ledger.currentCycle} of {ledger.totalCycles} · Auto-nudge{' '}
            {getOrdinal(ledger.nudgeDay)} of month
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1917] mt-1">
            {ledger.name}
          </h1>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E5E0D5] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E0D5]">
          <div className="p-5">
            <p className="text-xs text-[#78716C]">Collected this cycle</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#047857]">
              {formatPkr(ledger.collectedAmount)}
            </p>
            <div className="mt-2 h-1.5 bg-[#EFEBE2] rounded-xs overflow-hidden">
              <div className="h-full bg-[#047857]" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-[#57534E] font-mono tabular-nums">
              {pct}% of {formatPkr(totalPool)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#78716C]">Member progress</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
              {ledger.paidCount} / {ledger.memberCount}
            </p>
            <p className="mt-1.5 text-xs text-[#57534E]">
              {ledger.pendingCount} pending · {ledger.flaggedCount} under review
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#78716C]">Current payout recipient</p>
            <p className="mt-1 text-lg font-semibold text-[#1C1917] truncate">
              {ledger.currentRecipientName || 'Unassigned'}
            </p>
            <p className="mt-1.5 text-xs text-[#57534E] font-mono tabular-nums">
              {formatPkr(ledger.monthlyAmount)} / member
            </p>
          </div>
        </div>

        {/* Masked member roster */}
        <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E0D5] text-xs font-medium text-[#57534E]">
            Member Status (phone numbers masked for privacy)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-xs font-medium text-[#57534E]">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Payout Turn</th>
                  <th className="py-3 px-4">Rail</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBE2] text-sm">
                {ledger.rosterSummary.map((row, idx) => (
                  <tr key={`${row.name}-${idx}`}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#1C1917]">{row.name}</p>
                      <p className="text-xs text-[#78716C] font-mono">{row.maskedPhone}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#57534E]">
                      Month {row.payoutTurn}
                      {row.payoutDisbursed ? ' · Paid out' : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#57534E]">{row.provider}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#1C1917]">
                      {row.amountPkr > 0 ? formatPkr(row.amountPkr) : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {row.status === 'paid' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#047857]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      )}
                      {row.status === 'flagged' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#B91C1C]">
                          <AlertCircle className="w-3.5 h-3.5" />
                          In review
                        </span>
                      )}
                      {row.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309]">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Built-in viral loop footer */}
        <footer className="bg-white border border-[#E5E0D5] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#1C1917]">
              Running a committee with friends or coworkers?
            </p>
            <p className="text-xs text-[#57534E] mt-0.5">
              Free for groups under 10 members · PKR 500/month flat for larger pools.
            </p>
          </div>
          <button
            onClick={onExitPublicView}
            className="px-4 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] whitespace-nowrap shrink-0"
          >
            Open PoolPay free
          </button>
        </footer>
      </main>
    </div>
  );
}
