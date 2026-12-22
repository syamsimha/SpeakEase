import type { IncomingMessage, ServerResponse } from 'node:http';
import { processExotelWebhookEvent } from '../server/escalationEngine.js';

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const bodyProp = (req as IncomingMessage & { body?: unknown }).body;
    if (bodyProp !== undefined) {
      resolve(typeof bodyProp === 'string' ? bodyProp : JSON.stringify(bodyProp));
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

export async function handleExotelWebhookRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined>,
) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const emergencyId = url.searchParams.get('reqId') ?? '';
  const slot = Number.parseInt(url.searchParams.get('slot') ?? '0', 10);
  const sig = url.searchParams.get('sig') ?? '';

  let payload: Record<string, string> = {};
  if ((req.method ?? 'GET').toUpperCase() === 'POST') {
    try {
      const raw = await readRawBody(req);
      const contentType = (req.headers['content-type'] ?? '').toLowerCase();
      if (contentType.includes('application/json') && raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        for (const [k, v] of Object.entries(parsed)) {
          payload[k] = String(v ?? '');
        }
      } else if (raw) {
        const form = new URLSearchParams(raw);
        for (const [k, v] of form.entries()) {
          payload[k] = v;
        }
      }
    } catch {
      payload = {};
    }
  }

  const callStatus =
    payload.Status ||
    payload.CallStatus ||
    url.searchParams.get('Status') ||
    url.searchParams.get('CallStatus') ||
    '';
  const digits =
    payload.digits ||
    payload.Digits ||
    url.searchParams.get('digits') ||
    url.searchParams.get('Digits') ||
    '';
  const callSid =
    payload.CallSid || url.searchParams.get('CallSid') || undefined;

  const result = await processExotelWebhookEvent({
    emergencyId,
    slot,
    signature: sig,
    callStatus,
    digits,
    callSid,
    env,
  });

  res.statusCode = result.statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(result.body));
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleExotelWebhookRequest(req, res, process.env);
}
