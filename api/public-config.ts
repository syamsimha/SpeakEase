import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getPublicFirebaseWebConfig,
  isProductionModeActive,
} from '../server/secretStore.js';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const env = process.env;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      firebase: getPublicFirebaseWebConfig(env),
      productionModeEnabled: isProductionModeActive(env),
    }),
  );
}
