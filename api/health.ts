import type { IncomingMessage, ServerResponse } from 'node:http';
import { isAdminAuthConfigured } from '../server/adminAuth.js';
import { getFcmConfig } from '../server/fcmService.js';
import { getResendConfig } from '../server/resendService.js';
import {
  getPublicFirebaseWebConfig,
  isEncryptedStoreAvailable,
  isProductionModeActive,
} from '../server/secretStore.js';
import { getTelegramConfig } from '../server/telegramService.js';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const env = process.env;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      ok: true,
      service: 'speakease-backend',
      timestamp: new Date().toISOString(),
      adminAuth: isAdminAuthConfigured(env),
      encryptedStore: isEncryptedStoreAvailable(env),
      firebaseConfigured: getPublicFirebaseWebConfig(env).configured,
      telegramConfigured: getTelegramConfig(env).configured,
      resendConfigured: getResendConfig(env).configured,
      fcmConfigured: getFcmConfig(env).configured,
      productionModeEnabled: isProductionModeActive(env),
    }),
  );
}
