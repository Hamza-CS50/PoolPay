import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { Committee, NudgeLanguage, PaymentRail } from '../types/poolpay';
import { formatPkr, getOrdinal } from '../lib/format';

interface CommitteesAndPlansProps {
  committees: Committee[];
  activeCommitteeId: string | null;
  onSelectCommittee: (id: string) => void;
  onCreateCommittee: (payload: {
    name: string;
    description: string;
    monthlyAmount: number;
    startDate: string;
    nudgeDay: number;
    nudgeLanguage: NudgeLanguage;
    memberInputs: Array<{ name: string; phone: string; preferredRail: PaymentRail }>;
  }) => Promise<void>;
  onDeleteCommittee: (committee: Committee) => Promise<void>;
  busyAction: boolean;
}

export function CommitteesAndPlans({
  committees,
  activeCommitteeId,
  onSelectCommittee,
  onCreateCommittee,
  onDeleteCommittee,
  busyAction,
}: CommitteesAndPlansProps) {
  const [showCreate, setShowCreate] = useState(committees.length === 0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [monthlyAmount, setMonthlyAmount] = useState('10000');
  const [nudgeDay, setNudgeDay] = useState('5');
  const [language, setLanguage] = useState<NudgeLanguage>('en');
  const [memberText, setMemberText] = useState(
    'Ayesha Khan, +92 300 1234567\nBilal Ahmed, +92 321 7654321\nSana Malik, +92 333 4455667\nOmar Farooq, +92 345 9988776'
  );
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const parsedMembers = memberText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const [rawName, rawPhone] = line.split(',').map((s) => s.trim());
      const rails: PaymentRail[] = ['Raast', 'JazzCash', 'Easypaisa', 'Bank'];
      return {
        name: rawName || `Member ${idx + 1}`,
        phone: rawPhone || `+92 300 00000${String(idx + 10).slice(-2)}`,
        preferredRail: rails[idx % rails.length],
      };
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const amt = Number(monthlyAmount);
    if (name.trim().length < 2) {
      setFormError('Enter a committee name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(amt) || amt < 500) {
      setFormError('Enter a valid monthly contribution of at least PKR 500.');
      return;
    }
    if (parsedMembers.length < 2 || parsedMembers.length > 36) {
      setFormError('Add between 2 and 36 members (one per line).');
      return;
    }

    await onCreateCommittee({
      name: name.trim(),
      description:
        description.trim() ||
        `${parsedMembers.length}-member monthly pool · ${formatPkr(amt * parsedMembers.length)} total payout.`,
      monthlyAmount: amt,
      startDate: new Date().toISOString().slice(0, 10),
      nudgeDay: Number(nudgeDay) || 5,
      nudgeLanguage: language,
      memberInputs: parsedMembers,
    });

    setName('');
    setDescription('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-8">
      {/* Existing Committees */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">Your Committees</h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              {committees.length} active pool{committees.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {showCreate ? 'Close form' : 'New committee'}
          </button>
        </div>

        {showCreate && (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Committee name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="e.g., Gulberg Family BC"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Monthly contribution (PKR)
                </label>
                <input
                  type="number"
                  min={500}
                  step={500}
                  required
                  value={monthlyAmount}
                  onChange={(e) => setMonthlyAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Auto-nudge day
                </label>
                <select
                  value={nudgeDay}
                  onChange={(e) => setNudgeDay(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
                >
                  {[1, 5, 10, 15, 20].map((d) => (
                    <option key={d} value={d}>
                      {getOrdinal(d)} of every month
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Bot reply language
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEBE2] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`py-1.5 text-xs font-medium rounded-md ${
                      language === 'en' ? 'bg-white text-[#1C1917]' : 'text-[#57534E]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('roman_ur')}
                    className={`py-1.5 text-xs font-medium rounded-md ${
                      language === 'roman_ur' ? 'bg-white text-[#1C1917]' : 'text-[#57534E]'
                    }`}
                  >
                    Roman Urdu
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                Member roster (one per line: Name, Phone) — {parsedMembers.length} detected ·{' '}
                <span className={parsedMembers.length >= 10 ? 'text-[#047857] font-medium' : ''}>
                  {parsedMembers.length >= 10 ? 'Pro plan (PKR 500/mo)' : 'Free plan (< 10 members)'}
                </span>
              </label>
              <textarea
                rows={5}
                value={memberText}
                onChange={(e) => setMemberText(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                Short description (optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Pool rules or payout date note"
                className="w-full px-3 py-2 text-sm bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
              />
            </div>

            {formError && <p className="text-xs text-[#B91C1C]">{formError}</p>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-medium text-[#57534E] bg-white border border-[#D5CEC0] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] disabled:opacity-50"
              >
                Create committee
              </button>
            </div>
          </form>
        )}

        <div className="bg-white border border-[#E5E0D5] rounded-xl divide-y divide-[#EFEBE2]">
          {committees.map((cm) => {
            const isActive = cm.id === activeCommitteeId;
            return (
              <div
                key={cm.id}
                className={`p-5 flex flex-wrap items-center justify-between gap-4 ${
                  isActive ? 'bg-[#ECFDF5]/40' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1C1917]">
                    {cm.name}
                    {isActive && (
                      <span className="ml-2 text-xs font-medium text-[#047857]">· Active</span>
                    )}
                  </p>
                  <p className="text-xs text-[#57534E] mt-0.5 font-mono tabular-nums">
                    {cm.memberCount} members · {formatPkr(cm.monthlyAmount)}/mo · Cycle{' '}
                    {cm.currentCycle}/{cm.totalCycles} ·{' '}
                    {cm.planTier === 'pro' ? 'Pro (PKR 500/mo)' : 'Free tier'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isActive && (
                    <button
                      onClick={() => onSelectCommittee(cm.id)}
                      className="px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0]"
                    >
                      Open ledger
                    </button>
                  )}
                  {confirmDeleteId === cm.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDeleteCommittee(cm);
                        }}
                        disabled={busyAction}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B]"
                      >
                        Confirm delete
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#57534E] bg-white border border-[#D5CEC0] rounded-lg"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(cm.id)}
                      disabled={busyAction}
                      aria-label={`Delete ${cm.name}`}
                      className="p-2 text-[#78716C] hover:text-[#B91C1C] rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing & Monetization Architecture */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#1C1917]">Simple Committee Pricing</h2>
          <p className="text-xs text-[#78716C] mt-0.5">
            Free for small family circles · Flat monthly fee once a pool reaches 10 members
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 bg-white border border-[#E5E0D5] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#E5E0D5]">
          <div className="p-6 space-y-4">
            <div>
              <p className="text-xs text-[#78716C]">For small family & friend pools</p>
              <h3 className="text-xl font-semibold text-[#1C1917] mt-1">Free</h3>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#1C1917] mt-2">
                PKR 0 <span className="text-xs font-sans font-normal text-[#78716C]">/ month</span>
              </p>
            </div>
            <ul className="space-y-2 text-xs text-[#57534E]">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Up to 9 members per committee
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Raast, JazzCash & Easypaisa OCR verification
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Shareable live read-only ledger link
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Automated 5th-of-month reminders (English / Roman Urdu)
              </li>
            </ul>
          </div>

          <div className="p-6 space-y-4 bg-[#FAF8F4]">
            <div>
              <p className="text-xs text-[#047857] font-medium">
                For office & neighborhood committees
              </p>
              <h3 className="text-xl font-semibold text-[#1C1917] mt-1">PoolPay Pro</h3>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#1C1917] mt-2">
                PKR 500{' '}
                <span className="text-xs font-sans font-normal text-[#78716C]">
                  / committee / month
                </span>
              </p>
            </div>
            <ul className="space-y-2 text-xs text-[#57534E]">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                10 to 36 members per committee
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Duplicate TID & amount mismatch review alerts
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Priority WhatsApp delivery & custom reminder day
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                Optional Islamic mutual fund payout partner offers
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
