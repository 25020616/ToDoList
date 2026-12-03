import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

export const MAX_IOS_RINGTONE_SEC = 29; // Apple UNNotificationSound max is 30s
const TARGET_SAMPLE_RATE = 22050;
const IDB_NAME = 'giahuy_todolist_ringtones_v1';
const IDB_STORE = 'audio_blobs';
const IDB_KEY = 'active_custom_ringtone';

export interface MusicSearchTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl: string;
  spotifyUrl?: string;
  durationHintSec: number;
}

export interface DecodedTrackBuffer {
  audioBuffer: AudioBuffer;
  peaks: number[];
  durationSec: number;
}

export function formatSecToMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function parseMmSsToSec(raw: string): number | null {
  const clean = raw.trim();
  const mmss = clean.match(/^(\d{1,2}):(\d{1,2})(?:\.(\d+))?$/);
  if (mmss) {
    const m = Number(mmss[1]);
    const s = Number(mmss[2]);
    const frac = mmss[3] ? Number(`0.${mmss[3]}`) : 0;
    if (s >= 60) return null;
    return m * 60 + s + frac;
  }
  const plain = Number(clean);
  if (!Number.isNaN(plain) && plain >= 0) return plain;
  return null;
}

export function isSpotifyUrl(input: string): boolean {
  return /open\.spotify\.com\/(intl-[a-z-]+\/)?track\/[A-Za-z0-9]+|^spotify:track:[A-Za-z0-9]+/i.test(
    input.trim()
  );
}

export function normalizeSpotifyTrackUrl(input: string): string | null {
  const trimmed = input.trim();
  const uriMatch = trimmed.match(/^spotify:track:([A-Za-z0-9]+)/i);
  if (uriMatch) {
    return `https://open.spotify.com/track/${uriMatch[1]}`;
  }
  const urlMatch = trimmed.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]+)/i);
  if (urlMatch) {
    return `https://open.spotify.com/track/${urlMatch[1]}`;
  }
  return null;
}

/**
 * Resolves a pasted Spotify track URL via Spotify's official public oEmbed API,
 * then finds matching high-quality 30s audio preview streams via iTunes Search API.
 * Also supports direct song/artist search queries!
 */
export async function searchSpotifyOrSong(query: string): Promise<{
  tracks: MusicSearchTrack[];
  spotifyResolvedTitle?: string;
  spotifyUrl?: string;
}> {
  const trimmed = query.trim();
  if (!trimmed) return { tracks: [] };

  let searchTerm = trimmed;
  let spotifyUrl: string | undefined;
  let spotifyThumb: string | undefined;
  let spotifyResolvedTitle: string | undefined;

  const normalizedUrl = normalizeSpotifyTrackUrl(trimmed);
  if (normalizedUrl) {
    spotifyUrl = normalizedUrl;
    try {
      const oembedRes = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
      );
      if (oembedRes.ok) {
        const data = (await oembedRes.json()) as {
          title?: string;
          thumbnail_url?: string;
        };
        if (data.title) {
          spotifyResolvedTitle = data.title;
          searchTerm = data.title;
        }
        if (data.thumbnail_url) {
          spotifyThumb = data.thumbnail_url;
        }
      }
    } catch {
      // Fallback: continue with raw input
    }
  }

  // Search iTunes VN first (great coverage for V-Pop & global), then merge US if needed
  const fetchItunes = async (country: string, limit: number) => {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&media=music&entity=song&country=${country}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        artworkUrl100?: string;
        previewUrl?: string;
      }>;
    };
    return (json.results ?? []).filter((r) => !!r.previewUrl && !!r.trackName);
  };

  let results = await fetchItunes('VN', 8);
  if (results.length < 3) {
    const globalRes = await fetchItunes('US', 6);
    const seen = new Set(results.map((r) => r.trackId));
    for (const item of globalRes) {
      if (!seen.has(item.trackId)) results.push(item);
    }
  }

  const tracks: MusicSearchTrack[] = results.slice(0, 8).map((r, idx) => ({
    id: String(r.trackId ?? `${idx}_${Date.now()}`),
    title: r.trackName ?? searchTerm,
    artist: r.artistName ?? 'Unknown Artist',
    album: r.collectionName,
    artworkUrl:
      idx === 0 && spotifyThumb
        ? spotifyThumb
        : r.artworkUrl100?.replace('100x100bb', '300x300bb'),
    previewUrl: r.previewUrl!,
    spotifyUrl:
      spotifyUrl ??
      `https://open.spotify.com/search/${encodeURIComponent(`${r.trackName ?? ''} ${r.artistName ?? ''}`.trim())}`,
    durationHintSec: 30,
  }));

  return { tracks, spotifyResolvedTitle, spotifyUrl };
}

function getAudioContext(): AudioContext {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctor();
}

export function extractWaveformPeaks(buffer: AudioBuffer, barCount = 80): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / barCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 180));
    for (let j = start; j < end; j += step) {
      const abs = Math.abs(channel[j]);
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
}

