import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  FileImage,
  Loader2,
  Receipt,
  ScanLine,
  Send,
  Upload,
} from 'lucide-react';
import type {
  ChatMessage,
  Committee,
  Member,
  NudgeLanguage,
  OcrVerificationResult,
  PaymentRecord,
} from '../types/poolpay';
import { flagLabel, formatPkr, getOrdinal } from '../lib/format';
import {
  buildPresetSpecs,
  generateReceiptDataUrl,
  type SampleReceiptSpec,
} from '../lib/sampleReceipts';

interface WhatsAppSimulatorProps {
  committee: Committee;
  members: Member[];
  payments: PaymentRecord[];
  messages: ChatMessage[];
  initialMemberId?: string;
  onLanguageChange: (lang: NudgeLanguage) => Promise<void>;
  onRunNudge: () => Promise<void>;
  onSendOrganizerNote: (text: string) => Promise<void>;
  onVerifyReceipt: (params: {
    member: Member;
    imageDataUrl: string;
    mimeType: string;
    note: string;
  }) => Promise<{ ocr: OcrVerificationResult; payment: PaymentRecord } | null>;
  onApprovePayment: (payment: PaymentRecord) => Promise<void>;
  onRejectPayment: (payment: PaymentRecord) => Promise<void>;
  busyAction: boolean;
}

