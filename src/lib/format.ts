export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString('en-PK')}`;
}

export function formatShortPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe >= 1000000) return `PKR ${(safe / 1000000).toFixed(2).replace(/\.00$/, '')}M`;
  if (safe >= 100000) return `PKR ${(safe / 1000).toFixed(0)}k`;
  return formatPkr(safe);
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function maskPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.length < 7) return '+92 ••• ••00';
  const last4 = cleaned.slice(-4);
  return `${cleaned.slice(0, 4)} ••• ${last4}`;
}

export function generateShareCode(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 14) || 'pool';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${slug}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getOrdinal(day: number): string {
  const j = day % 10;
  const k = day % 100;
  if (j === 1 && k !== 11) return `${day}st`;
  if (j === 2 && k !== 12) return `${day}nd`;
  if (j === 3 && k !== 13) return `${day}rd`;
  return `${day}th`;
}

export function getCycleMonthLabel(startDate: string, cycleNumber: number): string {
  const base = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return `Month ${cycleNumber}`;
  base.setMonth(base.getMonth() + (cycleNumber - 1));
  return base.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function flagLabel(flag: string): string {
  const map: Record<string, string> = {
    duplicate_tid: 'Duplicate reference ID',
    amount_mismatch: 'Amount mismatch',
    non_receipt: 'Not a payment receipt',
    missing_tid: 'Reference ID unreadable',
    pending_status: 'Transfer still pending',
    failed_status: 'Transfer failed',
    cropped_receipt: 'Receipt appears cropped',
    low_readability: 'Low image readability',
    possible_edit: 'Possible visual alteration',
  };
  return map[flag] || flag.replace(/_/g, ' ');
}

export function getLiveLedgerUrl(shareCode: string): string {
  const url = new URL(window.location.href);
  url.search = `?ledger=${encodeURIComponent(shareCode)}`;
  url.hash = '';
  return url.toString();
}
