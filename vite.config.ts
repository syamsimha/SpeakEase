import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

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

export default defineConfig({
  plugins: [react(), tailwindcss(), speakeaseOfflinePlugin()],
});