export function WhatsAppSimulator({
  committee,
  members,
  payments,
  messages,
  initialMemberId,
  onLanguageChange,
  onRunNudge,
  onSendOrganizerNote,
  onVerifyReceipt,
  onApprovePayment,
  onRejectPayment,
  busyAction,
}: WhatsAppSimulatorProps) {
  const defaultPending = useMemo(
    () =>
      members.find((m) => m.id === initialMemberId) ||
      members.find(
        (m) =>
          !payments.some(
            (p) =>
              p.cycleNumber === committee.currentCycle &&
              p.memberId === m.id &&
              (p.status === 'verified' || p.status === 'manual')
          )
      ) ||
      members[0],
    [members, payments, committee.currentCycle, initialMemberId]
  );

  const [selectedMemberId, setSelectedMemberId] = useState<string>(defaultPending?.id || '');
  const [caption, setCaption] = useState('');
  const [scanning, setScanning] = useState(false);
  const [ocrError, setOcrError] = useState('');
  const [lastPreviewUrl, setLastPreviewUrl] = useState<string>('');
  const [lastOcr, setLastOcr] = useState<OcrVerificationResult | null>(null);
  const [lastPayment, setLastPayment] = useState<PaymentRecord | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedMember =
    members.find((m) => m.id === selectedMemberId) || defaultPending || members[0];

  const existingTid = useMemo(
    () =>
      payments.find(
        (p) => p.cycleNumber === committee.currentCycle && p.transactionId.length > 0
      )?.transactionId,
    [payments, committee.currentCycle]
  );

  const presetSpecs = useMemo(
    () =>
      buildPresetSpecs({
        memberName: selectedMember?.name || 'Member',
        committeeName: committee.name,
        expectedAmount: committee.monthlyAmount,
        existingTid,
      }),
    [selectedMember?.name, committee.name, committee.monthlyAmount, existingTid]
  );

  const processReceipt = async (dataUrl: string, mimeType: string, noteText: string) => {
    if (!selectedMember) return;
    setOcrError('');
    setScanning(true);
    setLastPreviewUrl(dataUrl);
    setLastOcr(null);
    setLastPayment(null);

    try {
      const outcome = await onVerifyReceipt({
        member: selectedMember,
        imageDataUrl: dataUrl,
        mimeType,
        note: noteText,
      });
      if (outcome) {
        setLastOcr(outcome.ocr);
        setLastPayment(outcome.payment);
        setCaption('');
      }
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR verification failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setOcrError('Please upload a PNG, JPG, or WebP payment screenshot.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void processReceipt(
          reader.result,
          file.type || 'image/png',
          caption.trim() || `Shared my ${file.name} transfer receipt.`
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunSample = (spec: SampleReceiptSpec) => {
    const dataUrl = generateReceiptDataUrl(spec);
    if (!dataUrl) {
      setOcrError('Unable to render sample receipt image.');
      return;
    }
    const text =
      committee.nudgeLanguage === 'roman_ur'
        ? `Cycle ${committee.currentCycle} ke liye ${spec.provider} screenshot bhej diya hai.`
        : `Sent my ${spec.provider} transfer screenshot for Cycle ${committee.currentCycle}.`;
    void processReceipt(dataUrl, 'image/png', text);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim()) return;
    await onSendOrganizerNote(caption.trim());
    setCaption('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Authentic WhatsApp Group Simulator */}
      <div className="lg:col-span-7 bg-white border border-[#E5E0D5] rounded-xl overflow-hidden flex flex-col">
        {/* Group Header */}
        <div className="px-5 py-3.5 bg-[#065F46] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">{committee.name}</h2>
            <p className="text-xs text-white/80">
              {members.length} participants · PoolPay Bot active · Cycle {committee.currentCycle}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-white/15 rounded-lg">
              <button
                onClick={() => onLanguageChange('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  committee.nudgeLanguage === 'en'
                    ? 'bg-white text-[#065F46]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                onClick={() => onLanguageChange('roman_ur')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  committee.nudgeLanguage === 'roman_ur'
                    ? 'bg-white text-[#065F46]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                Roman Urdu
              </button>
            </div>
            <button
              onClick={() => void onRunNudge()}
              disabled={busyAction || scanning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-[#065F46] rounded-lg hover:bg-[#ECFDF5] transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Bell className="w-3.5 h-3.5" />
              Run {getOrdinal(committee.nudgeDay)} nudge
            </button>
          </div>
        </div>

        {/* Chat Stream */}
        <div
          className={`flex-1 p-5 space-y-3 bg-[#EFECE5] min-h-[380px] max-h-[500px] overflow-y-auto transition-colors ${
            dragActive ? 'ring-2 ring-inset ring-[#047857]' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFileUpload(e.dataTransfer.files?.[0]);
          }}
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center py-14 text-center text-[#57534E]">
              <Receipt className="w-8 h-8 text-[#78716C] mb-3" />
              <p className="text-sm font-medium text-[#1C1917]">No messages yet</p>
              <p className="text-xs text-[#78716C] mt-1 max-w-xs">
                Upload a payment screenshot below or try one of the generated Raast, JazzCash, or
                Easypaisa receipts to watch live OCR verification.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isBot = msg.senderType === 'bot';
              const isOrganizer = msg.senderType === 'organizer';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isBot ? 'items-start' : isOrganizer ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-2.5 text-sm border ${
                      isBot
                        ? 'bg-white border-[#D5CEC0] text-[#1C1917]'
                        : isOrganizer
                        ? 'bg-[#D1FAE5] border-[#A7F3D0] text-[#064E3B]'
                        : 'bg-[#FFFFFF] border-[#E5E0D5] text-[#1C1917]'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold mb-1 ${
                        isBot ? 'text-[#047857]' : 'text-[#57534E]'
                      }`}
                    >
                      {msg.senderName}
                      {msg.language === 'roman_ur' && isBot && (
                        <span className="ml-1.5 font-normal text-[#78716C]">· Roman Urdu</span>
                      )}
                    </p>

                    {msg.hasReceiptPreview && (
                      <div className="mb-2 px-3 py-2 bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg flex items-center gap-2.5">
                        <FileImage className="w-4 h-4 text-[#047857] shrink-0" />
                        <div className="text-xs min-w-0">
                          <p className="font-medium text-[#1C1917]">
                            {msg.receiptProvider || 'Receipt'} screenshot
                          </p>
                          <p className="text-[#78716C] font-mono tabular-nums truncate">
                            {msg.receiptAmountPkr > 0 ? formatPkr(msg.receiptAmountPkr) : 'Scanning'}
                            {msg.receiptTid ? ` · ${msg.receiptTid}` : ''}
                          </p>
                        </div>
                      </div>
                    )}

                    <p className="text-xs sm:text-[13px] whitespace-pre-wrap leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}

          {scanning && (
            <div className="flex items-start">
              <div className="bg-white border border-[#047857]/30 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-[#047857]">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Reading receipt screenshot with OCR and checking duplicate TIDs…</span>
              </div>
            </div>
          )}
        </div>

        {/* Sender & Upload Controls */}
        <div className="p-4 border-t border-[#E5E0D5] bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="sim-sender" className="text-xs text-[#78716C] whitespace-nowrap">
                Simulate member
              </label>
              <select
                id="sim-sender"
                value={selectedMember?.id || ''}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.preferredRail})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  handleFileUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={scanning || !selectedMember}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload screenshot
              </button>
            </div>
          </div>

          {/* 1-Click Test Receipts hitting real OCR API */}
          <div className="pt-2 border-t border-[#EFEBE2]">
            <p className="text-xs text-[#78716C] mb-2">
              Send a generated test screenshot through live OCR:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {presetSpecs.map((spec) => (
                <button
                  key={spec.id}
                  onClick={() => handleRunSample(spec)}
                  disabled={scanning || !selectedMember}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#1C1917] bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg hover:border-[#047857] hover:text-[#047857] transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {spec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick organizer text composer */}
          <form onSubmit={handleSendText} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a group announcement as organizer…"
              className="flex-1 px-3 py-2 text-xs bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#047857]"
            />
            <button
              type="submit"
              disabled={!caption.trim() || busyAction}
              aria-label="Send message"
              className="p-2 bg-[#1C1917] text-white rounded-lg hover:bg-[#3A3532] transition-colors disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Right: Live OCR Extraction Inspector */}
      <div className="lg:col-span-5 bg-white border border-[#E5E0D5] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E0D5] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1917]">OCR Extraction Inspector</h3>
            <p className="text-xs text-[#78716C] mt-0.5">
              Expected contribution: {formatPkr(committee.monthlyAmount)}
            </p>
          </div>
          <ScanLine className="w-4 h-4 text-[#047857]" />
        </div>

        <div className="p-5 space-y-4">
          {ocrError && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B] leading-relaxed">
              {ocrError}
            </div>
          )}

          {!lastPreviewUrl && !scanning && !ocrError && (
            <div className="py-10 text-center space-y-2">
              <div className="w-10 h-10 rounded-lg bg-[#F7F5F0] border border-[#E5E0D5] mx-auto flex items-center justify-center">
                <ScanLine className="w-5 h-5 text-[#78716C]" />
              </div>
              <p className="text-sm font-medium text-[#1C1917]">Waiting for a receipt</p>
              <p className="text-xs text-[#78716C] max-w-xs mx-auto leading-relaxed">
                Drop any real Raast, JazzCash, or Easypaisa screenshot—or click a test receipt on
                the left—to inspect extracted amounts, reference IDs, and duplicate checks.
              </p>
            </div>
          )}

          {lastPreviewUrl && (
            <div className="border border-[#E5E0D5] rounded-lg overflow-hidden bg-[#F7F5F0]">
              <img
                src={lastPreviewUrl}
                alt="Uploaded transfer receipt preview"
                className="w-full max-h-60 object-contain mx-auto"
              />
            </div>
          )}

          {scanning && (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="h-8 rounded-md bg-[#F1EDE5] animate-pulse"
                />
              ))}
            </div>
          )}

          {lastOcr && lastPayment && (
            <div className="space-y-4">
              <div
                className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                  lastOcr.verificationStatus === 'verified'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : lastOcr.verificationStatus === 'flagged'
                    ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {lastOcr.verificationStatus === 'verified' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span className="capitalize">
                    {lastOcr.verificationStatus === 'verified'
                      ? 'Auto-verified & synced to ledger'
                      : lastOcr.verificationStatus === 'flagged'
                      ? 'Flagged for organizer review'
                      : 'Receipt rejected'}
                  </span>
                </div>
                <span className="text-xs font-mono tabular-nums">
                  {Math.round(lastOcr.confidence * 100)}%
                </span>
              </div>

              <div className="divide-y divide-[#EFEBE2] text-xs border-y border-[#EFEBE2]">
                <div className="flex justify-between py-2.5">
                  <span className="text-[#78716C]">Detected amount</span>
                  <span className="font-mono tabular-nums font-semibold text-[#1C1917]">
                    {formatPkr(lastOcr.amountPkr)}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#78716C]">Payment rail</span>
                  <span className="font-medium text-[#1C1917]">{lastOcr.provider}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#78716C]">Reference / TID</span>
                  <span className="font-mono text-[#1C1917]">
                    {lastOcr.transactionId || 'Missing'}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#78716C]">Sender on slip</span>
                  <span className="text-[#1C1917] text-right truncate max-w-[180px]">
                    {lastOcr.senderName || '—'}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#78716C]">Date on slip</span>
                  <span className="text-[#1C1917]">{lastOcr.dateText || '—'}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#78716C]">Transfer status</span>
                  <span className="capitalize text-[#1C1917]">{lastOcr.transferStatus}</span>
                </div>
              </div>

              {lastOcr.flags.length > 0 && (
                <div className="text-xs text-[#991B1B] space-y-1">
                  <p className="font-medium">Checks triggered:</p>
                  <p>{lastOcr.flags.map(flagLabel).join(' · ')}</p>
                </div>
              )}

              <p className="text-xs text-[#57534E] leading-relaxed">{lastOcr.summary}</p>

              {lastPayment.status !== 'verified' && lastPayment.status !== 'manual' && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    disabled={busyAction}
                    onClick={async () => {
                      await onApprovePayment(lastPayment);
                      setLastPayment({ ...lastPayment, status: 'manual' });
                      setLastOcr({ ...lastOcr, verificationStatus: 'verified', flags: [] });
                    }}
                    className="flex-1 px-3 py-2 text-xs font-medium bg-[#047857] text-white rounded-lg hover:bg-[#065F46] transition-colors disabled:opacity-50"
                  >
                    Approve manually
                  </button>
                  <button
                    disabled={busyAction}
                    onClick={async () => {
                      await onRejectPayment(lastPayment);
                      setLastPayment({ ...lastPayment, status: 'rejected' });
                      setLastOcr({ ...lastOcr, verificationStatus: 'rejected' });
                    }}
                    className="px-3 py-2 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2] transition-colors disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
