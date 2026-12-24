export interface SampleReceiptSpec {
  id: string;
  label: string;
  provider: 'Raast' | 'JazzCash' | 'Easypaisa';
  amountPkr: number;
  senderName: string;
  receiverName: string;
  tid: string;
  statusText: 'Completed' | 'Successful' | 'Pending';
  accent: string;
  bgTint: string;
  badgeNote: string;
}

/**
 * Generates a realistic PNG transfer receipt screenshot via HTML Canvas
 * so users can test the real server-side Gemini OCR pipeline with one click.
 */
export function generateReceiptDataUrl(spec: SampleReceiptSpec): string {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 820;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#F8F7F4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top provider header
  ctx.fillStyle = spec.accent;
  ctx.fillRect(0, 0, canvas.width, 150);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(spec.provider, 38, 68);

  ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(
    spec.provider === 'Raast'
      ? 'Instant Payment System · Receipt'
      : `${spec.provider} Transfer Confirmation`,
    38,
    102
  );

  // Receipt card body
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E5E0D5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(28, 128, 504, 610, 16);
  ctx.fill();
  ctx.stroke();

  // Status icon circle
  ctx.fillStyle = spec.statusText === 'Pending' ? '#FEF3C7' : spec.bgTint;
  ctx.beginPath();
  ctx.arc(280, 206, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = spec.statusText === 'Pending' ? '#B45309' : spec.accent;
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.statusText === 'Pending' ? '!' : '✓', 280, 218);

  // Status label
  ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = spec.statusText === 'Pending' ? '#B45309' : spec.accent;
  ctx.fillText(`Transfer ${spec.statusText}`, 280, 272);

  // Amount
  ctx.font = 'bold 48px "JetBrains Mono", monospace';
  ctx.fillStyle = '#1C1917';
  ctx.fillText(`PKR ${spec.amountPkr.toLocaleString('en-PK')}.00`, 280, 336);

  // Divider
  ctx.textAlign = 'left';
  ctx.strokeStyle = '#ECE7DC';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(60, 376);
  ctx.lineTo(500, 376);
  ctx.stroke();

  // Key-value rows
  const nowStr = new Date().toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const rows: Array<[string, string]> = [
    ['Reference / TID', spec.tid],
    ['Date & Time', nowStr],
    ['From Account', spec.senderName],
    ['To Committee Pool', spec.receiverName],
    ['Payment Channel', spec.provider],
    ['Fee', 'PKR 0.00'],
    ['Status', spec.statusText],
  ];

  let y = 426;
  rows.forEach(([label, value], index) => {
    ctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillStyle = '#78716C';
    ctx.fillText(label, 62, y);

    ctx.font =
      label.includes('TID')
        ? '600 17px "JetBrains Mono", monospace'
        : '600 17px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillStyle = '#1C1917';
    ctx.textAlign = 'right';
    ctx.fillText(value, 498, y);
    ctx.textAlign = 'left';

    if (index < rows.length - 1) {
      ctx.strokeStyle = '#F3EFE7';
      ctx.beginPath();
      ctx.moveTo(62, y + 18);
      ctx.lineTo(498, y + 18);
      ctx.stroke();
    }
    y += 44;
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.font = '400 14px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = '#A8A29E';
  ctx.fillText(
    'Generated test receipt for live OCR verification · No real funds moved',
    280,
    784
  );

  return canvas.toDataURL('image/png');
}

export function buildPresetSpecs(params: {
  memberName: string;
  committeeName: string;
  expectedAmount: number;
  existingTid?: string;
}): SampleReceiptSpec[] {
  const { memberName, committeeName, expectedAmount, existingTid } = params;
  const suffix = Math.floor(100000 + Math.random() * 899999);
  const randCode = Math.floor(10 + Math.random() * 89);

  return [
    {
      id: 'raast-ok',
      label: 'Raast receipt',
      provider: 'Raast',
      amountPkr: expectedAmount,
      senderName: memberName,
      receiverName: `${committeeName}`,
      tid: `RST-${randCode}26-${suffix}`,
      statusText: 'Completed',
      accent: '#047857',
      bgTint: '#ECFDF5',
      badgeNote: 'Exact amount match',
    },
    {
      id: 'jazzcash-ok',
      label: 'JazzCash receipt',
      provider: 'JazzCash',
      amountPkr: expectedAmount,
      senderName: memberName,
      receiverName: `${committeeName}`,
      tid: `JC${suffix}8491`,
      statusText: 'Successful',
      accent: '#991B1B',
      bgTint: '#FEF2F2',
      badgeNote: 'Exact amount match',
    },
    {
      id: 'easypaisa-ok',
      label: 'Easypaisa receipt',
      provider: 'Easypaisa',
      amountPkr: expectedAmount,
      senderName: memberName,
      receiverName: `${committeeName}`,
      tid: `EP${suffix}302`,
      statusText: 'Successful',
      accent: '#065F46',
      bgTint: '#ECFDF5',
      badgeNote: 'Exact amount match',
    },
    {
      id: 'mismatch',
      label: 'Wrong amount',
      provider: 'Raast',
      amountPkr: Math.max(1000, expectedAmount - 2000),
      senderName: memberName,
      receiverName: `${committeeName}`,
      tid: `RST-ERR-${suffix}`,
      statusText: 'Completed',
      accent: '#B45309',
      bgTint: '#FFFBEB',
      badgeNote: 'Tests mismatch check',
    },
    {
      id: 'duplicate',
      label: 'Duplicate TID',
      provider: 'JazzCash',
      amountPkr: expectedAmount,
      senderName: memberName,
      receiverName: `${committeeName}`,
      tid: existingTid || 'RST-9026-441208',
      statusText: 'Successful',
      accent: '#7C2D12',
      bgTint: '#FFF7ED',
      badgeNote: 'Tests duplicate guard',
    },
  ];
}