export async function decodeAudioFromUrl(url: string): Promise<DecodedTrackBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch audio (${res.status})`);
  const arrBuf = await res.arrayBuffer();
  const ctx = getAudioContext();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrBuf.slice(0));
    return {
      audioBuffer,
      peaks: extractWaveformPeaks(audioBuffer, 80),
      durationSec: audioBuffer.duration,
    };
  } finally {
    ctx.close().catch(() => {});
  }
}

export async function decodeAudioFromFile(file: File): Promise<DecodedTrackBuffer> {
  const arrBuf = await file.arrayBuffer();
  const ctx = getAudioContext();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrBuf.slice(0));
    return {
      audioBuffer,
      peaks: extractWaveformPeaks(audioBuffer, 80),
      durationSec: audioBuffer.duration,
    };
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Slices [startSec, endSec] (clamped to <= 29s for iOS UNNotificationSound),
 * resamples to 22.05kHz mono, applies smooth fade-in/fade-out, normalizes volume,
 * and encodes a valid 16-bit Linear PCM .WAV Uint8Array + Blob.
 */
export function encodeTrimmedClipToWav(
  source: AudioBuffer,
  startSec: number,
  endSec: number,
  fadeInOut = true
): { wavBytes: Uint8Array; blob: Blob; actualDurationSec: number } {
  const safeStart = Math.max(0, Math.min(source.duration - 0.5, startSec));
  const safeEnd = Math.min(
    source.duration,
    Math.max(safeStart + 1, Math.min(endSec, safeStart + MAX_IOS_RINGTONE_SEC))
  );
  const clipDuration = safeEnd - safeStart;

  const srcRate = source.sampleRate;
  const srcStartIdx = Math.floor(safeStart * srcRate);
  const srcEndIdx = Math.min(source.length, Math.floor(safeEnd * srcRate));
  const srcLen = Math.max(1, srcEndIdx - srcStartIdx);

  // Mix down to mono float array
  const monoSrc = new Float32Array(srcLen);
  const chCount = source.numberOfChannels;
  for (let c = 0; c < chCount; c++) {
    const data = source.getChannelData(c);
    for (let i = 0; i < srcLen; i++) {
      monoSrc[i] += data[srcStartIdx + i] / chCount;
    }
  }

  // Linear resample to TARGET_SAMPLE_RATE (compact ~1.2MB for 29s, crisp on iPhone speaker)
  const outLen = Math.max(1, Math.floor(clipDuration * TARGET_SAMPLE_RATE));
  const resampled = new Float32Array(outLen);
  const ratio = (srcLen - 1) / Math.max(1, outLen - 1);
  let peak = 0.0001;

  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = monoSrc[idx] ?? 0;
    const s1 = monoSrc[Math.min(srcLen - 1, idx + 1)] ?? s0;
    const sample = s0 + (s1 - s0) * frac;
    resampled[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }

  // Normalize to -0.9 dBFS + smooth fade-in (0.35s) / fade-out (0.65s)
  const gain = Math.min(2.5, 0.9 / peak);
  const fadeInSamples = fadeInOut ? Math.min(Math.floor(0.35 * TARGET_SAMPLE_RATE), Math.floor(outLen * 0.25)) : 0;
  const fadeOutSamples = fadeInOut ? Math.min(Math.floor(0.65 * TARGET_SAMPLE_RATE), Math.floor(outLen * 0.3)) : 0;

  const dataByteLen = outLen * 2;
  const wavBuffer = new ArrayBuffer(44 + dataByteLen);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataByteLen, true);

  let offset = 44;
  for (let i = 0; i < outLen; i++) {
    let env = 1;
    if (fadeInSamples > 0 && i < fadeInSamples) {
      env = i / fadeInSamples;
    } else if (fadeOutSamples > 0 && i > outLen - fadeOutSamples) {
      env = (outLen - i) / fadeOutSamples;
    }
    const clamped = Math.max(-1, Math.min(1, resampled[i] * gain * env));
    view.setInt16(offset, Math.round(clamped * 32767), true);
    offset += 2;
  }

  const wavBytes = new Uint8Array(wavBuffer);
  const blob = new Blob([wavBytes], { type: 'audio/wav' });
  return { wavBytes, blob, actualDurationSec: clipDuration };
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(''));
}

/* ===== IndexedDB persistence for custom trimmed WAV Blob ===== */
function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomRingtoneBlob(blob: Blob): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB errors in private browsing
  }
}

export async function loadCustomRingtoneBlob(): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearCustomRingtoneBlob(): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

/**
 * Installs a trimmed 16-bit PCM .wav into iOS <AppSandbox>/Library/Sounds/<filename>.
 * Apple's UNNotificationSound(named:) automatically loads custom lock-screen sounds
 * from Library/Sounds/ without needing to recompile the .IPA!
 */
export async function installCustomSoundToIosLibrary(
  wavBytes: Uint8Array
): Promise<string> {
  const filename = `custom_alarm_${Date.now().toString(36)}.wav`;
  if (!Capacitor.isNativePlatform()) {
    return filename;
  }

  try {
    // Clean up older custom_alarm_*.wav files so storage stays lean
    try {
      const existing = await Filesystem.readdir({
        directory: Directory.Library,
        path: 'Sounds',
      });
      for (const entry of existing.files) {
        if (entry.name.startsWith('custom_alarm_') && entry.name.endsWith('.wav')) {
          await Filesystem.deleteFile({
            directory: Directory.Library,
            path: `Sounds/${entry.name}`,
          }).catch(() => {});
        }
      }
    } catch {
      // Sounds/ folder may not exist yet — recursive: true creates it below
    }

    const base64 = uint8ToBase64(wavBytes);
    await Filesystem.writeFile({
      directory: Directory.Library,
      path: `Sounds/${filename}`,
      data: base64,
      recursive: true,
    });
  } catch {
    // Fall back gracefully if write fails
  }

  return filename;
}
