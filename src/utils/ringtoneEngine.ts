import { Capacitor, CapacitorHttp } from '@capacitor/core';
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
  sourceLabel?: 'Spotify' | 'Apple Music' | 'Deezer' | 'Direct Audio';
  durationHintSec: number;
}

export interface SearchMusicResult {
  tracks: MusicSearchTrack[];
  resolvedSource?: 'Spotify' | 'YouTube' | 'Apple Music' | 'SoundCloud' | 'Direct Audio';
  spotifyResolvedTitle?: string;
  spotifyUrl?: string;
  directAudioTrack?: MusicSearchTrack;
  diagnosticHint?: string;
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

/** Extracts the first http(s) URL from raw input (handles iPhone Share Sheet text + URL). */
function extractEmbeddedUrl(input: string): string | null {
  const match = input.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].replace(/[),.;]+$/, '') : null;
}

export function isDirectAudioUrl(input: string): boolean {
  const url = extractEmbeddedUrl(input.trim()) ?? input.trim();
  return (
    /^https?:\/\/.+\.(mp3|m4a|wav|ogg|aac|flac|opus)(\?.*)?$/i.test(url) ||
    /^https?:\/\/(p\.scdn\.co\/mp3-preview|audio-ssl\.itunes\.apple\.com|cdnt-preview\.dzcdn\.net)\//i.test(
      url
    )
  );
}

export function extractSpotifyTrackId(input: string): string | null {
  const trimmed = input.trim();
  const uriMatch = trimmed.match(/spotify:track:([A-Za-z0-9]+)/i);
  if (uriMatch) return uriMatch[1];
  const urlMatch = trimmed.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([A-Za-z0-9]+)/i
  );
  if (urlMatch) return urlMatch[1];
  return null;
}

export function isSpotifyShortLink(input: string): boolean {
  return /https?:\/\/(spotify\.link|spoti\.fi)\/[A-Za-z0-9_-]+/i.test(input);
}

export function isYouTubeUrl(input: string): boolean {
  return /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s]*v=|shorts\/|embed\/)|youtu\.be\/)[A-Za-z0-9_-]+/i.test(
    input
  );
}

export function extractAppleMusicTrackId(input: string): string | null {
  const url = extractEmbeddedUrl(input);
  if (!url || !/music\.apple\.com\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    const paramI = parsed.searchParams.get('i');
    if (paramI && /^\d+$/.test(paramI)) return paramI;
    const songMatch = parsed.pathname.match(/\/(?:song|album)\/[^/]+\/(\d+)/i);
    if (songMatch) return songMatch[1];
  } catch {
    // Ignore malformed URL
  }
  return null;
}

export function isSoundCloudUrl(input: string): boolean {
  return /https?:\/\/(?:www\.|m\.|on\.)?soundcloud\.com\/[^\s]+/i.test(input);
}

export function isSpotifyUrl(input: string): boolean {
  return (
    !!extractSpotifyTrackId(input) ||
    isSpotifyShortLink(input) ||
    isYouTubeUrl(input) ||
    !!extractAppleMusicTrackId(input) ||
    isSoundCloudUrl(input) ||
    isDirectAudioUrl(input)
  );
}

export function normalizeSpotifyTrackUrl(input: string): string | null {
  const id = extractSpotifyTrackId(input);
  return id ? `https://open.spotify.com/track/${id}` : null;
}

/* ============================================================================
   Zero-CORS Universal Network Helpers (CapacitorHttp on iOS + fetch/JSONP Web)
   ============================================================================ */

