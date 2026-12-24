import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Landmark,
  X,
} from 'lucide-react';
import type { Committee, Member } from '../types/poolpay';
import { formatPkr, getCycleMonthLabel } from '../lib/format';

interface PayoutRotationProps {
  committee: Committee;
  members: Member[];
  onSwapTurns: (memberA: Member, memberB: Member) => Promise<void>;
  onMarkDisbursed: (memberId: string, reference: string) => Promise<void>;
  busyAction: boolean;
}

const PAYOUT_BANNER = '/src/assets/images/payout_savings_banner_1798150199994.jpg';

const PARTNER_OFFERS = [
  {
    id: 'islamic-mm',
    partner: 'Al Meezan Cash Fund',
    category: 'Shariah money market',
    rateText: 'Daily accrual · T+1 redemption',
    note: 'Suitable for committee recipients parking a lump sum before a scheduled purchase.',
    commission: '0.35% referral fee',
  },
  {
    id: 'savings-acct',
    partner: 'Alfalah Islamic Savings',
    category: 'Bank deposit account',
    rateText: 'Monthly profit · Raast enabled',
    note: 'Open digitally with CNIC verification and earn monthly return on idle payout funds.',
    commission: 'PKR 1,200 / funded account',
  },
  {
    id: 'govt-income',
    partner: 'NBP Money Market Fund',
    category: 'Low-risk income fund',
    rateText: 'High liquidity · No exit load',
    note: 'Short-duration sovereign bills option for keeping lump-sum savings accessible.',
    commission: '0.30% referral fee',
  },
];

