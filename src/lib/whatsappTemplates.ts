import type {
  Committee,
  NudgeLanguage,
  NudgeTone,
  OcrVerificationResult,
} from '../types/poolpay';
import { flagLabel, formatPkr, getLiveLedgerUrl, getOrdinal } from './format';

export function buildVerifiedReply(params: {
  language: NudgeLanguage;
  memberName: string;
  ocr: OcrVerificationResult;
  cycleNumber: number;
  paidCount: number;
  totalMembers: number;
  shareCode: string;
}): string {
  const { language, memberName, ocr, cycleNumber, paidCount, totalMembers, shareCode } = params;
  const amount = formatPkr(ocr.amountPkr);
  const tid = ocr.transactionId || 'N/A';
  const liveUrl = getLiveLedgerUrl(shareCode);

  if (language === 'roman_ur') {
    return (
      `Shukriya ${memberName}! Aapki Cycle ${cycleNumber} payment verify ho gayi hai.\n` +
      `Raqam: ${amount}\n` +
      `Zariya: ${ocr.provider}\n` +
      `Ref/TID: ${tid}\n` +
      `Live Ledger: ${paidCount}/${totalMembers} members paid.\n` +
      `Link: ${liveUrl}`
    );
  }

  return (
    `Payment verified for ${memberName} (Cycle ${cycleNumber}).\n` +
    `Amount: ${amount}\n` +
    `Rail: ${ocr.provider}\n` +
    `Ref/TID: ${tid}\n` +
    `Live ledger updated: ${paidCount}/${totalMembers} members paid.\n` +
    `View ledger: ${liveUrl}`
  );
}

export function buildFlaggedReply(params: {
  language: NudgeLanguage;
  memberName: string;
  ocr: OcrVerificationResult;
  expectedAmount: number;
}): string {
  const { language, memberName, ocr, expectedAmount } = params;
  const issues = ocr.flags.map(flagLabel).join(', ') || 'Needs organizer review';

  if (language === 'roman_ur') {
    return (
      `${memberName}, aapka screenshot auto-verify nahi ho saka (${issues}).\n` +
      `Parhi gayi raqam: ${formatPkr(ocr.amountPkr)} (Expected: ${formatPkr(expectedAmount)})\n` +
      `Ref/TID: ${ocr.transactionId || 'Unreadable'}\n` +
      `Clear screenshot dubara bhejein ya organizer approval ka intezar karein.`
    );
  }

  return (
    `${memberName}, this screenshot was flagged for manual review (${issues}).\n` +
    `Detected amount: ${formatPkr(ocr.amountPkr)} (expected ${formatPkr(expectedAmount)})\n` +
    `Ref/TID: ${ocr.transactionId || 'Not readable'}\n` +
    `Please upload a clearer receipt or wait for organizer approval.`
  );
}

export function buildRejectedReply(params: {
  language: NudgeLanguage;
  memberName: string;
  ocr: OcrVerificationResult;
}): string {
  const { language, memberName, ocr } = params;
  if (language === 'roman_ur') {
    return (
      `${memberName}, yeh valid payment screenshot nahi lag raha (${ocr.summary || 'Transfer confirm nahi hua'}).\n` +
      `Baraye meharbani Raast, JazzCash, ya Easypaisa ki complete confirmation slip share karein.`
    );
  }

  return (
    `${memberName}, we could not accept this image as a completed transfer receipt (${ocr.summary || 'Verification failed'}).\n` +
    `Please share the full Raast, JazzCash, or Easypaisa confirmation screenshot.`
  );
}

export function buildNudgeMessage(params: {
  committee: Pick<Committee, 'name' | 'monthlyAmount' | 'currentCycle' | 'nudgeDay' | 'shareCode'>;
  pendingNames: string[];
  language: NudgeLanguage;
  tone: NudgeTone;
}): string {
  const { committee, pendingNames, language, tone } = params;
  const amount = formatPkr(committee.monthlyAmount);
  const mentions =
    pendingNames.length > 0
      ? pendingNames.map((n) => `@${n.split(' ')[0]}`).join(', ')
      : '';
  const dueOrdinal = getOrdinal(committee.nudgeDay);
  const liveUrl = getLiveLedgerUrl(committee.shareCode);

  if (pendingNames.length === 0) {
    return language === 'roman_ur'
      ? `Zabardast! ${committee.name} ke Cycle ${committee.currentCycle} ke sab members ne ${amount} jama karwa diye hain.`
      : `All settled! Every member in ${committee.name} has paid ${amount} for Cycle ${committee.currentCycle}.`;
  }

  if (language === 'roman_ur') {
    if (tone === 'firm') {
      return (
        `Zaroori Reminder (${dueOrdinal} of month) — ${committee.name}\n` +
        `Cycle ${committee.currentCycle} ki ${amount} payment abhi pending hai.\n` +
        `Pending members: ${mentions}\n` +
        `Aaj Raast, JazzCash, ya Easypaisa screenshot group mein bhej dein taake payout delay na ho.\n` +
        `Live ledger: ${liveUrl}`
      );
    }
    return (
      `Assalam-o-Alaikum! (${dueOrdinal} reminder) — ${committee.name}\n` +
      `Cycle ${committee.currentCycle} ki ${amount} kameti pending hai:\n` +
      `${mentions}\n` +
      `Transfer karke screenshot yahan share kar dein; bot khud verify kar ke ledger update kar dega.\n` +
      `Live ledger: ${liveUrl}`
    );
  }

  if (tone === 'firm') {
    return (
      `Action required (${dueOrdinal} of month) — ${committee.name}\n` +
      `Cycle ${committee.currentCycle} contribution (${amount}) is now overdue for: ${mentions}\n` +
      `Please drop your Raast, JazzCash, or Easypaisa receipt screenshot in this group today so the monthly payout stays on schedule.\n` +
      `Live ledger: ${liveUrl}`
    );
  }

  return (
    `Friendly reminder (${dueOrdinal} of month) — ${committee.name}\n` +
    `Cycle ${committee.currentCycle} payment of ${amount} is still pending for: ${mentions}\n` +
    `Once transferred, reply with your Raast, JazzCash, or Easypaisa screenshot and PoolPay will verify and update the ledger.\n` +
    `Live ledger: ${liveUrl}`
  );
}

export function buildGroupShareAnnouncement(
  committee: Pick<Committee, 'name' | 'monthlyAmount' | 'currentCycle' | 'nudgeDay' | 'shareCode'>,
  url: string,
  language: NudgeLanguage
): string {
  const amount = formatPkr(committee.monthlyAmount);
  if (language === 'roman_ur') {
    return (
      `${committee.name} — Live Ledger\n` +
      `Monthly: ${amount} · Cycle ${committee.currentCycle}\n` +
      `Apna status aur payout turn bina app download kiye yahan dekhein:\n${url}\n\n` +
      `Har mahine ki ${getOrdinal(committee.nudgeDay)} tareekh ko auto-reminder aayega.`
    );
  }

  return (
    `${committee.name} — Live Committee Ledger\n` +
    `Monthly: ${amount} · Cycle ${committee.currentCycle}\n` +
    `Check paid status and upcoming payout turns anytime (no app download needed):\n${url}`
  );
}
