import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  ChatMessage,
  Committee,
  Member,
  NudgeLanguage,
  NudgeTone,
  PaymentProvider,
  PaymentRail,
  PaymentRecord,
  PaymentStatus,
  PublicLedger,
  PublicRosterItem,
} from '../types/poolpay';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  generateSafeId,
  generateShareCode,
  getInitials,
  maskPhoneNumber,
} from './format';

const ORGANIZER_AVATAR = '/src/assets/images/avatar_organizer_aisha_1798150199105.jpg';
const TARIQ_AVATAR = '/src/assets/images/avatar_member_tariq_1798150199050.jpg';
const ZAINAB_AVATAR = '/src/assets/images/avatar_member_zainab_1798150201195.jpg';

export async function fetchCommittees(uid: string): Promise<Committee[]> {
  const path = 'committees';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Committee, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCommitteeDetails(
  uid: string,
  committeeId: string
): Promise<{
  members: Member[];
  payments: PaymentRecord[];
  messages: ChatMessage[];
}> {
  const membersPath = `committees/${committeeId}/members`;
  const paymentsPath = `committees/${committeeId}/payments`;
  const messagesPath = `committees/${committeeId}/messages`;

  const [membersSnap, paymentsSnap, messagesSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, membersPath),
        where('ownerId', '==', uid),
        where('committeeId', '==', committeeId),
        limit(50)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, membersPath)),
    getDocs(
      query(
        collection(db, paymentsPath),
        where('ownerId', '==', uid),
        where('committeeId', '==', committeeId),
        limit(120)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, paymentsPath)),
    getDocs(
      query(
        collection(db, messagesPath),
        where('ownerId', '==', uid),
        where('committeeId', '==', committeeId),
        limit(80)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, messagesPath)),
  ]);

  return {
    members: membersSnap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Member, 'id'>),
      }))
      .sort((a, b) => a.payoutTurn - b.payoutTurn),
    payments: paymentsSnap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PaymentRecord, 'id'>),
      }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)),
    messages: messagesSnap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }))
      .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)),
  };
}

