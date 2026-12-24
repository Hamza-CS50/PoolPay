/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Share2,
  Table2,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  createCommitteeWithMembers,
  deleteCommitteeById,
  fetchCommitteeDetails,
  fetchCommittees,
  markMemberPayoutDisbursed,
  postBotOrOrganizerMessage,
  recordPaymentAndMessage,
  seedSampleCommittee,
  swapMemberTurns,
  updateCommitteeSettings,
  updatePaymentStatus,
} from './lib/firestoreService';
import { formatPkr, getOrdinal } from './lib/format';
import {
  buildFlaggedReply,
  buildNudgeMessage,
  buildRejectedReply,
  buildVerifiedReply,
} from './lib/whatsappTemplates';
import type {
  ChatMessage,
  Committee,
  DerivedMemberRow,
  Member,
  NudgeLanguage,
  NudgeTone,
  OcrVerificationResult,
  PaymentRail,
  PaymentRecord,
  PaymentStatus,
  WorkspaceView,
} from './types/poolpay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LedgerOverview } from './components/LedgerOverview';
import { WhatsAppSimulator } from './components/WhatsAppSimulator';
import { PayoutRotation } from './components/PayoutRotation';
import { NudgeRules } from './components/NudgeRules';
import { CommitteesAndPlans } from './components/CommitteesAndPlans';
import { PublicLedgerView } from './components/PublicLedgerView';
import { ShareModal } from './components/ShareModal';

const HERO_DESK_IMAGE = '/src/assets/images/hero_ledger_desk_1798150200139.jpg';

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'ledger', label: 'Ledger Overview', icon: Table2 },
  { id: 'simulator', label: 'WhatsApp Bot', icon: MessageSquare },
  { id: 'payouts', label: 'Payout Rotation', icon: CalendarClock },
  { id: 'nudges', label: 'Nudges & Rules', icon: Bell },
  { id: 'committees', label: 'Committees & Plans', icon: Layers },
];

