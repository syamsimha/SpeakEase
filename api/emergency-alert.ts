import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  handleEmergencyAlertPost,
  handleEmergencyStatus,
} from '../server/emergencyApiHandler.js';

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const bodyProp = (req as IncomingMessage & { body?: unknown }).body;
    if (bodyProp !== undefined) {
      if (typeof bodyProp === 'string') {
        try {
          resolve(JSON.parse(bodyProp));
        } catch (err) {
          reject(err);
        }
        return;
      }
      resolve(bodyProp);
      return;
    }

    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const method = (req.method ?? 'GET').toUpperCase();

  if (method === 'GET') {
    const result = handleEmergencyStatus(process.env);
    sendJson(res, result.statusCode, result.body);
    return;
  }

  if (method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      const result = await handleEmergencyAlertPost(payload, process.env);
      sendJson(res, result.statusCode, result.body);
    } catch {
      sendJson(res, 400, {
        ok: false,
        configured: false,
        error: 'Invalid JSON request body.',
      });
    }
    return;
  }

  res.setHeader('Allow', 'GET, POST');
  sendJson(res, 405, {
    ok: false,
    error: `Method ${method} not allowed.`,
  });
}
