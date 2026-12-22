import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  authenticateAdminRequest,
  buildAdminSessionCookie,
  buildClearAdminCookie,
  createAdminSessionToken,
  isAdminAuthConfigured,
  verifyAdminPassword,
} from '../server/adminAuth.js';
import { getAuditLogs, recordAuditEvent } from '../server/auditLog.js';
import {
  validateAllIntegrations,
  validateIntegrationById,
} from '../server/integrationValidator.js';
import {
  deleteSecrets,
  getSecretMetadataList,
  isEncryptedStoreAvailable,
  isProductionModeActive,
  readRuntimeConfig,
  upsertSecrets,
  writeRuntimeConfig,
  type IntegrationId,
} from '../server/secretStore.js';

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

export async function handleAdminConfigRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined>,
) {
  const method = (req.method ?? 'GET').toUpperCase();
  const isHttps =
    (req.headers['x-forwarded-proto'] ?? '').toString().includes('https') ||
    env.VERCEL === '1';

  // POST action=login | action=logout (public auth lifecycle)
  if (method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return;
    }

    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'logout') {
      res.setHeader('Set-Cookie', buildClearAdminCookie());
      recordAuditEvent({ action: 'admin.logout', actor: 'admin', status: 'ok', detail: 'Admin logged out.' }, env);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (action === 'login') {
      const authStatus = isAdminAuthConfigured(env);
      if (!authStatus.configured) {
        sendJson(res, 503, {
          ok: false,
          error:
            'Admin authentication is not configured. Set SPEAKEASE_ADMIN_PASSWORD (min 8 chars) in .env or server environment variables.',
        });
        return;
      }
      const password = typeof body.password === 'string' ? body.password : '';
      if (!verifyAdminPassword(password, env)) {
        recordAuditEvent(
          {
            action: 'admin.login-failed',
            actor: 'unknown',
            status: 'error',
            detail: 'Invalid administrator password attempt.',
          },
          env,
        );
        sendJson(res, 401, { ok: false, error: 'Invalid administrator password.' });
        return;
      }
      const session = createAdminSessionToken('admin', env);
      if (!session) {
        sendJson(res, 503, { ok: false, error: 'Failed to create admin session.' });
        return;
      }
      res.setHeader('Set-Cookie', buildAdminSessionCookie(session.token, isHttps));
      recordAuditEvent(
        {
          action: 'admin.login',
          actor: 'admin',
          status: 'ok',
          detail: 'Administrator authenticated.',
        },
        env,
      );
      sendJson(res, 200, {
        ok: true,
        actor: 'admin',
        expiresAt: session.expiresAt,
      });
      return;
    }

    // All other POST actions require admin authentication
    const auth = await authenticateAdminRequest(req, env);
    if (!auth.authenticated) {
      sendJson(res, auth.configured ? 401 : 503, {
        ok: false,
        configured: auth.configured,
        error: auth.error,
      });
      return;
    }

    if (action === 'validate-one') {
      const integration = String(body.integration ?? '') as IntegrationId;
      const result = await validateIntegrationById(integration, env);
      recordAuditEvent(
        {
          action: 'integration.validate',
          actor: auth.actor ?? 'admin',
          integration,
          status: result.connected ? 'ok' : result.status === 'not-configured' ? 'warning' : 'error',
          detail: result.message,
        },
        env,
      );
      sendJson(res, 200, { ok: true, result });
      return;
    }

    if (action === 'validate-all') {
      const report = await validateAllIntegrations(env);
      recordAuditEvent(
        {
          action: 'integration.validate-all',
          actor: auth.actor ?? 'admin',
          status: report.allCriticalPassed ? 'ok' : 'warning',
          detail: report.allCriticalPassed
            ? 'All critical integrations verified.'
            : `Missing or failed: ${report.missingCriticalFields.join(', ') || 'check individual statuses'}.`,
        },
        env,
      );
      sendJson(res, 200, { ok: true, report });
      return;
    }

    if (action === 'enable-production') {
      const report = await validateAllIntegrations(env);
      if (!report.allCriticalPassed) {
        sendJson(res, 409, {
          ok: false,
          error:
            'Production mode is blocked until Firebase, Exotel, and MSG91 all pass live connection validation.',
          report,
        });
        return;
      }
      const saved = writeRuntimeConfig(
        {
          productionModeEnabled: true,
          productionEnabledAt: new Date().toISOString(),
          productionEnabledBy: auth.actor ?? 'admin',
        },
        env,
      );
      if (!saved.ok) {
        sendJson(res, 503, { ok: false, error: saved.error });
        return;
      }
      recordAuditEvent(
        {
          action: 'production.enable',
          actor: auth.actor ?? 'admin',
          status: 'ok',
          detail: 'Production calling and SMS mode enabled after live validation.',
        },
        env,
      );
      sendJson(res, 200, { ok: true, productionModeEnabled: true, report });
      return;
    }

    if (action === 'disable-production') {
      const saved = writeRuntimeConfig({ productionModeEnabled: false }, env);
      if (!saved.ok) {
        sendJson(res, 503, { ok: false, error: saved.error });
        return;
      }
      recordAuditEvent(
        {
          action: 'production.disable',
          actor: auth.actor ?? 'admin',
          status: 'warning',
          detail: 'Production mode disabled (switched to safe test mode).',
        },
        env,
      );
      sendJson(res, 200, { ok: true, productionModeEnabled: false });
      return;
    }

    sendJson(res, 400, { ok: false, error: `Unknown action: ${action}` });
    return;
  }

  // GET — returns ONLY metadata + masked values (never raw secrets)
  if (method === 'GET') {
    const authStatus = isAdminAuthConfigured(env);
    const storeStatus = isEncryptedStoreAvailable(env);
    const auth = await authenticateAdminRequest(req, env);

    if (!auth.authenticated) {
      sendJson(res, 200, {
        ok: true,
        authenticated: false,
        authConfigured: authStatus.configured,
        authModes: authStatus.modes,
        encryptedStore: storeStatus,
        productionModeEnabled: isProductionModeActive(env),
        error: auth.error,
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      authenticated: true,
      actor: auth.actor,
      authMethod: auth.method,
      authConfigured: authStatus.configured,
      authModes: authStatus.modes,
      encryptedStore: storeStatus,
      productionModeEnabled: isProductionModeActive(env),
      runtimeConfig: readRuntimeConfig(),
      fields: getSecretMetadataList(env),
      auditLogs: getAuditLogs(40),
    });
    return;
  }

  // PUT — save / replace secrets in encrypted server-side store
  if (method === 'PUT') {
    const auth = await authenticateAdminRequest(req, env);
    if (!auth.authenticated) {
      sendJson(res, auth.configured ? 401 : 503, {
        ok: false,
        configured: auth.configured,
        error: auth.error,
      });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return;
    }

    const updates =
      body.secrets && typeof body.secrets === 'object'
        ? (body.secrets as Record<string, string>)
        : {};
    const saveRes = upsertSecrets(env, updates);
    if (!saveRes.ok) {
      sendJson(res, 503, { ok: false, error: saveRes.error });
      return;
    }

    if (saveRes.updatedKeys.length > 0) {
      recordAuditEvent(
        {
          action: 'config.set',
          actor: auth.actor ?? 'admin',
          fields: saveRes.updatedKeys,
          status: 'ok',
          detail: `Updated ${saveRes.updatedKeys.length} credential field(s) in encrypted server store.`,
        },
        env,
      );
    }

    sendJson(res, 200, {
      ok: true,
      updatedKeys: saveRes.updatedKeys,
      fields: getSecretMetadataList(env),
      auditLogs: getAuditLogs(40),
    });
    return;
  }

  // DELETE — remove secret keys from encrypted server-side store
  if (method === 'DELETE') {
    const auth = await authenticateAdminRequest(req, env);
    if (!auth.authenticated) {
      sendJson(res, auth.configured ? 401 : 503, {
        ok: false,
        configured: auth.configured,
        error: auth.error,
      });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return;
    }

    const keys = Array.isArray(body.keys)
      ? body.keys.filter((k): k is string => typeof k === 'string')
      : [];
    const delRes = deleteSecrets(env, keys);
    if (!delRes.ok) {
      sendJson(res, 503, { ok: false, error: delRes.error });
      return;
    }

    if (delRes.deletedKeys.length > 0) {
      recordAuditEvent(
        {
          action: 'config.delete',
          actor: auth.actor ?? 'admin',
          fields: delRes.deletedKeys,
          status: 'warning',
          detail: `Deleted ${delRes.deletedKeys.length} credential field(s) from encrypted server store.`,
        },
        env,
      );
    }

    sendJson(res, 200, {
      ok: true,
      deletedKeys: delRes.deletedKeys,
      fields: getSecretMetadataList(env),
      auditLogs: getAuditLogs(40),
    });
    return;
  }

  res.setHeader('Allow', 'GET, POST, PUT, DELETE');
  sendJson(res, 405, { ok: false, error: `Method ${method} not allowed.` });
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleAdminConfigRequest(req, res, process.env);
}
