import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { handleAdminConfigRequest } from './api/admin-config.ts';
import { handleEmergencyEscalateRequest } from './api/emergency-escalate.ts';
import { handleExotelWebhookRequest } from './api/exotel-webhook.ts';
import { handleFcmTokenRequest } from './api/fcm-token.ts';
import { isAdminAuthConfigured } from './server/adminAuth.ts';
import {
  handleEmergencyAlertPost,
  handleEmergencyStatus,
} from './server/emergencyApiHandler.ts';
import { getFcmConfig } from './server/fcmService.ts';
import { getResendConfig } from './server/resendService.ts';
import {
  getPublicFirebaseWebConfig,
  isEncryptedStoreAvailable,
  isProductionModeActive,
} from './server/secretStore.ts';
import { getTelegramConfig } from './server/telegramService.ts';

function speakeaseEmergencyApiPlugin(mode: string): Plugin {
  return {
    name: 'speakease-emergency-api',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '');

      const getRuntimeEnv = (): Record<string, string | undefined> => ({
        ...process.env,
        ...env,
      });

      const sendJson = (
        res: import('node:http').ServerResponse,
        statusCode: number,
        body: Record<string, unknown>,
      ) => {
        res.statusCode = statusCode;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
      };

      server.middlewares.use('/api/health', (_req, res) => {
        const runtimeEnv = getRuntimeEnv();
        sendJson(res, 200, {
          ok: true,
          service: 'speakease-backend',
          timestamp: new Date().toISOString(),
          adminAuth: isAdminAuthConfigured(runtimeEnv),
          encryptedStore: isEncryptedStoreAvailable(runtimeEnv),
          firebaseConfigured: getPublicFirebaseWebConfig(runtimeEnv).configured,
          telegramConfigured: getTelegramConfig(runtimeEnv).configured,
          resendConfigured: getResendConfig(runtimeEnv).configured,
          fcmConfigured: getFcmConfig(runtimeEnv).configured,
          productionModeEnabled: isProductionModeActive(runtimeEnv),
        });
      });

      server.middlewares.use('/api/public-config', (_req, res) => {
        const runtimeEnv = getRuntimeEnv();
        sendJson(res, 200, {
          firebase: getPublicFirebaseWebConfig(runtimeEnv),
          productionModeEnabled: isProductionModeActive(runtimeEnv),
        });
      });

      server.middlewares.use('/api/admin-config', (req, res) => {
        void handleAdminConfigRequest(req, res, getRuntimeEnv());
      });

      server.middlewares.use('/api/emergency-escalate', (req, res) => {
        void handleEmergencyEscalateRequest(req, res, getRuntimeEnv());
      });

      server.middlewares.use('/api/exotel-webhook', (req, res) => {
        void handleExotelWebhookRequest(req, res, getRuntimeEnv());
      });

      server.middlewares.use('/api/fcm-token', (req, res) => {
        void handleFcmTokenRequest(req, res, getRuntimeEnv());
      });

      server.middlewares.use('/api/emergency-alert', (req, res, next) => {
        const method = (req.method ?? 'GET').toUpperCase();
        const runtimeEnv = getRuntimeEnv();

        if (method === 'GET') {
          const result = handleEmergencyStatus(runtimeEnv);
          sendJson(res, result.statusCode, result.body);
          return;
        }

        if (method === 'POST') {
          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', () => {
            void (async () => {
              try {
                const raw = Buffer.concat(chunks).toString('utf-8');
                const parsed = raw ? JSON.parse(raw) : {};
                const result = await handleEmergencyAlertPost(parsed, runtimeEnv);
                sendJson(res, result.statusCode, result.body);
              } catch {
                sendJson(res, 400, {
                  ok: false,
                  configured: false,
                  error: 'Invalid JSON request body.',
                });
              }
            })();
          });
          req.on('error', () => {
            sendJson(res, 400, {
              ok: false,
              configured: false,
              error: 'Failed to read request body.',
            });
          });
          return;
        }

        if (method === 'OPTIONS') {
          next();
          return;
        }

        res.setHeader('Allow', 'GET, POST');
        sendJson(res, 405, { ok: false, error: `Method ${method} not allowed.` });
      });
    },
  };
}

function speakeaseOfflinePlugin(): Plugin {
  return {
    name: 'speakease-offline-sw',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const urls: string[] = ['/'];
      const walk = (dir: string, prefix = '') => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const rel = `${prefix}/${entry.name}`;
          if (entry.isDirectory()) {
            walk(path.join(dir, entry.name), rel);
          } else if (entry.name !== 'sw.js') {
            urls.push(rel);
          }
        }
      };
      walk(distDir);

      const buildVersion = `speakease-shell-${Date.now().toString(36)}`;
      const content = fs.readFileSync(swPath, 'utf-8');
      const updated = content
        .replace(
          /\/\*__CACHE_VERSION__\*\/speakease-shell-dev/,
          buildVersion,
        )
        .replace(
          /\/\*__PRECACHE_MANIFEST__\*\/\s*\[[\s\S]*?\]/,
          JSON.stringify(urls),
        );
      fs.writeFileSync(swPath, updated, 'utf-8');
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    speakeaseOfflinePlugin(),
    speakeaseEmergencyApiPlugin(mode),
  ],
}));
