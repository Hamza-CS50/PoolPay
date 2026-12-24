import React, { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import type { Committee, NudgeLanguage } from '../types/poolpay';
import { getLiveLedgerUrl } from '../lib/format';
import { buildGroupShareAnnouncement } from '../lib/whatsappTemplates';

interface ShareModalProps {
  committee: Committee;
  onClose: () => void;
  onOpenPreview: () => void;
  onToast: (message: string) => void;
}

export function ShareModal({
  committee,
  onClose,
  onOpenPreview,
  onToast,
}: ShareModalProps) {
  const [lang, setLang] = useState<NudgeLanguage>(committee.nudgeLanguage);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const shareUrl = getLiveLedgerUrl(committee.shareCode);
  const message = buildGroupShareAnnouncement(committee, shareUrl, lang);

  const copyText = async (text: string, kind: 'link' | 'msg') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'link') {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
        onToast('Live ledger link copied.');
      } else {
        setCopiedMsg(true);
        setTimeout(() => setCopiedMsg(false), 2000);
        onToast('WhatsApp message copied.');
      }
    } catch {
      onToast('Clipboard unavailable — please select and copy manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-ledger-title"
    >
      <div className="w-full max-w-lg bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E0D5]">
          <div>
            <h2 id="share-ledger-title" className="text-base font-semibold text-[#1C1917]">
              Share Live Ledger
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Members open this link with zero app download or sign-in · phone numbers masked
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 text-[#78716C] hover:text-[#1C1917] rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">
              Public read-only URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 px-3 py-2 text-xs font-mono bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
              />
              <button
                onClick={() => copyText(shareUrl, 'link')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#047857] text-white rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-[#57534E]">
                WhatsApp group announcement
              </span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-[#F1EDE5] rounded-lg">
                <button
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    lang === 'en'
                      ? 'bg-white text-[#1C1917]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  English
                </button>
                <button
                  onClick={() => setLang('roman_ur')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    lang === 'roman_ur'
                      ? 'bg-white text-[#1C1917]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Roman Urdu
                </button>
              </div>
            </div>
            <pre className="p-3.5 bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-xs text-[#1C1917] font-sans whitespace-pre-wrap leading-relaxed">
              {message}
            </pre>
            <div className="flex items-center justify-between mt-3">
              <button
                onClick={onOpenPreview}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] hover:text-[#065F46] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview member view
              </button>
              <button
                onClick={() => copyText(message, 'msg')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0] transition-colors whitespace-nowrap"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedMsg ? 'Copied text' : 'Copy message'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