export function PayoutRotation({
  committee,
  members,
  onSwapTurns,
  onMarkDisbursed,
  busyAction,
}: PayoutRotationProps) {
  const [disburseTarget, setDisburseTarget] = useState<Member | null>(null);
  const [reference, setReference] = useState('');

  const sorted = [...members].sort((a, b) => a.payoutTurn - b.payoutTurn);
  const totalPool = committee.monthlyAmount * members.length;
  const disbursedCount = sorted.filter((m) => m.payoutDisbursed).length;
  const currentRecipient = sorted.find((m) => m.payoutTurn === committee.currentCycle);

  const openDisburseModal = (member: Member) => {
    setDisburseTarget(member);
    setReference(`RAAST-OUT-${String(member.payoutTurn).padStart(2, '0')}${Math.floor(100 + Math.random() * 899)}`);
  };

  return (
    <div className="space-y-8">
      {/* Header summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E5E0D5] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E0D5]">
        <div className="p-5">
          <p className="text-xs text-[#78716C]">Lump-sum payout per turn</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#1C1917]">
            {formatPkr(totalPool)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#78716C]">Completed disbursements</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#047857]">
            {disbursedCount} / {sorted.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#78716C]">Cycle {committee.currentCycle} recipient</p>
          <p className="mt-1.5 text-lg font-semibold text-[#1C1917] truncate">
            {currentRecipient?.name || 'Unassigned'}
          </p>
        </div>
      </div>

      {/* Turn-by-turn ruled ledger */}
      <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E0D5] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#1C1917]">Monthly Payout Schedule</h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Swap upcoming turns anytime before payout · changes mirror instantly to the shared link
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-xs font-medium text-[#57534E]">
                <th className="py-3 px-4 w-24">Turn</th>
                <th className="py-3 px-4">Month</th>
                <th className="py-3 px-4">Recipient</th>
                <th className="py-3 px-4">Preferred Rail</th>
                <th className="py-3 px-4 text-right">Pool Payout</th>
                <th className="py-3 px-4">Disbursement</th>
                <th className="py-3 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEBE2] text-sm">
              {sorted.map((member, index) => {
                const isCurrent = member.payoutTurn === committee.currentCycle;
                const canMoveUp = index > 0 && !member.payoutDisbursed && !sorted[index - 1].payoutDisbursed;
                const canMoveDown =
                  index < sorted.length - 1 &&
                  !member.payoutDisbursed &&
                  !sorted[index + 1].payoutDisbursed;

                return (
                  <tr
                    key={member.id}
                    className={`${isCurrent ? 'bg-[#ECFDF5]/50' : 'hover:bg-[#FAF8F4]'} transition-colors`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-[#1C1917]">
                      #{String(member.payoutTurn).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#57534E] whitespace-nowrap">
                      {getCycleMonthLabel(committee.startDate, member.payoutTurn)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-[#1C1917]">{member.name}</span>
                      {isCurrent && (
                        <span className="ml-2 text-xs text-[#047857] font-medium">· Active</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#57534E] whitespace-nowrap">
                      {member.preferredRail}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-[#1C1917] whitespace-nowrap">
                      {formatPkr(totalPool)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      {member.payoutDisbursed ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#047857]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid · <span className="font-mono">{member.payoutReference || 'Done'}</span>
                        </span>
                      ) : (
                        <span className="text-[#78716C]">Scheduled</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {!member.payoutDisbursed && (
                          <>
                            <button
                              disabled={!canMoveUp || busyAction}
                              onClick={() => void onSwapTurns(member, sorted[index - 1])}
                              aria-label={`Move ${member.name} earlier`}
                              className="p-1.5 text-[#57534E] hover:text-[#1C1917] disabled:opacity-30 rounded border border-transparent hover:border-[#E5E0D5]"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={!canMoveDown || busyAction}
                              onClick={() => void onSwapTurns(member, sorted[index + 1])}
                              aria-label={`Move ${member.name} later`}
                              className="p-1.5 text-[#57534E] hover:text-[#1C1917] disabled:opacity-30 rounded border border-transparent hover:border-[#E5E0D5]"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={busyAction}
                              onClick={() => openDisburseModal(member)}
                              className="ml-2 px-2.5 py-1 text-xs font-medium text-[#047857] hover:text-[#065F46] border border-[#047857]/30 rounded-md hover:bg-[#ECFDF5] transition-colors whitespace-nowrap"
                            >
                              Mark paid
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Contextual Partner Offers (Affiliate Monetization Preview) */}
      <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[220px] bg-[#EFEBE2]">
          <img
            src={PAYOUT_BANNER}
            alt="Envelope payout savings"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#047857] font-medium mb-1">
              <Landmark className="w-3.5 h-3.5" />
              <span>Illustrative payout placement partners</span>
            </div>
            <h3 className="text-lg font-semibold text-[#1C1917]">
              Options for {currentRecipient?.name.split(' ')[0] || 'recipients'} receiving {formatPkr(totalPool)}
            </h3>
            <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
              Example affiliate placements shown only on payout months alongside the flat PKR 500/month
              plan. Rates and referral figures below are illustrative.
            </p>
          </div>

          <div className="divide-y divide-[#EFEBE2] border-t border-[#EFEBE2]">
            {PARTNER_OFFERS.map((offer) => (
              <div key={offer.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#1C1917]">
                    {offer.partner}
                    <span className="ml-2 text-xs font-normal text-[#78716C]">
                      · {offer.category}
                    </span>
                  </p>
                  <p className="text-xs text-[#57534E] mt-0.5">{offer.note}</p>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="text-xs font-medium text-[#1C1917]">{offer.rateText}</p>
                  <p className="text-xs font-mono text-[#047857] mt-0.5">{offer.commission}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Disburse modal */}
      {disburseTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E0D5]">
              <h3 className="text-base font-semibold text-[#1C1917]">
                Confirm lump-sum payout
              </h3>
              <button
                onClick={() => setDisburseTarget(null)}
                aria-label="Close payout dialog"
                className="p-2 text-[#78716C] hover:text-[#1C1917] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              className="p-6 space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                await onMarkDisbursed(disburseTarget.id, reference.trim() || 'DISBURSED');
                setDisburseTarget(null);
              }}
            >
              <p className="text-sm text-[#57534E]">
                Recording <strong className="font-mono text-[#1C1917]">{formatPkr(totalPool)}</strong>{' '}
                sent to <strong className="text-[#1C1917]">{disburseTarget.name}</strong> (Turn #
                {disburseTarget.payoutTurn}).
              </p>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Transfer reference / Raast ID
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDisburseTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-[#57534E] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] disabled:opacity-50"
                >
                  Save payout record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