async function fetchWithTimeout(url: string, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchJsonUniversal<T>(url: string, timeoutMs = 9000): Promise<T | null> {
  // On native iPhone (.IPA), CapacitorHttp uses native URLSession (ZERO CORS!)
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await CapacitorHttp.get({
        url,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      if (res.status >= 200 && res.status < 300) {
        if (typeof res.data === 'string') {
          return JSON.parse(res.data) as T;
        }
        return res.data as T;
      }
    } catch {
      // Fall through to standard fetch
    }
  }

  try {
    const res = await fetchWithTimeout(url, timeoutMs);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextNative(
  url: string,
  timeoutMs = 9000
): Promise<{ text: string; finalUrl: string } | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await CapacitorHttp.get({
      url,
      responseType: 'text',
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    if (res.status >= 200 && res.status < 400) {
      const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');
      return { text, finalUrl: res.url || url };
    }
  } catch {
    // Ignore
  }
  return null;
}

/**
 * Browser JSONP helper: bypasses CORS restrictions completely on Web/Safari/Chrome
 * for endpoints that support JSONP callbacks (iTunes Search/Lookup & Deezer Search).
 */
function fetchJsonp<T>(url: string, callbackParam = 'callback', timeoutMs = 8500): Promise<T | null> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const cbName = `__tdl_jp_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const win = window as unknown as Record<string, unknown>;
    let done = false;
    const script = document.createElement('script');

    const cleanup = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      try {
        delete win[cbName];
      } catch {
        win[cbName] = undefined;
      }
      script.remove();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);

    win[cbName] = (payload: T) => {
      cleanup();
      resolve(payload);
    };

    script.onerror = () => {
      cleanup();
      resolve(null);
    };

    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}${callbackParam}=${cbName}`;
    script.async = true;
    document.head.appendChild(script);
  });
}

function cleanVideoOrTrackTitle(raw: string): string {
  return raw
    .replace(/\[[^\]]*(official|mv|video|audio|lyrics?|hd|4k|visualizer|live)[^\]]*\]/gi, ' ')
    .replace(/\([^)]*(official|mv|video|audio|lyrics?|hd|4k|visualizer|prod\.?)[^)]*\)/gi, ' ')
    .replace(/\|.*$/g, ' ')
    .replace(/\s+[-–—]\s+(official|music video|mv|lyric video).*$/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanAuthorName(raw: string): string {
  return raw
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*Official$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
}

/* ============================================================================
   Provider Adapters: Spotify Embed, iTunes (fetch + JSONP), Deezer (JSONP + Native)
   ============================================================================ */

interface ItunesRawTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

interface DeezerRawTrack {
  id?: number;
  title?: string;
  title_short?: string;
  preview?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string; cover_big?: string };
}

async function queryItunes(searchTerm: string, country: string, limit: number): Promise<MusicSearchTrack[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&media=music&entity=song&country=${country}&limit=${limit}`;
  let data = await fetchJsonUniversal<{ results?: ItunesRawTrack[] }>(url);
  // Zero-CORS JSONP fallback if fetch was blocked by CORS/WAF in browser
  if (!data && !Capacitor.isNativePlatform()) {
    data = await fetchJsonp<{ results?: ItunesRawTrack[] }>(url, 'callback');
  }
  const rows = (data?.results ?? []).filter((r) => !!r.previewUrl && !!r.trackName);
  return rows.map((r, idx) => ({
    id: `itunes_${r.trackId ?? `${idx}_${Date.now()}`}`,
    title: r.trackName ?? searchTerm,
    artist: r.artistName ?? 'Unknown Artist',
    album: r.collectionName,
    artworkUrl: r.artworkUrl100?.replace('100x100bb', '300x300bb'),
    previewUrl: r.previewUrl!,
    spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(`${r.trackName ?? ''} ${r.artistName ?? ''}`.trim())}`,
    sourceLabel: 'Apple Music',
    durationHintSec: 30,
  }));
}