function PoolPayApp() {
  const [publicShareCode, setPublicShareCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('ledger');
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [committees, setCommittees] = useState<Committee[]>([]);
  const [activeCommitteeId, setActiveCommitteeId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [loadingCommittees, setLoadingCommittees] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [activeView, setActiveView] = useState<WorkspaceView>('ledger');
  const [simulatorMemberId, setSimulatorMemberId] = useState<string | undefined>(undefined);
  const [showShareModal, setShowShareModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadCommittees = useCallback(
    async (uid: string, selectId?: string) => {
      setLoadingCommittees(true);
      try {
        const list = await fetchCommittees(uid);
        setCommittees(list);
        if (list.length === 0) {
          setActiveCommitteeId(null);
          setMembers([]);
          setPayments([]);
          setMessages([]);
        } else if (selectId && list.some((c) => c.id === selectId)) {
          setActiveCommitteeId(selectId);
        } else {
          setActiveCommitteeId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0].id));
        }
      } finally {
        setLoadingCommittees(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!authReady || !user || publicShareCode) return;
    void loadCommittees(user.uid);
  }, [authReady, user, publicShareCode, loadCommittees]);

  const loadDetails = useCallback(async (uid: string, committeeId: string) => {
    setLoadingDetails(true);
    try {
      const data = await fetchCommitteeDetails(uid, committeeId);
      setMembers(data.members);
      setPayments(data.payments);
      setMessages(data.messages);
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user || !activeCommitteeId || publicShareCode) return;
    void loadDetails(user.uid, activeCommitteeId);
  }, [authReady, user, activeCommitteeId, publicShareCode, loadDetails]);

  const activeCommittee = useMemo(
    () => committees.find((c) => c.id === activeCommitteeId) || null,
    [committees, activeCommitteeId]
  );

  const memberRows: DerivedMemberRow[] = useMemo(() => {
    if (!activeCommittee) return [];
    const cyclePayments = payments.filter((p) => p.cycleNumber === activeCommittee.currentCycle);
    return members.map((member) => {
      const forMember = cyclePayments.filter((p) => p.memberId === member.id);
      const verified = forMember.find((p) => p.status === 'verified' || p.status === 'manual');
      const flagged = !verified ? forMember.find((p) => p.status === 'flagged') : undefined;
      const latest = verified || flagged || forMember[0] || null;
      return {
        member,
        latestPayment: latest,
        displayStatus: verified ? 'paid' : flagged ? 'flagged' : 'pending',
      };
    });
  }, [activeCommittee, members, payments]);

  const pendingNames = useMemo(
    () =>
      memberRows
        .filter((r) => r.displayStatus !== 'paid')
        .map((r) => r.member.name),
    [memberRows]
  );

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setCommittees([]);
    setActiveCommitteeId(null);
    setMembers([]);
    setPayments([]);
    setMessages([]);
  };

  const handleExitPublicView = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('ledger');
    window.history.replaceState({}, '', url.toString());
    setPublicShareCode(null);
  };

  const handleOpenPublicPreview = (shareCode: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('ledger', shareCode);
    window.history.replaceState({}, '', url.toString());
    setShowShareModal(false);
    setPublicShareCode(shareCode);
  };

  const handleSeedSample = async () => {
    if (!user) return;
    setBusyAction(true);
    try {
      const newId = await seedSampleCommittee(user.uid);
      await loadCommittees(user.uid, newId);
      setActiveView('ledger');
      showToast('Loaded Clifton Office Committee (12 members).');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateCommittee = async (payload: {
    name: string;
    description: string;
    monthlyAmount: number;
    startDate: string;
    nudgeDay: number;
    nudgeLanguage: NudgeLanguage;
    memberInputs: Array<{ name: string; phone: string; preferredRail: PaymentRail }>;
  }) => {
    if (!user) return;
    setBusyAction(true);
    try {
      const newId = await createCommitteeWithMembers({
        uid: user.uid,
        ...payload,
        nudgeTone: 'polite',
      });
      await loadCommittees(user.uid, newId);
      setActiveView('ledger');
      showToast(`Created "${payload.name}".`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteCommittee = async (cm: Committee) => {
    if (!user) return;
    setBusyAction(true);
    try {
      await deleteCommitteeById(cm);
      await loadCommittees(user.uid);
      showToast(`Deleted "${cm.name}".`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateCommittee = async (
    patch: Partial<
      Pick<
        Committee,
        'name' | 'description' | 'currentCycle' | 'nudgeDay' | 'nudgeLanguage' | 'nudgeTone' | 'lastNudgeAt'
      >
    >,
    toastMsg?: string
  ) => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      const updated = await updateCommitteeSettings({
        uid: user.uid,
        committee: activeCommittee,
        members,
        payments,
        patch,
      });
      setCommittees((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      if (toastMsg) showToast(toastMsg);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRunNudge = async () => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      const text = buildNudgeMessage({
        committee: activeCommittee,
        pendingNames,
        language: activeCommittee.nudgeLanguage,
        tone: activeCommittee.nudgeTone,
      });
      const msg = await postBotOrOrganizerMessage({
        uid: user.uid,
        committeeId: activeCommittee.id,
        cycleNumber: activeCommittee.currentCycle,
        senderType: 'bot',
        senderName: 'PoolPay Bot',
        text,
        language: activeCommittee.nudgeLanguage,
      });
      setMessages((prev) => [...prev, msg]);
      const nowIso = new Date().toISOString();
      const updated = await updateCommitteeSettings({
        uid: user.uid,
        committee: activeCommittee,
        members,
        payments,
        patch: { lastNudgeAt: nowIso },
      });
      setCommittees((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setActiveView('simulator');
      showToast(
        pendingNames.length > 0
          ? `Sent reminder for ${pendingNames.length} pending member(s).`
          : 'All members have paid — posted celebration update.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendOrganizerNote = async (text: string) => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      const msg = await postBotOrOrganizerMessage({
        uid: user.uid,
        committeeId: activeCommittee.id,
        cycleNumber: activeCommittee.currentCycle,
        senderType: 'organizer',
        senderName: user.displayName || 'Organizer',
        text,
        language: activeCommittee.nudgeLanguage,
      });
      setMessages((prev) => [...prev, msg]);
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyReceipt = async (params: {
    member: Member;
    imageDataUrl: string;
    mimeType: string;
    note: string;
  }): Promise<{ ocr: OcrVerificationResult; payment: PaymentRecord } | null> => {
    if (!user || !activeCommittee) return null;

    const existingTids = payments
      .filter((p) => p.transactionId.length > 0 && p.status !== 'rejected')
      .map((p) => p.transactionId);

    const response = await fetch('/api/verify-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: params.imageDataUrl,
        mimeType: params.mimeType,
        expectedAmountPkr: activeCommittee.monthlyAmount,
        existingTransactionIds: existingTids,
        memberName: params.member.name,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || 'Receipt OCR request failed.');
    }

    const ocr = data as OcrVerificationResult;

    const alreadyPaidCount = memberRows.filter((r) => r.displayStatus === 'paid').length;
    const isNowPaid =
      ocr.verificationStatus === 'verified' &&
      !memberRows.some((r) => r.member.id === params.member.id && r.displayStatus === 'paid');
    const nextPaidCount = alreadyPaidCount + (isNowPaid ? 1 : 0);

    const botReply =
      ocr.verificationStatus === 'verified'
        ? buildVerifiedReply({
            language: activeCommittee.nudgeLanguage,
            memberName: params.member.name,
            ocr,
            cycleNumber: activeCommittee.currentCycle,
            paidCount: nextPaidCount,
            totalMembers: members.length,
            shareCode: activeCommittee.shareCode,
          })
        : ocr.verificationStatus === 'flagged'
        ? buildFlaggedReply({
            language: activeCommittee.nudgeLanguage,
            memberName: params.member.name,
            ocr,
            expectedAmount: activeCommittee.monthlyAmount,
          })
        : buildRejectedReply({
            language: activeCommittee.nudgeLanguage,
            memberName: params.member.name,
            ocr,
          });

    const result = await recordPaymentAndMessage({
      uid: user.uid,
      committee: activeCommittee,
      members,
      existingPayments: payments,
      member: params.member,
      provider: ocr.provider,
      amountPkr: ocr.amountPkr,
      transactionId: ocr.transactionId,
      senderName: ocr.senderName || params.member.name,
      receiverName: ocr.receiverName || activeCommittee.name,
      dateText: ocr.dateText || 'Today',
      status: ocr.verificationStatus,
      ocrConfidence: ocr.confidence,
      flags: ocr.flags,
      summary: ocr.summary,
      memberMessageText: params.note,
      botReplyText: botReply,
      language: activeCommittee.nudgeLanguage,
      hasReceiptPreview: true,
    });

    setPayments((prev) => [result.payment, ...prev]);
    setMessages((prev) => [...prev, result.memberMsg, result.botMsg]);

    showToast(
      ocr.verificationStatus === 'verified'
        ? `Verified ${formatPkr(ocr.amountPkr)} from ${params.member.name}.`
        : ocr.verificationStatus === 'flagged'
        ? `Flagged ${params.member.name}'s receipt for review.`
        : `Rejected invalid receipt from ${params.member.name}.`
    );

    return { ocr, payment: result.payment };
  };

  const handleManualApprove = async (member: Member, existingPayment: PaymentRecord | null) => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      if (existingPayment) {
        await updatePaymentStatus({
          uid: user.uid,
          committee: activeCommittee,
          members,
          payments,
          paymentId: existingPayment.id,
          newStatus: 'manual',
          summary: 'Approved manually by organizer.',
          amountPkr: activeCommittee.monthlyAmount,
        });
        setPayments((prev) =>
          prev.map((p) =>
            p.id === existingPayment.id
              ? {
                  ...p,
                  status: 'manual',
                  amountPkr: activeCommittee.monthlyAmount,
                  flags: [],
                  summary: 'Approved manually by organizer.',
                }
              : p
          )
        );
      } else {
        const result = await recordPaymentAndMessage({
          uid: user.uid,
          committee: activeCommittee,
          members,
          existingPayments: payments,
          member,
          provider: 'Manual',
          amountPkr: activeCommittee.monthlyAmount,
          transactionId: `MAN-${Date.now().toString(36).toUpperCase().slice(-6)}`,
          senderName: member.name,
          receiverName: activeCommittee.name,
          dateText: new Date().toLocaleDateString('en-PK'),
          status: 'manual',
          ocrConfidence: 1,
          flags: [],
          summary: 'Marked paid manually by organizer.',
          memberMessageText: `Manual payment recorded for ${member.name}.`,
          botReplyText:
            activeCommittee.nudgeLanguage === 'roman_ur'
              ? `${member.name} ki ${formatPkr(activeCommittee.monthlyAmount)} payment organizer ne manually mark kar di hai.`
              : `${member.name}'s ${formatPkr(activeCommittee.monthlyAmount)} payment was recorded manually by the organizer.`,
          language: activeCommittee.nudgeLanguage,
          hasReceiptPreview: false,
        });
        setPayments((prev) => [result.payment, ...prev]);
        setMessages((prev) => [...prev, result.botMsg]);
      }
      showToast(`Approved ${member.name}'s payment.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handlePaymentStatusChange = async (payment: PaymentRecord, status: PaymentStatus) => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      const summary =
        status === 'rejected'
          ? 'Rejected by organizer after review.'
          : 'Approved manually by organizer.';
      await updatePaymentStatus({
        uid: user.uid,
        committee: activeCommittee,
        members,
        payments,
        paymentId: payment.id,
        newStatus: status,
        summary,
        amountPkr: status === 'manual' ? activeCommittee.monthlyAmount : undefined,
      });
      setPayments((prev) =>
        prev.map((p) =>
          p.id === payment.id
            ? {
                ...p,
                status,
                summary,
                amountPkr: status === 'manual' ? activeCommittee.monthlyAmount : p.amountPkr,
                flags: status === 'manual' ? [] : p.flags,
              }
            : p
        )
      );
      showToast(status === 'rejected' ? 'Payment rejected.' : 'Payment approved.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSwapTurns = async (memberA: Member, memberB: Member) => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      const nextMembers = await swapMemberTurns({
        uid: user.uid,
        committee: activeCommittee,
        members,
        payments,
        memberA,
        memberB,
      });
      setMembers(nextMembers);
      showToast(`Swapped payout turns for ${memberA.name} and ${memberB.name}.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMarkDisbursed = async (memberId: string, reference: string) => {
    if (!user || !activeCommittee) return;
    setBusyAction(true);
    try {
      const nextMembers = await markMemberPayoutDisbursed({
        uid: user.uid,
        committee: activeCommittee,
        members,
        payments,
        memberId,
        reference,
      });
      setMembers(nextMembers);
      showToast('Payout disbursement recorded.');
    } finally {
      setBusyAction(false);
    }
  };

  // Public shared read-only ledger route (?ledger=<shareCode>)
  if (publicShareCode) {
    return (
      <PublicLedgerView
        shareCode={publicShareCode}
        onExitPublicView={handleExitPublicView}
      />
    );
  }

  // Initial auth check loader
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center">
        <div className="text-sm text-[#57534E]">Loading PoolPay…</div>
      </div>
    );
  }

  // Unauthenticated Welcome View — Asymmetric Daylight Split
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] flex flex-col">
        <header className="border-b border-[#E5E0D5] bg-[#F7F5F0]">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <span className="text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0">
              PoolPay
            </span>
            <button
              onClick={() => void handleSignIn()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left 6 cols: Direct editorial copy + ruled capability ledger */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#1C1917] leading-[1.1]">
                  Every committee payment, verified from WhatsApp.
                </h1>
                <p className="text-base text-[#57534E] leading-relaxed max-w-xl">
                  Built for organizers managing 10 to 30 members across Pakistan. Drop a Raast,
                  JazzCash, or Easypaisa screenshot to extract the amount and reference ID, update
                  your live shared ledger, and nudge late payers on the 5th of every month.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    onClick={() => void handleSignIn()}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap"
                  >
                    Open Organizer Workspace
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-[#78716C]">
                    Free under 10 members · PKR 500/mo for larger pools
                  </span>
                </div>

                {authError && (
                  <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
                    {authError}
                  </p>
                )}
              </div>

              {/* Ruled ledger breakdown — no 3-card cliché */}
              <div className="border-t border-[#D5CEC0] divide-y divide-[#E5E0D5]">
                <div className="py-4 grid grid-cols-12 gap-4 items-baseline">
                  <span className="col-span-2 font-mono text-xs text-[#047857] font-semibold">
                    01
                  </span>
                  <div className="col-span-10">
                    <p className="text-sm font-semibold text-[#1C1917]">
                      OCR verification for Pakistani payment rails
                    </p>
                    <p className="text-xs text-[#57534E] mt-0.5 leading-relaxed">
                      Reads amount, sender, date, and reference TID from Raast, JazzCash, and
                      Easypaisa transfer slips and flags mismatches or duplicate IDs.
                    </p>
                  </div>
                </div>
                <div className="py-4 grid grid-cols-12 gap-4 items-baseline">
                  <span className="col-span-2 font-mono text-xs text-[#047857] font-semibold">
                    02
                  </span>
                  <div className="col-span-10">
                    <p className="text-sm font-semibold text-[#1C1917]">
                      Live shareable ledger link for every group member
                    </p>
                    <p className="text-xs text-[#57534E] mt-0.5 leading-relaxed">
                      Members check who paid and whose payout turn is next right from WhatsApp with
                      no app download and masked phone numbers.
                    </p>
                  </div>
                </div>
                <div className="py-4 grid grid-cols-12 gap-4 items-baseline">
                  <span className="col-span-2 font-mono text-xs text-[#047857] font-semibold">
                    03
                  </span>
                  <div className="col-span-10">
                    <p className="text-sm font-semibold text-[#1C1917]">
                      5th-of-month reminders in English or Roman Urdu
                    </p>
                    <p className="text-xs text-[#57534E] mt-0.5 leading-relaxed">
                      Automated polite or firm group nudges tag unpaid members once a month so
                      payouts stay on schedule without awkward manual chasing.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 6 cols: Daylight ledger flat-lay photography */}
            <div className="lg:col-span-6 border border-[#E5E0D5] rounded-xl overflow-hidden bg-[#EFEBE2] min-h-[340px]">
              <img
                src={HERO_DESK_IMAGE}
                alt="Open ledger notebook, emerald pen, smartphone, and chai cup on a bright oak desk"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </main>
      </div>
    );
  }

  const activeNavLabel = NAV_ITEMS.find((i) => i.id === activeView)?.label || 'Ledger Overview';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-[#E5E0D5]">
        <div className="h-16 px-6 flex items-center border-b border-[#E5E0D5]">
          <span className="text-lg font-bold tracking-tight text-[#1C1917]">PoolPay</span>
        </div>

        {/* Active Committee Switcher */}
        <div className="p-4 border-b border-[#E5E0D5]">
          <label htmlFor="sidebar-committee" className="block text-xs text-[#78716C] mb-1.5">
            Active committee
          </label>
          {committees.length > 0 ? (
            <select
              id="sidebar-committee"
              value={activeCommitteeId || ''}
              onChange={(e) => setActiveCommitteeId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-[#F7F5F0] border border-[#E5E0D5] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#047857]"
            >
              {committees.map((cm) => (
                <option key={cm.id} value={cm.id}>
                  {cm.name} ({cm.memberCount})
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs text-[#78716C]">No committees yet</p>
          )}
        </div>

        {/* Nav Links */}
        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                  isActive
                    ? 'bg-[#ECFDF5] text-[#047857] font-semibold'
                    : 'text-[#57534E] hover:bg-[#F7F5F0] hover:text-[#1C1917]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-[#E5E0D5] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#1C1917] truncate">
              {user.displayName || 'Organizer'}
            </p>
            <p className="text-xs text-[#78716C] truncate">{user.email}</p>
          </div>
          <button
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            className="p-2 text-[#78716C] hover:text-[#1C1917] rounded-lg transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1C1917]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white border-r border-[#E5E0D5] flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E0D5]">
              <span className="text-lg font-bold text-[#1C1917]">PoolPay</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-2 text-[#78716C]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg ${
                      isActive
                        ? 'bg-[#ECFDF5] text-[#047857] font-semibold'
                        : 'text-[#57534E]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E5E0D5] flex items-center justify-between">
              <span className="text-xs text-[#57534E] truncate">{user.email}</span>
              <button
                onClick={() => void handleSignOut()}
                className="text-xs font-medium text-[#B91C1C]"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Single-row Contextual Top Bar */}
        <header className="h-16 bg-white border-b border-[#E5E0D5] px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#57534E] hover:text-[#1C1917]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-[#1C1917] truncate">
              {activeCommittee ? `${activeCommittee.name} / ${activeNavLabel}` : activeNavLabel}
            </h1>
          </div>

          {activeCommittee && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowShareModal(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0] transition-colors whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share ledger
              </button>
              <button
                onClick={() => setActiveView('simulator')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Verify receipt
              </button>
            </div>
          )}
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loadingCommittees ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-[#E5E0D5] rounded-xl animate-pulse" />
              <div className="h-72 bg-white border border-[#E5E0D5] rounded-xl animate-pulse" />
            </div>
          ) : !activeCommittee && activeView !== 'committees' ? (
            /* Warm empty state with 1-click sample seed or create new */
            <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center space-y-5">
                <h2 className="text-2xl font-bold tracking-tight text-[#1C1917]">
                  Start your first committee ledger
                </h2>
                <p className="text-sm text-[#57534E] leading-relaxed">
                  Create a fresh committee with your own roster, or load a ready-to-test 12-member
                  Pakistani office pool ({formatPkr(10000)}/mo, auto-nudge on the {getOrdinal(5)}) to
                  try real receipt OCR and live ledger sharing immediately.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    onClick={() => void handleSeedSample()}
                    disabled={busyAction}
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-[#047857] rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    {busyAction ? 'Setting up…' : 'Load sample committee (12 members)'}
                  </button>
                  <button
                    onClick={() => setActiveView('committees')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D5CEC0] rounded-lg hover:bg-[#F7F5F0] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create blank committee
                  </button>
                </div>
              </div>
              <div className="lg:col-span-6 min-h-[260px] bg-[#EFEBE2]">
                <img
                  src={HERO_DESK_IMAGE}
                  alt="Committee ledger desk"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          ) : loadingDetails && activeView !== 'committees' ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-[#E5E0D5] rounded-xl animate-pulse" />
              <div className="h-80 bg-white border border-[#E5E0D5] rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeView === 'ledger' && activeCommittee && (
                <LedgerOverview
                  committee={activeCommittee}
                  members={members}
                  rows={memberRows}
                  onCycleChange={(cycle) =>
                    void handleUpdateCommittee({ currentCycle: cycle }, `Switched to Cycle ${cycle}.`)
                  }
                  onOpenSimulator={(memberId) => {
                    setSimulatorMemberId(memberId);
                    setActiveView('simulator');
                  }}
                  onOpenShare={() => setShowShareModal(true)}
                  onRunNudge={() => void handleRunNudge()}
                  onManualApprove={handleManualApprove}
                  onFlagOrReject={handlePaymentStatusChange}
                  busyAction={busyAction}
                />
              )}

              {activeView === 'simulator' && activeCommittee && (
                <WhatsAppSimulator
                  committee={activeCommittee}
                  members={members}
                  payments={payments}
                  messages={messages}
                  initialMemberId={simulatorMemberId}
                  onLanguageChange={(lang) =>
                    handleUpdateCommittee(
                      { nudgeLanguage: lang },
                      `Bot replies set to ${lang === 'roman_ur' ? 'Roman Urdu' : 'English'}.`
                    )
                  }
                  onRunNudge={handleRunNudge}
                  onSendOrganizerNote={handleSendOrganizerNote}
                  onVerifyReceipt={handleVerifyReceipt}
                  onApprovePayment={(p) => handlePaymentStatusChange(p, 'manual')}
                  onRejectPayment={(p) => handlePaymentStatusChange(p, 'rejected')}
                  busyAction={busyAction}
                />
              )}

              {activeView === 'payouts' && activeCommittee && (
                <PayoutRotation
                  committee={activeCommittee}
                  members={members}
                  onSwapTurns={handleSwapTurns}
                  onMarkDisbursed={handleMarkDisbursed}
                  busyAction={busyAction}
                />
              )}

              {activeView === 'nudges' && activeCommittee && (
                <NudgeRules
                  committee={activeCommittee}
                  pendingNames={pendingNames}
                  onSaveSettings={(patch) =>
                    handleUpdateCommittee(patch, 'Monthly nudge rules saved.')
                  }
                  onDispatchNudgeNow={handleRunNudge}
                  busyAction={busyAction}
                />
              )}

              {activeView === 'committees' && (
                <CommitteesAndPlans
                  committees={committees}
                  activeCommitteeId={activeCommitteeId}
                  onSelectCommittee={(id) => {
                    setActiveCommitteeId(id);
                    setActiveView('ledger');
                  }}
                  onCreateCommittee={handleCreateCommittee}
                  onDeleteCommittee={handleDeleteCommittee}
                  busyAction={busyAction}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Share Live Ledger Modal */}
      {showShareModal && activeCommittee && (
        <ShareModal
          committee={activeCommittee}
          onClose={() => setShowShareModal(false)}
          onOpenPreview={() => handleOpenPublicPreview(activeCommittee.shareCode)}
          onToast={showToast}
        />
      )}

      {/* Subtle completion toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium bg-[#1C1917] text-white rounded-lg border border-[#3A3532]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PoolPayApp />
    </ErrorBoundary>
  );
}
