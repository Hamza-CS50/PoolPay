import type { Timestamp } from 'firebase/firestore';

export type PaymentRail = 'Raast' | 'JazzCash' | 'Easypaisa' | 'Bank';
export type PaymentProvider =
  | 'Raast'
  | 'JazzCash'
  | 'Easypaisa'
  | 'Bank Transfer'
  | 'Manual'
  | 'Unknown';
export type PaymentStatus = 'verified' | 'flagged' | 'rejected' | 'manual';
export type NudgeLanguage = 'en' | 'roman_ur';
export type NudgeTone = 'polite' | 'firm';
export type PlanTier = 'free' | 'pro';
export type WorkspaceView =
  | 'ledger'
  | 'simulator'
  | 'payouts'
  | 'nudges'
  | 'committees';

export interface Committee {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  currency: 'PKR';
  monthlyAmount: number;
  totalCycles: number;
  currentCycle: number;
  startDate: string; // YYYY-MM-DD
  nudgeDay: number;
  nudgeLanguage: NudgeLanguage;
  nudgeTone: NudgeTone;
  shareCode: string;
  memberCount: number;
  planTier: PlanTier;
  lastNudgeAt: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Member {
  id: string;
  ownerId: string;
  committeeId: string;
  name: string;
  initials: string;
  maskedPhone: string;
  fullPhone: string;
  payoutTurn: number;
  payoutDisbursed: boolean;
  payoutReference: string;
  preferredRail: PaymentRail;
  avatarUrl: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  committeeId: string;
  memberId: string;
  memberName: string;
  cycleNumber: number;
  amountPkr: number;
  expectedAmountPkr: number;
  provider: PaymentProvider;
  transactionId: string;
  senderName: string;
  receiverName: string;
  dateText: string;
  status: PaymentStatus;
  ocrConfidence: number;
  flags: string[];
  summary: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  committeeId: string;
  cycleNumber: number;
  senderType: 'member' | 'bot' | 'organizer';
  senderName: string;
  text: string;
  language: NudgeLanguage;
  hasReceiptPreview: boolean;
  linkedPaymentId: string;
  receiptProvider: string;
  receiptAmountPkr: number;
  receiptTid: string;
  createdAt: Timestamp | null;
}

export interface PublicRosterItem {
  name: string;
  initials: string;
  maskedPhone: string;
  payoutTurn: number;
  status: 'paid' | 'pending' | 'flagged';
  provider: string;
  amountPkr: number;
  payoutDisbursed: boolean;
}

export interface PublicLedger {
  ownerId: string;
  committeeId: string;
  shareCode: string;
  name: string;
  currency: 'PKR';
  monthlyAmount: number;
  totalCycles: number;
  currentCycle: number;
  memberCount: number;
  collectedAmount: number;
  paidCount: number;
  pendingCount: number;
  flaggedCount: number;
  currentRecipientName: string;
  nudgeDay: number;
  lastNudgeAt: string;
  rosterSummary: PublicRosterItem[];
  updatedAt: Timestamp | null;
}

export interface OcrVerificationResult {
  isPaymentReceipt: boolean;
  provider: 'Raast' | 'JazzCash' | 'Easypaisa' | 'Bank Transfer' | 'Unknown';
  amountPkr: number;
  senderName: string;
  receiverName: string;
  transactionId: string;
  dateText: string;
  transferStatus: 'completed' | 'pending' | 'failed' | 'unknown';
  confidence: number;
  flags: string[];
  summary: string;
  verificationStatus: 'verified' | 'flagged' | 'rejected';
}

export interface DerivedMemberRow {
  member: Member;
  latestPayment: PaymentRecord | null;
  displayStatus: 'paid' | 'pending' | 'flagged';
}