async function lookupItunesById(trackId: string): Promise<MusicSearchTrack[]> {
  const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(trackId)}&entity=song`;
  let data = await fetchJsonUniversal<{ results?: ItunesRawTrack[] }>(url);
  if (!data && !Capacitor.isNativePlatform()) {
    data = await fetchJsonp<{ results?: ItunesRawTrack[] }>(url, 'callback');
  }
  const rows = (data?.results ?? []).filter((r) => !!r.previewUrl && !!r.trackName);
  return rows.map((r, idx) => ({
    id: `itunes_${r.trackId ?? `${idx}_${Date.now()}`}`,
    title: r.trackName ?? 'Apple Music Track',
    artist: r.artistName ?? 'Unknown Artist',
    album: r.collectionName,
    artworkUrl: r.artworkUrl100?.replace('100x100bb', '300x300bb'),
    previewUrl: r.previewUrl!,
    sourceLabel: 'Apple Music',
    durationHintSec: 30,
  }));
}

async function queryDeezer(searchTerm: string, limit = 8): Promise<MusicSearchTrack[]> {
  const baseUrl = `https://api.deezer.com/search?q=${encodeURIComponent(searchTerm)}&limit=${limit}`;
  let data: { data?: DeezerRawTrack[] } | null = null;

  if (Capacitor.isNativePlatform()) {
    data = await fetchJsonUniversal<{ data?: DeezerRawTrack[] }>(baseUrl);
  } else {
    // Deezer API requires JSONP from browsers (no ACAO header on raw JSON endpoint)
    data = await fetchJsonp<{ data?: DeezerRawTrack[] }>(`${baseUrl}&output=jsonp`, 'callback');
  }

  const rows = (data?.data ?? []).filter((r) => !!r.preview && !!r.title);
  return rows.map((r, idx) => ({
    id: `deezer_${r.id ?? `${idx}_${Date.now()}`}`,
    title: r.title_short || r.title || searchTerm,
    artist: r.artist?.name ?? 'Unknown Artist',
    album: r.album?.title,
    artworkUrl: r.album?.cover_big || r.album?.cover_medium,
    previewUrl: r.preview!,
    spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(`${r.title_short || r.title || ''} ${r.artist?.name ?? ''}`.trim())}`,
    sourceLabel: 'Deezer',
    durationHintSec: 30,
  }));
}

/**
 * On Native iOS (.IPA), fetches Spotify's public embed page via CapacitorHttp (no CORS)
 * to extract the EXACT track title, artist(s), artwork, AND official p.scdn.co MP3 preview URL!
 */
async function resolveSpotifyEmbedNative(trackId: string): Promise<{
  title?: string;
  artist?: string;
  artworkUrl?: string;
  previewUrl?: string;
} | null> {
  const res = await fetchTextNative(`https://open.spotify.com/embed/track/${trackId}`);
  if (!res?.text) return null;
  try {
    const match = res.text.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!match) return null;
    const parsed = JSON.parse(match[1]) as {
      props?: {
        pageProps?: {
          state?: {
            data?: {
              entity?: {
                name?: string;
                title?: string;
                artists?: Array<{ name?: string }>;
                audioPreview?: { url?: string };
                visualIdentity?: { image?: Array<{ url?: string }> };
                coverArt?: { sources?: Array<{ url?: string }> };
              };
            };
          };
        };
      };
    };
    const ent = parsed?.props?.pageProps?.state?.data?.entity;
    if (!ent) return null;
    const title = ent.name || ent.title;
    const artist = (ent.artists ?? [])
      .map((a) => a.name)
      .filter(Boolean)
      .join(', ');
    const previewUrl = ent.audioPreview?.url;
    const artworkUrl =
      ent.visualIdentity?.image?.[0]?.url || ent.coverArt?.sources?.[0]?.url;
    return { title, artist, artworkUrl, previewUrl };
  } catch {
    return null;
  }
}

