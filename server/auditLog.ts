import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type AuditAction =
  | 'config.set'
  | 'config.replace'
  | 'config.delete'
  | 'integration.validate'
  | 'integration.validate-all'
  | 'production.enable'
  | 'production.disable'
  | 'admin.login'
  | 'admin.login-failed'
  | 'admin.logout'
  | 'emergency.create'
  | 'emergency.call'
  | 'emergency.accept'
  | 'emergency.bridge'
  | 'emergency.sms'
  | 'emergency.telegram'
  | 'emergency.email'
  | 'emergency.fcm'
  | 'webhook.rejected';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditAction;
  actor: string;
  integration?: string;
  fields?: string[];
  status: 'ok' | 'warning' | 'error';
  detail: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUDIT_LOG_PATH = path.join(DATA_DIR, 'audit.log.jsonl');
const MAX_MEMORY_ENTRIES = 200;
const memoryAuditLog: AuditLogEntry[] = [];

export function recordAuditEvent(
  event: Omit<AuditLogEntry, 'id' | 'timestamp'>,
  env: Record<string, string | undefined> = process.env,
): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: `aud-${crypto.randomBytes(6).toString('hex')}`,
    timestamp: new Date().toISOString(),
    action: event.action,
    actor: event.actor,
    integration: event.integration,
    fields: event.fields,
    status: event.status,
    detail: event.detail.slice(0, 400),
  };

  memoryAuditLog.unshift(entry);
  if (memoryAuditLog.length > MAX_MEMORY_ENTRIES) {
    memoryAuditLog.length = MAX_MEMORY_ENTRIES;
  }

  if (env.VERCEL !== '1') {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.appendFileSync(AUDIT_LOG_PATH, `${JSON.stringify(entry)}\n`, {
        encoding: 'utf-8',
        mode: 0o600,
      });
    } catch {
      // Keep in-memory copy when filesystem is unavailable
    }
  }

  return entry;
}

export function getAuditLogs(limit = 50): AuditLogEntry[] {
  const safeLimit = Math.max(1, Math.min(200, limit));
  try {
    if (fs.existsSync(AUDIT_LOG_PATH)) {
      const lines = fs
        .readFileSync(AUDIT_LOG_PATH, 'utf-8')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const parsed: AuditLogEntry[] = [];
      for (let i = lines.length - 1; i >= 0 && parsed.length < safeLimit; i--) {
        try {
          parsed.push(JSON.parse(lines[i]) as AuditLogEntry);
        } catch {
          // Skip malformed line
        }
      }
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Fall through to memory ring buffer
  }
  return memoryAuditLog.slice(0, safeLimit);
}
