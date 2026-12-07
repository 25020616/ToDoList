import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const APP_VERSION = '1.4.0';
const BUILD_STAMP = new Date()
  .toISOString()
  .replace(/[-:T.Z]/g, '')
  .slice(0, 14);
const OTA_VERSION = `${APP_VERSION}-${BUILD_STAMP}`;

function collectDistFiles(rootDir: string, currentDir = rootDir): string[] {
  const results: string[] = [];
  const skip = new Set(['CNAME', '.nojekyll', 'ota-manifest.json', 'sw.js']);
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistFiles(rootDir, full));
    } else if (!skip.has(entry.name)) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

function otaManifestPlugin(): Plugin {
  return {
    name: 'todolist-ota-manifest',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      if (!fs.existsSync(distDir)) return;
      const files = collectDistFiles(distDir);
      const manifest = {
        version: OTA_VERSION,
        appVersion: APP_VERSION,
        builtAt: new Date().toISOString(),
        files,
      };
      fs.writeFileSync(
        path.join(distDir, 'ota-manifest.json'),
        JSON.stringify(manifest, null, 2),
        'utf-8'
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), otaManifestPlugin()],
  base: '/',
  define: {
    __APP_OTA_VERSION__: JSON.stringify(OTA_VERSION),
    __APP_SEMVER__: JSON.stringify(APP_VERSION),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