function dedupeTracks(tracks: MusicSearchTrack[]): MusicSearchTrack[] {
  const seen = new Set<string>();
  const out: MusicSearchTrack[] = [];
  for (const t of tracks) {
    const key = `${t.title.toLowerCase().replace(/[^a-z0-9\u00c0-\u1ef9]/g, '')}__${t.artist
      .toLowerCase()
      .replace(/[^a-z0-9\u00c0-\u1ef9]/g, '')}`;
    if (seen.has(key) && t.sourceLabel !== 'Spotify') continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/**
 * Resolves ANY pasted music URL (Spotify track/short link, YouTube/YT Music,
 * Apple Music, SoundCloud, or direct .mp3/.m4a URL) OR free-text song search
 * across multiple resilient zero-CORS providers (Spotify Embed + iTunes + Deezer).
 */
export async function searchSpotifyOrSong(query: string): Promise<SearchMusicResult> {
  const trimmed = query.trim();
  if (!trimmed) return { tracks: [] };

  const embeddedUrl = extractEmbeddedUrl(trimmed);

  // 1. Direct Audio URL (.mp3 / .m4a / .wav / CDN preview)
  if (isDirectAudioUrl(trimmed)) {
    const directUrl = embeddedUrl ?? trimmed;
    let fileTitle = 'Direct Audio URL';
    try {
      const pathPart = decodeURIComponent(new URL(directUrl).pathname.split('/').pop() || '');
      const stripped = pathPart.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (stripped) fileTitle = stripped;
    } catch {
      // Keep default label
    }
    const directTrack: MusicSearchTrack = {
      id: `direct_${Date.now()}`,
      title: fileTitle,
      artist: 'Link nhạc trực tiếp',
      previewUrl: directUrl,
      sourceLabel: 'Direct Audio',
      durationHintSec: 30,
    };
    return {
      tracks: [directTrack],
      resolvedSource: 'Direct Audio',
      spotifyResolvedTitle: fileTitle,
      directAudioTrack: directTrack,
    };
  }

  let searchTerm = trimmed;
  let fallbackSimpleTerm: string | null = null;
  let spotifyUrl: string | undefined;
  let resolvedThumb: string | undefined;
  let resolvedTitle: string | undefined;
  let resolvedSource: SearchMusicResult['resolvedSource'];
  let exactTracks: MusicSearchTrack[] = [];

  // 2. Spotify short link (https://spotify.link/... or https://spoti.fi/...)
  let spotifyTrackId = extractSpotifyTrackId(trimmed);
  if (!spotifyTrackId && isSpotifyShortLink(trimmed)) {
    const shortUrl = embeddedUrl ?? trimmed;
    resolvedSource = 'Spotify';
    if (Capacitor.isNativePlatform()) {
      const expanded = await fetchTextNative(shortUrl);
      if (expanded?.finalUrl) {
        spotifyTrackId = extractSpotifyTrackId(expanded.finalUrl);
      }
      if (!spotifyTrackId && expanded?.text) {
        spotifyTrackId = extractSpotifyTrackId(expanded.text);
      }
    } else {
      const oembed = await fetchJsonUniversal<{ title?: string; thumbnail_url?: string }>(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(shortUrl)}`
      );
      if (oembed?.title) {
        resolvedTitle = oembed.title;
        searchTerm = oembed.title;
        resolvedThumb = oembed.thumbnail_url;
      } else {
        return {
          tracks: [],
          resolvedSource: 'Spotify',
          diagnosticHint:
            'Link rút gọn spotify.link bị trình duyệt web chặn chuyển hướng. Hãy mở link đó để copy URL đầy đủ dạng open.spotify.com/track/... hoặc gõ thẳng tên bài hát!',
        };
      }
    }
  }

  // 3. Spotify Track URL / URI
  if (spotifyTrackId) {
    resolvedSource = 'Spotify';
    spotifyUrl = `https://open.spotify.com/track/${spotifyTrackId}`;

    // 3a. On Native iPhone (.IPA): extract exact title, artist AND official Spotify p.scdn.co preview!
    const nativeEmbed = await resolveSpotifyEmbedNative(spotifyTrackId);
    if (nativeEmbed?.title) {
      resolvedTitle = nativeEmbed.artist
        ? `${nativeEmbed.title} — ${nativeEmbed.artist}`
        : nativeEmbed.title;
      searchTerm = nativeEmbed.artist
        ? `${nativeEmbed.title} ${nativeEmbed.artist}`
        : nativeEmbed.title;
      fallbackSimpleTerm = nativeEmbed.title;
      resolvedThumb = nativeEmbed.artworkUrl;

      if (nativeEmbed.previewUrl) {
        exactTracks.push({
          id: `spotify_${spotifyTrackId}`,
          title: nativeEmbed.title,
          artist: nativeEmbed.artist || 'Spotify',
          artworkUrl: nativeEmbed.artworkUrl,
          previewUrl: nativeEmbed.previewUrl,
          spotifyUrl,
          sourceLabel: 'Spotify',
          durationHintSec: 30,
        });
      }
    }

    // 3b. Official Spotify public oEmbed API (ACAO: * — works everywhere on Web & iOS!)
    if (!resolvedTitle) {
      const oembed = await fetchJsonUniversal<{
        title?: string;
        thumbnail_url?: string;
      }>(`https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`);
      if (oembed?.title) {
        resolvedTitle = oembed.title;
        searchTerm = oembed.title;
        fallbackSimpleTerm = cleanVideoOrTrackTitle(oembed.title);
        resolvedThumb = oembed.thumbnail_url;
      }
    }
  }

  // 4. Apple Music URL -> direct exact lookup by track ID!
  const appleTrackId = !spotifyTrackId ? extractAppleMusicTrackId(trimmed) : null;
  if (appleTrackId) {
    resolvedSource = 'Apple Music';
    const looked = await lookupItunesById(appleTrackId);
    if (looked.length > 0) {
      exactTracks = looked;
      resolvedTitle = `${looked[0].title} — ${looked[0].artist}`;
      searchTerm = `${looked[0].title} ${looked[0].artist}`;
    }
  }

  // 5. YouTube / YouTube Music URL -> YouTube oEmbed + noembed fallback
  if (!spotifyTrackId && !appleTrackId && isYouTubeUrl(trimmed)) {
    const ytUrl = embeddedUrl ?? trimmed;
    resolvedSource = 'YouTube';
    let oembed = await fetchJsonUniversal<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(`https://www.youtube.com/oembed?url=${encodeURIComponent(ytUrl)}&format=json`);
    if (!oembed?.title) {
      oembed = await fetchJsonUniversal<{
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      }>(`https://noembed.com/embed?url=${encodeURIComponent(ytUrl)}`);
    }
    if (oembed?.title) {
      const cleanTitle = cleanVideoOrTrackTitle(oembed.title);
      const cleanAuthor = oembed.author_name ? cleanAuthorName(oembed.author_name) : '';
      resolvedTitle = cleanTitle || oembed.title;
      resolvedThumb = oembed.thumbnail_url;
      const alreadyHasArtist =
        cleanAuthor &&
        cleanTitle.toLowerCase().includes(cleanAuthor.toLowerCase().split(' ')[0]);
      searchTerm =
        cleanAuthor && !alreadyHasArtist ? `${cleanTitle} ${cleanAuthor}` : cleanTitle;
      fallbackSimpleTerm = cleanTitle.split(/\s+[-–—]\s+/)[0]?.trim() || cleanTitle;
    }
  }

  // 6. SoundCloud URL -> SoundCloud oEmbed (ACAO: *)
  if (!spotifyTrackId && !appleTrackId && !resolvedSource && isSoundCloudUrl(trimmed)) {
    const scUrl = embeddedUrl ?? trimmed;
    resolvedSource = 'SoundCloud';
    const oembed = await fetchJsonUniversal<{
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    }>(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(scUrl)}`);
    if (oembed?.title) {
      const cleanTitle = cleanVideoOrTrackTitle(oembed.title);
      resolvedTitle = cleanTitle || oembed.title;
      resolvedThumb = oembed.thumbnail_url;
      searchTerm = oembed.author_name
        ? `${cleanTitle} ${cleanAuthorName(oembed.author_name)}`
        : cleanTitle;
      fallbackSimpleTerm = cleanTitle;
    }
  }

  // 7. Unsupported raw URL pasted (e.g. TikTok, Facebook, ZingMP3, Spotify playlist/album)
  if (embeddedUrl && !resolvedTitle && exactTracks.length === 0) {
    if (/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|artist)\//i.test(embeddedUrl)) {
      return {
        tracks: [],
        diagnosticHint:
          'Bạn vừa dán link Playlist/Album Spotify — hãy chọn 1 bài hát cụ thể (link có chữ /track/) hoặc gõ thẳng tên bài hát nhé!',
      };
    }
    return {
      tracks: [],
      diagnosticHint:
        'Link này không phải link bài hát hỗ trợ (hỗ trợ: Spotify /track/, YouTube, Apple Music, SoundCloud, hoặc link file .mp3/.m4a). Bạn có thể gõ thẳng tên bài hát hoặc chọn file nhạc từ máy!',
    };
  }

  // 8. Multi-provider parallel resilient search: iTunes VN + iTunes US + Deezer (JSONP/Native)
  const runMultiSearch = async (term: string): Promise<MusicSearchTrack[]> => {
    const [vnSettled, deezerSettled] = await Promise.allSettled([
      queryItunes(term, 'VN', 6),
      queryDeezer(term, 6),
    ]);
    const merged: MusicSearchTrack[] = [];
    if (vnSettled.status === 'fulfilled') merged.push(...vnSettled.value);
    if (deezerSettled.status === 'fulfilled') merged.push(...deezerSettled.value);

    // If still sparse, also check iTunes US catalog
    if (merged.length < 3) {
      try {
        const usTracks = await queryItunes(term, 'US', 6);
        merged.push(...usTracks);
      } catch {
        // Ignore
      }
    }
    return merged;
  };

  let fetchedTracks = await runMultiSearch(searchTerm);

  // Automatic retry with simplified core title if full title had extra feat/remix text
  if (fetchedTracks.length === 0 && fallbackSimpleTerm && fallbackSimpleTerm !== searchTerm) {
    fetchedTracks = await runMultiSearch(fallbackSimpleTerm);
  }

  // Apply Spotify/YouTube resolved cover art & Spotify URL onto top match when helpful
  const enriched = fetchedTracks.map((item, idx) => ({
    ...item,
    artworkUrl: idx === 0 && resolvedThumb && !item.artworkUrl ? resolvedThumb : item.artworkUrl,
    spotifyUrl: spotifyUrl ?? item.spotifyUrl,
  }));

  const combined = dedupeTracks([...exactTracks, ...enriched]).slice(0, 10);

  return {
    tracks: combined,
    resolvedSource,
    spotifyResolvedTitle: resolvedTitle,
    spotifyUrl,
  };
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

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const clean = b64.includes(',') ? b64.split(',').pop()! : b64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function fetchAudioArrayBuffer(url: string): Promise<ArrayBuffer> {
  // 1. Standard fetch first (fast & works on all CORS-enabled preview CDNs)
  try {
    const res = await fetchWithTimeout(url, 15000);
    if (res.ok) {
      return await res.arrayBuffer();
    }
  } catch {
    // Fall through to native CapacitorHttp fallback if on iPhone
  }

  // 2. Native iOS CapacitorHttp fallback (bypasses WKWebView CORS for ANY audio URL!)
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      responseType: 'arraybuffer',
      connectTimeout: 15000,
      readTimeout: 20000,
    });
    if (res.status >= 200 && res.status < 300 && typeof res.data === 'string') {
      return base64ToArrayBuffer(res.data);
    }
  }

  throw new Error('Failed to download audio stream');
}

export async function decodeAudioFromUrl(url: string): Promise<DecodedTrackBuffer> {
  const arrBuf = await fetchAudioArrayBuffer(url);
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