export async function fetchPublicLedger(shareCode: string): Promise<PublicLedger | null> {
  const path = `publicLedgers/${shareCode}`;
  try {
    const snap = await getDoc(doc(db, 'publicLedgers', shareCode));
    if (!snap.exists()) return null;
    return snap.data() as PublicLedger;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncPublicLedger(params: {
  uid: string;
  committee: Committee;
  members: Member[];
  payments: PaymentRecord[];
}): Promise<void> {
  const { uid, committee, members, payments } = params;
  const cyclePayments = payments.filter((p) => p.cycleNumber === committee.currentCycle);

  let paidCount = 0;
  let flaggedCount = 0;
  let collectedAmount = 0;

  const rosterSummary: PublicRosterItem[] = members.slice(0, 50).map((member) => {
    const memberPayments = cyclePayments.filter((p) => p.memberId === member.id);
    const verified = memberPayments.find((p) => p.status === 'verified' || p.status === 'manual');
    const flagged = !verified ? memberPayments.find((p) => p.status === 'flagged') : undefined;

    if (verified) {
      paidCount += 1;
      collectedAmount += verified.amountPkr;
      return {
        name: member.name,
        initials: member.initials,
        maskedPhone: member.maskedPhone,
        payoutTurn: member.payoutTurn,
        status: 'paid',
        provider: verified.provider,
        amountPkr: verified.amountPkr,
        payoutDisbursed: member.payoutDisbursed,
      };
    }

    if (flagged) {
      flaggedCount += 1;
      return {
        name: member.name,
        initials: member.initials,
        maskedPhone: member.maskedPhone,
        payoutTurn: member.payoutTurn,
        status: 'flagged',
        provider: flagged.provider,
        amountPkr: flagged.amountPkr,
        payoutDisbursed: member.payoutDisbursed,
      };
    }

    return {
      name: member.name,
      initials: member.initials,
      maskedPhone: member.maskedPhone,
      payoutTurn: member.payoutTurn,
      status: 'pending',
      provider: member.preferredRail,
      amountPkr: 0,
      payoutDisbursed: member.payoutDisbursed,
    };
  });

  const pendingCount = Math.max(0, members.length - paidCount - flaggedCount);
  const recipient = members.find((m) => m.payoutTurn === committee.currentCycle);

  const path = `publicLedgers/${committee.shareCode}`;
  try {
    await setDoc(doc(db, 'publicLedgers', committee.shareCode), {
      ownerId: uid,
      committeeId: committee.id,
      shareCode: committee.shareCode,
      name: committee.name.slice(0, 80),
      currency: 'PKR',
      monthlyAmount: committee.monthlyAmount,
      totalCycles: committee.totalCycles,
      currentCycle: committee.currentCycle,
      memberCount: members.length,
      collectedAmount,
      paidCount,
      pendingCount,
      flaggedCount,
      currentRecipientName: (recipient?.name || '').slice(0, 80),
      nudgeDay: committee.nudgeDay,
      lastNudgeAt: committee.lastNudgeAt.slice(0, 40),
      rosterSummary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createCommitteeWithMembers(params: {
  uid: string;
  name: string;
  description: string;
  monthlyAmount: number;
  startDate: string;
  nudgeDay: number;
  nudgeLanguage: NudgeLanguage;
  nudgeTone: NudgeTone;
  memberInputs: Array<{ name: string; phone: string; preferredRail: PaymentRail }>;
}): Promise<string> {
  const {
    uid,
    name,
    description,
    monthlyAmount,
    startDate,
    nudgeDay,
    nudgeLanguage,
    nudgeTone,
    memberInputs,
  } = params;

  const committeeId = generateSafeId('cm');
  const shareCode = generateShareCode(name);
  const count = Math.max(2, Math.min(36, memberInputs.length));
  const planTier: 'free' | 'pro' = count >= 10 ? 'pro' : 'free';

  const batch = writeBatch(db);
  const committeeRef = doc(db, 'committees', committeeId);
  const committeePayload = {
    ownerId: uid,
    name: name.trim().slice(0, 80),
    description: description.trim().slice(0, 240),
    currency: 'PKR' as const,
    monthlyAmount: Math.max(100, Math.min(10000000, Math.round(monthlyAmount))),
    totalCycles: count,
    currentCycle: 1,
    startDate,
    nudgeDay: Math.max(1, Math.min(28, nudgeDay)),
    nudgeLanguage,
    nudgeTone,
    shareCode,
    memberCount: memberInputs.length,
    planTier,
    lastNudgeAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  batch.set(committeeRef, committeePayload);

  const memberModels: Member[] = [];
  memberInputs.slice(0, 36).forEach((input, idx) => {
    const memberId = generateSafeId('mb');
    const cleanName = input.name.trim().slice(0, 80);
    const cleanPhone = input.phone.trim().slice(0, 24);
    const memberRef = doc(db, `committees/${committeeId}/members`, memberId);
    const memberData = {
      ownerId: uid,
      committeeId,
      name: cleanName,
      initials: getInitials(cleanName),
      maskedPhone: maskPhoneNumber(cleanPhone || '+923000000000'),
      fullPhone: cleanPhone,
      payoutTurn: idx + 1,
      payoutDisbursed: false,
      payoutReference: '',
      preferredRail: input.preferredRail,
      avatarUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(memberRef, memberData);
    memberModels.push({
      id: memberId,
      ...memberData,
      createdAt: null,
      updatedAt: null,
    });
  });

  const welcomeId = generateSafeId('msg');
  batch.set(doc(db, `committees/${committeeId}/messages`, welcomeId), {
    ownerId: uid,
    committeeId,
    cycleNumber: 1,
    senderType: 'bot',
    senderName: 'PoolPay Bot',
    text:
      nudgeLanguage === 'roman_ur'
        ? `Assalam-o-Alaikum! ${committeePayload.name} group ab PoolPay se connect hai. Har mahine apna Raast, JazzCash, ya Easypaisa screenshot yahan share karein — auto-verify ho kar live ledger update ho jayega.`
        : `Welcome! ${committeePayload.name} is now connected to PoolPay. Drop your Raast, JazzCash, or Easypaisa transfer screenshot here each month to verify and update the live ledger automatically.`,
    language: nudgeLanguage,
    hasReceiptPreview: false,
    linkedPaymentId: '',
    receiptProvider: '',
    receiptAmountPkr: 0,
    receiptTid: '',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `committees/${committeeId}`);
  }

  await syncPublicLedger({
    uid,
    committee: {
      id: committeeId,
      ...committeePayload,
      createdAt: null,
      updatedAt: null,
    },
    members: memberModels,
    payments: [],
  });

  return committeeId;
}

export async function seedSampleCommittee(uid: string): Promise<string> {
  const committeeId = generateSafeId('cm');
  const shareCode = generateShareCode('clifton-office');
  const monthlyAmount = 10000;
  const totalCycles = 12;
  const currentCycle = 4;

  const roster: Array<{
    name: string;
    phone: string;
    rail: PaymentRail;
    avatar: string;
    status: 'paid' | 'pending' | 'flagged';
    tid?: string;
    amount?: number;
    disbursed?: boolean;
    payoutRef?: string;
  }> = [
    { name: 'Aisha Siddiqui', phone: '+92 321 4451029', rail: 'Raast', avatar: ORGANIZER_AVATAR, status: 'paid', tid: 'RST-9026-441208', disbursed: true, payoutRef: 'RAAST-OUT-0192' },
    { name: 'Tariq Mahmood', phone: '+92 300 8812340', rail: 'JazzCash', avatar: TARIQ_AVATAR, status: 'paid', tid: 'JC882103491', disbursed: true, payoutRef: 'RAAST-OUT-0241' },
    { name: 'Zainab Farooq', phone: '+92 333 2190841', rail: 'Easypaisa', avatar: ZAINAB_AVATAR, status: 'paid', tid: 'EP774120983', disbursed: true, payoutRef: 'RAAST-OUT-0309' },
    { name: 'Bilal Qureshi', phone: '+92 345 6601294', rail: 'Raast', avatar: '', status: 'paid', tid: 'RST-4126-559012' },
    { name: 'Sana Raza', phone: '+92 322 9087712', rail: 'Bank', avatar: '', status: 'paid', tid: 'MZN-8834201' },
    { name: 'Hamza Nawaz', phone: '+92 301 5539011', rail: 'Easypaisa', avatar: '', status: 'paid', tid: 'EP991244501' },
    { name: 'Hina Kamran', phone: '+92 334 7781233', rail: 'Raast', avatar: '', status: 'paid', tid: 'RST-2226-718204' },
    { name: 'Usman Sheikh', phone: '+92 302 4401988', rail: 'JazzCash', avatar: '', status: 'paid', tid: 'JC663918204' },
    { name: 'Mariam Tariq', phone: '+92 315 6671209', rail: 'Raast', avatar: '', status: 'flagged', tid: 'RST-5526-109382', amount: 8000 },
    { name: 'Saad Akram', phone: '+92 331 9981203', rail: 'JazzCash', avatar: '', status: 'pending' },
    { name: 'Nadia Hussain', phone: '+92 324 1129083', rail: 'Easypaisa', avatar: '', status: 'pending' },
    { name: 'Faisal Baig', phone: '+92 300 7129084', rail: 'Bank', avatar: '', status: 'pending' },
  ];

  const batch = writeBatch(db);
  const startDate = '2026-09-01';
  const committeePayload = {
    ownerId: uid,
    name: 'Clifton Office Committee',
    description: '12-member monthly office pool · PKR 120,000 lump-sum payout on the 10th.',
    currency: 'PKR' as const,
    monthlyAmount,
    totalCycles,
    currentCycle,
    startDate,
    nudgeDay: 5,
    nudgeLanguage: 'en' as NudgeLanguage,
    nudgeTone: 'polite' as NudgeTone,
    shareCode,
    memberCount: roster.length,
    planTier: 'pro' as const,
    lastNudgeAt: '2026-12-05T10:00:00Z',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'committees', committeeId), committeePayload);

  const memberModels: Member[] = [];
  const paymentModels: PaymentRecord[] = [];

  roster.forEach((row, idx) => {
    const memberId = generateSafeId('mb');
    const memberData = {
      ownerId: uid,
      committeeId,
      name: row.name,
      initials: getInitials(row.name),
      maskedPhone: maskPhoneNumber(row.phone),
      fullPhone: row.phone,
      payoutTurn: idx + 1,
      payoutDisbursed: Boolean(row.disbursed),
      payoutReference: row.payoutRef || '',
      preferredRail: row.rail,
      avatarUrl: row.avatar,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, `committees/${committeeId}/members`, memberId), memberData);
    memberModels.push({ id: memberId, ...memberData, createdAt: null, updatedAt: null });

    if (row.status === 'paid' || row.status === 'flagged') {
      const paymentId = generateSafeId('pay');
      const provider: PaymentProvider =
        row.rail === 'Bank' ? 'Bank Transfer' : row.rail;
      const isFlagged = row.status === 'flagged';
      const payData = {
        ownerId: uid,
        committeeId,
        memberId,
        memberName: row.name,
        cycleNumber: currentCycle,
        amountPkr: isFlagged ? row.amount || 8000 : monthlyAmount,
        expectedAmountPkr: monthlyAmount,
        provider,
        transactionId: row.tid || `REF-${idx + 101}`,
        senderName: row.name,
        receiverName: 'Clifton Office Committee',
        dateText: 'Dec 2026',
        status: (isFlagged ? 'flagged' : 'verified') as PaymentStatus,
        ocrConfidence: isFlagged ? 0.89 : 0.97,
        flags: isFlagged ? ['amount_mismatch'] : [],
        summary: isFlagged
          ? 'Receipt shows PKR 8,000 instead of expected PKR 10,000.'
          : `${provider} transfer of PKR 10,000 verified with reference ID.`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, `committees/${committeeId}/payments`, paymentId), payData);
      paymentModels.push({ id: paymentId, ...payData, createdAt: null, updatedAt: null });
    }
  });

  // Seed concise realistic WhatsApp conversation
  const sampleMessages: Array<Omit<ChatMessage, 'id' | 'ownerId' | 'committeeId' | 'createdAt'>> = [
    {
      cycleNumber: currentCycle,
      senderType: 'member',
      senderName: 'Bilal Qureshi',
      text: 'Shared my Raast transfer receipt for December (Cycle 4).',
      language: 'en',
      hasReceiptPreview: true,
      linkedPaymentId: '',
      receiptProvider: 'Raast',
      receiptAmountPkr: 10000,
      receiptTid: 'RST-4126-559012',
    },
    {
      cycleNumber: currentCycle,
      senderType: 'bot',
      senderName: 'PoolPay Bot',
      text:
        'Payment verified for Bilal Qureshi (Cycle 4).\n• Amount: PKR 10,000\n• Rail: Raast\n• Ref/TID: RST-4126-559012\nLive ledger updated: 8/12 members paid.',
      language: 'en',
      hasReceiptPreview: false,
      linkedPaymentId: '',
      receiptProvider: '',
      receiptAmountPkr: 0,
      receiptTid: '',
    },
    {
      cycleNumber: currentCycle,
      senderType: 'member',
      senderName: 'Mariam Tariq',
      text: 'Sent my committee share — please check screenshot.',
      language: 'en',
      hasReceiptPreview: true,
      linkedPaymentId: '',
      receiptProvider: 'Raast',
      receiptAmountPkr: 8000,
      receiptTid: 'RST-5526-109382',
    },
    {
      cycleNumber: currentCycle,
      senderType: 'bot',
      senderName: 'PoolPay Bot',
      text:
        'Mariam Tariq, this screenshot was flagged for manual review (Amount mismatch).\n• Detected amount: PKR 8,000 (expected PKR 10,000)\n• Ref/TID: RST-5526-109382\nPlease send the remaining PKR 2,000 or wait for organizer approval.',
      language: 'en',
      hasReceiptPreview: false,
      linkedPaymentId: '',
      receiptProvider: '',
      receiptAmountPkr: 0,
      receiptTid: '',
    },
  ];

  sampleMessages.forEach((m) => {
    const msgId = generateSafeId('msg');
    batch.set(doc(db, `committees/${committeeId}/messages`, msgId), {
      ownerId: uid,
      committeeId,
      ...m,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `committees/${committeeId}`);
  }

  await syncPublicLedger({
    uid,
    committee: {
      id: committeeId,
      ...committeePayload,
      createdAt: null,
      updatedAt: null,
    },
    members: memberModels,
    payments: paymentModels,
  });

  return committeeId;
}

export async function recordPaymentAndMessage(params: {
  uid: string;
  committee: Committee;
  members: Member[];
  existingPayments: PaymentRecord[];
  member: Member;
  provider: PaymentProvider;
  amountPkr: number;
  transactionId: string;
  senderName: string;
  receiverName: string;
  dateText: string;
  status: PaymentStatus;
  ocrConfidence: number;
  flags: string[];
  summary: string;
  memberMessageText: string;
  botReplyText: string;
  language: NudgeLanguage;
  hasReceiptPreview: boolean;
}): Promise<{ payment: PaymentRecord; memberMsg: ChatMessage; botMsg: ChatMessage }> {
  const {
    uid,
    committee,
    members,
    existingPayments,
    member,
    provider,
    amountPkr,
    transactionId,
    senderName,
    receiverName,
    dateText,
    status,
    ocrConfidence,
    flags,
    summary,
    memberMessageText,
    botReplyText,
    language,
    hasReceiptPreview,
  } = params;

  const paymentId = generateSafeId('pay');
  const memberMsgId = generateSafeId('msg');
  const botMsgId = generateSafeId('msg');

  const paymentData = {
    ownerId: uid,
    committeeId: committee.id,
    memberId: member.id,
    memberName: member.name.slice(0, 80),
    cycleNumber: committee.currentCycle,
    amountPkr: Math.max(0, Math.min(10000000, Number(amountPkr) || 0)),
    expectedAmountPkr: committee.monthlyAmount,
    provider,
    transactionId: transactionId.slice(0, 80),
    senderName: senderName.slice(0, 100),
    receiverName: receiverName.slice(0, 100),
    dateText: dateText.slice(0, 60),
    status,
    ocrConfidence: Math.max(0, Math.min(1, Number(ocrConfidence) || 0)),
    flags: flags.slice(0, 10),
    summary: summary.slice(0, 300),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const memberMsgData = {
    ownerId: uid,
    committeeId: committee.id,
    cycleNumber: committee.currentCycle,
    senderType: 'member' as const,
    senderName: member.name.slice(0, 80),
    text: memberMessageText.slice(0, 1500),
    language,
    hasReceiptPreview,
    linkedPaymentId: paymentId,
    receiptProvider: provider.slice(0, 40),
    receiptAmountPkr: paymentData.amountPkr,
    receiptTid: paymentData.transactionId,
    createdAt: serverTimestamp(),
  };

  const botMsgData = {
    ownerId: uid,
    committeeId: committee.id,
    cycleNumber: committee.currentCycle,
    senderType: 'bot' as const,
    senderName: 'PoolPay Bot',
    text: botReplyText.slice(0, 1500),
    language,
    hasReceiptPreview: false,
    linkedPaymentId: paymentId,
    receiptProvider: '',
    receiptAmountPkr: 0,
    receiptTid: '',
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, `committees/${committee.id}/payments`, paymentId), paymentData);
  batch.set(doc(db, `committees/${committee.id}/messages`, memberMsgId), memberMsgData);
  batch.set(doc(db, `committees/${committee.id}/messages`, botMsgId), botMsgData);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `committees/${committee.id}/payments`);
  }

  const paymentModel: PaymentRecord = {
    id: paymentId,
    ...paymentData,
    createdAt: null,
    updatedAt: null,
  };

  await syncPublicLedger({
    uid,
    committee,
    members,
    payments: [paymentModel, ...existingPayments],
  });

  return {
    payment: paymentModel,
    memberMsg: { id: memberMsgId, ...memberMsgData, createdAt: null },
    botMsg: { id: botMsgId, ...botMsgData, createdAt: null },
  };
}

export async function updatePaymentStatus(params: {
  uid: string;
  committee: Committee;
  members: Member[];
  payments: PaymentRecord[];
  paymentId: string;
  newStatus: PaymentStatus;
  summary: string;
  amountPkr?: number;
}): Promise<void> {
  const { uid, committee, members, payments, paymentId, newStatus, summary, amountPkr } = params;
  const path = `committees/${committee.id}/payments/${paymentId}`;
  const updatePayload: Record<string, unknown> = {
    status: newStatus,
    summary: summary.slice(0, 300),
    flags: newStatus === 'verified' || newStatus === 'manual' ? [] : ['flagged_review'],
    updatedAt: serverTimestamp(),
  };
  if (typeof amountPkr === 'number' && amountPkr >= 0) {
    updatePayload.amountPkr = amountPkr;
  }

  try {
    await updateDoc(doc(db, path), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const nextPayments = payments.map((p) =>
    p.id === paymentId
      ? {
          ...p,
          status: newStatus,
          summary,
          amountPkr: typeof amountPkr === 'number' ? amountPkr : p.amountPkr,
          flags: newStatus === 'verified' || newStatus === 'manual' ? [] : p.flags,
        }
      : p
  );
  await syncPublicLedger({ uid, committee, members, payments: nextPayments });
}

export async function postBotOrOrganizerMessage(params: {
  uid: string;
  committeeId: string;
  cycleNumber: number;
  senderType: 'bot' | 'organizer';
  senderName: string;
  text: string;
  language: NudgeLanguage;
}): Promise<ChatMessage> {
  const msgId = generateSafeId('msg');
  const path = `committees/${params.committeeId}/messages/${msgId}`;
  const payload = {
    ownerId: params.uid,
    committeeId: params.committeeId,
    cycleNumber: params.cycleNumber,
    senderType: params.senderType,
    senderName: params.senderName.slice(0, 80),
    text: params.text.slice(0, 1500),
    language: params.language,
    hasReceiptPreview: false,
    linkedPaymentId: '',
    receiptProvider: '',
    receiptAmountPkr: 0,
    receiptTid: '',
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return { id: msgId, ...payload, createdAt: null };
}

export async function updateCommitteeSettings(params: {
  uid: string;
  committee: Committee;
  members: Member[];
  payments: PaymentRecord[];
  patch: Partial<
    Pick<
      Committee,
      'name' | 'description' | 'currentCycle' | 'nudgeDay' | 'nudgeLanguage' | 'nudgeTone' | 'lastNudgeAt'
    >
  >;
}): Promise<Committee> {
  const { uid, committee, members, payments, patch } = params;
  const path = `committees/${committee.id}`;
  try {
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  const updated: Committee = { ...committee, ...patch };
  await syncPublicLedger({ uid, committee: updated, members, payments });
  return updated;
}

export async function swapMemberTurns(params: {
  uid: string;
  committee: Committee;
  members: Member[];
  payments: PaymentRecord[];
  memberA: Member;
  memberB: Member;
}): Promise<Member[]> {
  const { uid, committee, members, payments, memberA, memberB } = params;
  const batch = writeBatch(db);
  batch.update(doc(db, `committees/${committee.id}/members`, memberA.id), {
    payoutTurn: memberB.payoutTurn,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, `committees/${committee.id}/members`, memberB.id), {
    payoutTurn: memberA.payoutTurn,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `committees/${committee.id}/members`);
  }
  const nextMembers = members
    .map((m) => {
      if (m.id === memberA.id) return { ...m, payoutTurn: memberB.payoutTurn };
      if (m.id === memberB.id) return { ...m, payoutTurn: memberA.payoutTurn };
      return m;
    })
    .sort((a, b) => a.payoutTurn - b.payoutTurn);

  await syncPublicLedger({ uid, committee, members: nextMembers, payments });
  return nextMembers;
}

export async function markMemberPayoutDisbursed(params: {
  uid: string;
  committee: Committee;
  members: Member[];
  payments: PaymentRecord[];
  memberId: string;
  reference: string;
}): Promise<Member[]> {
  const { uid, committee, members, payments, memberId, reference } = params;
  const path = `committees/${committee.id}/members/${memberId}`;
  try {
    await updateDoc(doc(db, path), {
      payoutDisbursed: true,
      payoutReference: reference.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  const nextMembers = members.map((m) =>
    m.id === memberId ? { ...m, payoutDisbursed: true, payoutReference: reference } : m
  );
  await syncPublicLedger({ uid, committee, members: nextMembers, payments });
  return nextMembers;
}

export async function deleteCommitteeById(committee: Committee): Promise<void> {
  try {
    await deleteDoc(doc(db, 'publicLedgers', committee.shareCode));
    await deleteDoc(doc(db, 'committees', committee.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `committees/${committee.id}`);
  }
}
