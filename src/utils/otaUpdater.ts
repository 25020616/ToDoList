import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

interface CapWebViewPlugin {
  setServerBasePath(options: { path: string }): Promise<void>;
  getServerBasePath(): Promise<{ path: string }>;
  persistServerBasePath(): Promise<void>;
}

const CapWebView = registerPlugin<CapWebViewPlugin>('WebView');

const OTA_BASE_URL = 'https://todolist.giahuydevtrai.online';
const SNAPSHOTS_ROOT = 'NoCloud/ionic_built_snapshots';
const OTA_APPLIED_VERSION_KEY = 'giahuy_todolist_ota_version_v1';

export interface OtaManifest {
  version: string;
  appVersion: string;
  builtAt: string;
  files: string[];
}

export function getCurrentAppVersion(): string {
  try {
    return typeof __APP_OTA_VERSION__ !== 'undefined' ? __APP_OTA_VERSION__ : '1.2.0';
  } catch {
    return '1.2.0';
  }
}

export function getCurrentSemver(): string {
  try {
    return typeof __APP_SEMVER__ !== 'undefined' ? __APP_SEMVER__ : '1.2.0';
  } catch {
    return '1.2.0';
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(''));
}

/**
 * Checks https://todolist.giahuydevtrai.online/ota-manifest.json for a newer build.
 * Returns the manifest if a newer version exists, or null if already up to date.
 */
export async function checkForOtaUpdate(): Promise<{
  hasUpdate: boolean;
  currentVersion: string;
  remoteManifest?: OtaManifest;
}> {
  const currentVersion = getCurrentAppVersion();
  const res = await fetch(`${OTA_BASE_URL}/ota-manifest.json?t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const remote = (await res.json()) as OtaManifest;
  if (!remote || !remote.version || !Array.isArray(remote.files) || !remote.files.includes('index.html')) {
    throw new Error('Invalid OTA manifest');
  }

  const lastApplied = localStorage.getItem(OTA_APPLIED_VERSION_KEY);
  const hasUpdate = remote.version !== currentVersion && remote.version !== lastApplied;
  return {
    hasUpdate,
    currentVersion,
    remoteManifest: remote,
  };
}

/**
 * Downloads the full static dist bundle into Capacitor's persistent OTA directory
 * (<Library>/NoCloud/ionic_built_snapshots/<versionId>/), switches CAPBridgeViewController's
 * serverBasePath, and persists it across cold app restarts — ZERO .IPA re-signing needed!
 */
export async function downloadAndApplyOtaUpdate(
  manifest: OtaManifest,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    // On web, a simple cache-busted reload gets the latest version immediately
    window.location.reload();
    return;
  }

  const safeFolder = manifest.version.replace(/[^A-Za-z0-9._-]/g, '_');
  const targetDir = `${SNAPSHOTS_ROOT}/${safeFolder}`;
  const total = manifest.files.length;
  let completed = 0;

  onProgress?.(0, total);

  // Download in clean small batches of 4 files to keep memory low & speed fast
  const batchSize = 4;
  for (let i = 0; i < manifest.files.length; i += batchSize) {
    const batch = manifest.files.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (relPath) => {
        const cleanRel = relPath.replace(/^\/+/, '');
        const resp = await fetch(`${OTA_BASE_URL}/${cleanRel}?v=${encodeURIComponent(manifest.version)}`, {
          cache: 'no-store',
        });
        if (!resp.ok) {
          throw new Error(`Failed downloading ${cleanRel} (${resp.status})`);
        }
        const buf = new Uint8Array(await resp.arrayBuffer());
        await Filesystem.writeFile({
          directory: Directory.Library,
          path: `${targetDir}/${cleanRel}`,
          data: uint8ToBase64(buf),
          recursive: true,
        });
        completed += 1;
        onProgress?.(completed, total);
      })
    );
  }

  // Resolve native POSIX directory path for CAPWebViewPlugin.setServerBasePath
  const uriRes = await Filesystem.getUri({
    directory: Directory.Library,
    path: targetDir,
  });
  const posixPath = decodeURIComponent(uriRes.uri.replace(/^file:\/\//, ''));

  // Clean up previous snapshots (keep only the newly installed one)
  try {
    const entries = await Filesystem.readdir({
      directory: Directory.Library,
      path: SNAPSHOTS_ROOT,
    });
    for (const item of entries.files) {
      if (item.name !== safeFolder) {
        await Filesystem.rmdir({
          directory: Directory.Library,
          path: `${SNAPSHOTS_ROOT}/${item.name}`,
          recursive: true,
        }).catch(() => {});
      }
    }
  } catch {
    // Ignore cleanup errors
  }

  localStorage.setItem(OTA_APPLIED_VERSION_KEY, manifest.version);
  await CapWebView.setServerBasePath({ path: posixPath });
  await CapWebView.persistServerBasePath();
}
