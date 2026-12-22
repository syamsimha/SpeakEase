import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createAndStartEmergencyEscalation,
  getEmergencyRecord,
  listEmergencyRecords,
  triggerTwoWayBridge,
  type EscalationCaregiverRecord,
  type EmergencyRequestRecord,
} from '../server/escalationEngine.js';

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const bodyProp = (req as IncomingMessage & { body?: unknown }).body;
    if (bodyProp !== undefined) {
      if (typeof bodyProp === 'string') {
        try {
          resolve(JSON.parse(bodyProp) as Record<string, unknown>);
        } catch (err) {
          reject(err);
        }
        return;
      }
      resolve((bodyProp ?? {}) as Record<string, unknown>);
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

export async function handleEmergencyEscalateRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined>,
) {
  const method = (req.method ?? 'GET').toUpperCase();
  const parsedUrl = new URL(req.url ?? '/', 'http://localhost');

  if (method === 'GET') {
    const id = parsedUrl.searchParams.get('id');
    if (id) {
      const record = getEmergencyRecord(id);
      if (!record) {
        sendJson(res, 404, { ok: false, error: `Emergency ${id} not found.` });
        return;
      }
      sendJson(res, 200, { ok: true, record });
      return;
    }
    sendJson(res, 200, { ok: true, records: listEmergencyRecords(20) });
    return;
  }

  if (method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return;
    }

    if (body.action === 'bridge') {
      const emergencyId = typeof body.emergencyId === 'string' ? body.emergencyId : '';
      if (!emergencyId) {
        sendJson(res, 400, { ok: false, error: 'emergencyId is required.' });
        return;
      }
      const bridgeRes = await triggerTwoWayBridge({ emergencyId, env });
      sendJson(res, bridgeRes.ok ? 200 : 400, {
        ok: bridgeRes.ok,
        record: bridgeRes.record,
        error: bridgeRes.error,
      });
      return;
    }

    const caregivers = Array.isArray(body.caregivers)
      ? (body.caregivers as EscalationCaregiverRecord[])
      : [];
    const location = (body.location ?? { status: 'unavailable' }) as EmergencyRequestRecord['location'];
    const userContact = (body.userContact ?? { name: '', phone: '' }) as {
      name: string;
      phone: string;
    };

    const result = await createAndStartEmergencyEscalation({
      emergencyType:
        typeof body.emergencyType === 'string' ? body.emergencyType : 'Emergency Alert',
      emergencyPhrase:
        typeof body.emergencyPhrase === 'string' ? body.emergencyPhrase : '',
      userContact,
      location,
      caregivers,
      testMode: Boolean(body.testMode),
      env,
    });

    sendJson(res, 200, {
      ok: true,
      duplicate: result.duplicate,
      productionModeActive: result.productionModeActive,
      record: result.record,
    });
    return;
  }

  res.setHeader('Allow', 'GET, POST');
  sendJson(res, 405, { ok: false, error: `Method ${method} not allowed.` });
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleEmergencyEscalateRequest(req, res, process.env);
}
