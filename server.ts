import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '12mb' }));

// Shared server-side Gemini client
const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface OcrReceiptResponse {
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
}

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

app.post('/api/verify-receipt', async (req, res) => {
  try {
    if (!ai) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add your API key in Settings > Secrets.',
      });
    }

    const { imageBase64, mimeType, expectedAmountPkr, existingTransactionIds, memberName } =
      req.body ?? {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Missing receipt image data.' });
    }

    const cleanMime = typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType)
      ? mimeType === 'image/jpg'
        ? 'image/jpeg'
        : mimeType
      : 'image/png';

    // Strip optional data URL prefix if sent by client
    const base64Payload = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    if (!base64Payload || base64Payload.length > 10_000_000) {
      return res.status(400).json({ error: 'Invalid or oversized receipt image (max ~7MB).' });
    }

    const expectedAmount = Number(expectedAmountPkr);
    const knownTids: string[] = Array.isArray(existingTransactionIds)
      ? existingTransactionIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim().toUpperCase())
      : [];

    const prompt = `Analyze this image carefully to verify whether it is a genuine Pakistani digital payment transfer screenshot (Raast, JazzCash, Easypaisa, SadaPay, NayaPay, Meezan, HBL, UBL, Alfalah, or any bank transfer).

Extract the exact fields from the receipt text:
- isPaymentReceipt: true only if the image clearly shows a money transfer receipt/confirmation.
- provider: One of "Raast", "JazzCash", "Easypaisa", "Bank Transfer", or "Unknown".
- amountPkr: Numeric PKR amount transferred (integer or decimal, e.g. 10000). Use 0 if unreadable.
- senderName: Name or account title of sender (empty string if missing).
- receiverName: Name or account title of receiver (empty string if missing).
- transactionId: Exact TID / Reference ID / STAN / RRN shown on the slip (empty string if missing).
- dateText: Date and time printed on the receipt (empty string if missing).
- transferStatus: One of "completed", "pending", "failed", or "unknown".
- confidence: Confidence score from 0.0 to 1.0 based on clarity and completeness of fields.
- flags: Array of short machine-friendly warning codes if anything looks suspicious or off, such as "cropped_receipt", "low_readability", "possible_edit", "missing_tid", "pending_status", "failed_status", "non_receipt".
- summary: Concise 1-sentence human-readable summary of what you read on the slip.

Expected committee member sender context (for note only, do NOT fabricate if different): "${typeof memberName === 'string' ? memberName.slice(0, 80) : ''}".
Expected contribution amount: PKR ${Number.isFinite(expectedAmount) && expectedAmount > 0 ? expectedAmount : 0}.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a strict financial receipt OCR verifier for Pakistani ROSCA committees. Only report values visibly printed in the image. Never invent transaction IDs or amounts.',
      input: [
        {
          type: 'image',
          mime_type: cleanMime,
          data: base64Payload,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isPaymentReceipt: { type: 'boolean' },
            provider: {
              type: 'string',
              enum: ['Raast', 'JazzCash', 'Easypaisa', 'Bank Transfer', 'Unknown'],
            },
            amountPkr: { type: 'number' },
            senderName: { type: 'string' },
            receiverName: { type: 'string' },
            transactionId: { type: 'string' },
            dateText: { type: 'string' },
            transferStatus: {
              type: 'string',
              enum: ['completed', 'pending', 'failed', 'unknown'],
            },
            confidence: { type: 'number' },
            flags: {
              type: 'array',
              items: { type: 'string' },
            },
            summary: { type: 'string' },
          },
          required: [
            'isPaymentReceipt',
            'provider',
            'amountPkr',
            'senderName',
            'receiverName',
            'transactionId',
            'dateText',
            'transferStatus',
            'confidence',
            'flags',
            'summary',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'OCR service returned an empty response.' });
    }

    const parsed = JSON.parse(rawText) as OcrReceiptResponse;

    // Deterministic server-side verification checks
    const flags = new Set<string>(Array.isArray(parsed.flags) ? parsed.flags : []);
    const cleanTid = String(parsed.transactionId || '').trim();
    const numericAmount = Number.isFinite(Number(parsed.amountPkr)) ? Math.max(0, Number(parsed.amountPkr)) : 0;

    if (!parsed.isPaymentReceipt) {
      flags.add('non_receipt');
    }
    if (parsed.transferStatus === 'pending') {
      flags.add('pending_status');
    }
    if (parsed.transferStatus === 'failed') {
      flags.add('failed_status');
    }
    if (!cleanTid) {
      flags.add('missing_tid');
    } else if (knownTids.includes(cleanTid.toUpperCase())) {
      flags.add('duplicate_tid');
    }
    if (Number.isFinite(expectedAmount) && expectedAmount > 0 && parsed.isPaymentReceipt) {
      if (Math.abs(numericAmount - expectedAmount) >= 1) {
        flags.add('amount_mismatch');
      }
    }

    const flagArray = Array.from(flags).slice(0, 10);

    let verificationStatus: 'verified' | 'flagged' | 'rejected' = 'verified';
    if (!parsed.isPaymentReceipt || parsed.transferStatus === 'failed') {
      verificationStatus = 'rejected';
    } else if (flagArray.length > 0 || parsed.confidence < 0.72) {
      verificationStatus = 'flagged';
    }

    return res.json({
      isPaymentReceipt: Boolean(parsed.isPaymentReceipt),
      provider: parsed.provider || 'Unknown',
      amountPkr: numericAmount,
      senderName: String(parsed.senderName || '').slice(0, 100),
      receiverName: String(parsed.receiverName || '').slice(0, 100),
      transactionId: cleanTid.slice(0, 80),
      dateText: String(parsed.dateText || '').slice(0, 60),
      transferStatus: parsed.transferStatus || 'unknown',
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      flags: flagArray,
      summary: String(parsed.summary || '').slice(0, 300),
      verificationStatus,
    });
  } catch (err) {
    console.error('OCR verification error:', err);
    const message = err instanceof Error ? err.message : 'Unexpected OCR verification error.';
    if (message.includes('API_KEY_INVALID') || message.includes('403') || message.includes('PERMISSION_DENIED')) {
      return res.status(403).json({
        error: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.',
      });
    }
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        error: 'OCR quota temporarily reached. Please try again shortly or upgrade your key in Settings > Secrets.',
      });
    }
    return res.status(500).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', ocrConfigured: Boolean(ai) });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PoolPay server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PoolPay server:', err);
  process.exit(1);
});
