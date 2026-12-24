import React, { useState } from 'react';
import { Bell, Calendar, Check, Send } from 'lucide-react';
import type { Committee, NudgeLanguage, NudgeTone } from '../types/poolpay';
import { getOrdinal } from '../lib/format';
import { buildNudgeMessage } from '../lib/whatsappTemplates';

interface NudgeRulesProps {
  committee: Committee;
  pendingNames: string[];
  onSaveSettings: (patch: {
    nudgeDay: number;
    nudgeLanguage: NudgeLanguage;
    nudgeTone: NudgeTone;
  }) => Promise<void>;
  onDispatchNudgeNow: () => Promise<void>;
  busyAction: boolean;
}

export function NudgeRules({
  committee,
  pendingNames,
  onSaveSettings,
  onDispatchNudgeNow,
  busyAction,
}: NudgeRulesProps) {
  const [nudgeDay, setNudgeDay] = useState(committee.nudgeDay);
  const [language, setLanguage] = useState<NudgeLanguage>(committee.nudgeLanguage);
  const [tone, setTone] = useState<NudgeTone>(committee.nudgeTone);
  const [saved, setSaved] = useState(false);

  const previewText = buildNudgeMessage({
    committee: {
      ...committee,
      nudgeDay,
    },
    pendingNames,
    language,
    tone,
  });

  const handleSave = async () => {
    await onSaveSettings({ nudgeDay, nudgeLanguage: language, nudgeTone: tone });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Configuration form */}
      <div className="lg:col-span-6 bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-6">
        <div className="pb-4 border-b border-[#E5E0D5]">
          <h2 className="text-base font-semibold text-[#1C1917]">Automated Monthly Reminder</h2>
          <p className="text-xs text-[#78716C] mt-1">
            PoolPay checks unpaid members on your selected day at 10:00 AM PKT and sends a single
            group nudge with @mentions and the live ledger link.
          </p>
        </div>

        <div className="space-y-5">
          <div>
            <label htmlFor="nudge-day" className="block text-xs font-medium text-[#57534E] mb-1.5">
              Monthly reminder day
            </label>
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="nudge-day"
                  value={nudgeDay}
                  onChange={(e) => setNudgeDay(Number(e.target.value))}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25].map((day) => (
                    <option key={day} value={day}>
                      {getOrdinal(day)} of every month{day === 5 ? ' (recommended)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#57534E] mb-1.5">
              WhatsApp message language
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEBE2] rounded-lg">
              <button
                onClick={() => setLanguage('en')}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  language === 'en'
                    ? 'bg-white text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                English
              </button>
              <button
                onClick={() => setLanguage('roman_ur')}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  language === 'roman_ur'
                    ? 'bg-white text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Roman Urdu
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#57534E] mb-1.5">Reminder tone</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEBE2] rounded-lg">
              <button
                onClick={() => setTone('polite')}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  tone === 'polite'
                    ? 'bg-white text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Polite reminder
              </button>
              <button
                onClick={() => setTone('firm')}
                className={`py-2 text-xs font-medium rounded-md transition-colors ${
                  tone === 'firm'
                    ? 'bg-white text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Firm due notice
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E0D5]">
          <p className="text-xs text-[#78716C] font-mono">
            {committee.lastNudgeAt
              ? `Last sent: ${new Date(committee.lastNudgeAt).toLocaleDateString('en-PK', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}`
              : 'No nudge sent yet'}
          </p>
          <button
            onClick={() => void handleSave()}
            disabled={busyAction}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {saved ? <Check className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            {saved ? 'Rules saved' : 'Save reminder rules'}
          </button>
        </div>
      </div>

      {/* Right: Live WhatsApp preview & test fire */}
      <div className="lg:col-span-6 bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E0D5] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1917]">Live WhatsApp Message Preview</h3>
            <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
              {pendingNames.length} pending member{pendingNames.length === 1 ? '' : 's'} in Cycle{' '}
              {committee.currentCycle}
            </p>
          </div>
        </div>

        <div className="p-6 bg-[#EFECE5]">
          <div className="bg-white border border-[#D5CEC0] rounded-xl p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#047857]">
              PoolPay Bot · {language === 'roman_ur' ? 'Roman Urdu' : 'English'}
            </p>
            <p className="text-sm text-[#1C1917] whitespace-pre-wrap leading-relaxed">
              {previewText}
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E5E0D5] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#57534E]">
            Posts this exact message into the WhatsApp Bot simulator thread.
          </p>
          <button
            onClick={() => void onDispatchNudgeNow()}
            disabled={busyAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0] transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Send nudge now
          </button>
        </div>
      </div>
    </div>
  );
}
