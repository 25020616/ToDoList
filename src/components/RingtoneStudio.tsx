import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Disc3,
  ExternalLink,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { CustomRingtoneMeta, Lang, NotificationSettings } from '../types';
import {
  clearCustomRingtoneBlob,
  decodeAudioFromFile,
  decodeAudioFromUrl,
  encodeTrimmedClipToWav,
  formatSecToMmSs,
  installCustomSoundToIosLibrary,
  isSpotifyUrl,
  loadCustomRingtoneBlob,
  MAX_IOS_RINGTONE_SEC,
  parseMmSsToSec,
  saveCustomRingtoneBlob,
  searchSpotifyOrSong,
  type DecodedTrackBuffer,
  type MusicSearchTrack,
} from '../utils/ringtoneEngine';
import { hapticLight, hapticSelection, hapticSuccess } from '../utils/haptics';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';

interface RingtoneStudioProps {
  lang: Lang;
  settings: NotificationSettings;
  onApplyCustomRingtone: (meta: CustomRingtoneMeta) => void;
  onResetToBuiltin: () => void;
}

const QUICK_SUGGESTIONS = [
  'Lạc Trôi Sơn Tùng',
  'Die With A Smile',
  'Blinding Lights',
  'Chúng Ta Của Hiện Tại',
];

export const RingtoneStudio: React.FC<RingtoneStudioProps> = ({
  lang,
  settings,
  onApplyCustomRingtone,
  onResetToBuiltin,
}) => {
  const [sourceTab, setSourceTab] = useState<'spotify' | 'local'>('spotify');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [resolvedNote, setResolvedNote] = useState<{
    source: string;
    title: string;
  } | null>(null);
  const [results, setResults] = useState<MusicSearchTrack[]>([]);

  // Active track loaded into waveform trimmer
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [editorTrack, setEditorTrack] = useState<{
    title: string;
    artist: string;
    artworkUrl?: string;
    source: 'spotify' | 'local';
    spotifyUrl?: string;
    decoded: DecodedTrackBuffer;
  } | null>(null);

  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(18);
  const [startInput, setStartInput] = useState('00:00');
  const [endInput, setEndInput] = useState('00:18');
  const [fadeInOut, setFadeInOut] = useState(true);
  const [saving, setSaving] = useState(false);

  // Preview audio playback inside editor
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const playRafRef = useRef<number>(0);

  // Active saved ringtone quick audition
  const [playingSaved, setPlayingSaved] = useState(false);
  const savedAudioRef = useRef<HTMLAudioElement | null>(null);
  const savedUrlRef = useRef<string | null>(null);

  // Waveform dragging state
  const waveRef = useRef<HTMLDivElement>(null);
  const dragModeRef = useRef<'start' | 'end' | 'window' | null>(null);
  const dragOffsetRef = useRef(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopEditorPlayback = () => {
    if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
    playRafRef.current = 0;
    try {
      sourceNodeRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    sourceNodeRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setIsPreviewPlaying(false);
    setPlayheadSec(null);
  };

  const stopSavedAudition = () => {
    if (savedAudioRef.current) {
      savedAudioRef.current.pause();
      savedAudioRef.current = null;
    }
    if (savedUrlRef.current) {
      URL.revokeObjectURL(savedUrlRef.current);
      savedUrlRef.current = null;
    }
    setPlayingSaved(false);
  };

  useEffect(() => {
    return () => {
      stopEditorPlayback();
      stopSavedAudition();
    };
  }, []);

  const syncRange = (nextStart: number, nextEnd: number, maxDur: number) => {
    const s = Math.max(0, Math.min(maxDur - 1, nextStart));
    let e = Math.max(s + 1, Math.min(maxDur, nextEnd));
    if (e - s > MAX_IOS_RINGTONE_SEC) {
      e = Math.min(maxDur, s + MAX_IOS_RINGTONE_SEC);
    }
    setStartSec(s);
    setEndSec(e);
    setStartInput(formatSecToMmSs(s));
    setEndInput(formatSecToMmSs(e));
  };

  const handleSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (!q) return;
    if (overrideQuery) setQuery(overrideQuery);
    setSearching(true);
    setSearchError(null);
    setResolvedNote(null);
    try {
      const res = await searchSpotifyOrSong(q);
      setResults(res.tracks);
      if (res.spotifyResolvedTitle) {
        setResolvedNote({
          source: res.resolvedSource ?? 'Spotify',
          title: res.spotifyResolvedTitle,
        });
      }
      if (res.directAudioTrack) {
        setSearching(false);
        await loadTrackIntoTrimmer(res.directAudioTrack);
        return;
      }
      if (res.diagnosticHint) {
        setSearchError(res.diagnosticHint);
      } else if (res.tracks.length === 0) {
        setSearchError(
          lang === 'vi'
            ? 'Không tìm thấy bản nghe thử khớp bài này. Thử gõ tên bài + tên ca sĩ hoặc tải file .mp3/.m4a ở tab bên cạnh!'
            : 'No matching audio preview found. Try searching "song + artist" or upload a local .mp3/.m4a file!'
        );
      }
    } catch {
      setSearchError(
        lang === 'vi'
          ? 'Không thể kết nối tìm bài hát. Hãy kiểm tra kết nối mạng hoặc chọn tab "File nhạc full" để nạp file từ máy.'
          : 'Could not reach music search. Check your internet connection or pick a local audio file.'
      );
    } finally {
      setSearching(false);
    }
  };

  const loadTrackIntoTrimmer = async (track: MusicSearchTrack) => {
    stopEditorPlayback();
    stopSavedAudition();
    setLoadingAudio(true);
    setSearchError(null);
    try {
      const decoded = await decodeAudioFromUrl(track.previewUrl);
      setEditorTrack({
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        source: 'spotify',
        spotifyUrl: track.spotifyUrl,
        decoded,
      });
      const defaultEnd = Math.min(decoded.durationSec, 20);
      syncRange(0, defaultEnd, decoded.durationSec);
      hapticLight();
    } catch {
      setSearchError(
        lang === 'vi'
          ? 'Không giải mã được đoạn nhạc này. Hãy thử phiên bản khác hoặc chọn file nhạc từ máy.'
          : 'Unable to decode this preview track. Try another result or upload an audio file.'
      );
    } finally {
      setLoadingAudio(false);
    }
  };

  const handleLocalFile = async (file: File) => {
    stopEditorPlayback();
    stopSavedAudition();
    setLoadingAudio(true);
    setSearchError(null);
    try {
      const decoded = await decodeAudioFromFile(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      setEditorTrack({
        title: cleanName,
        artist: lang === 'vi' ? 'Nhạc từ thiết bị' : 'Local audio file',
        source: 'local',
        decoded,
      });
      // For full songs (>45s), default nicely near the chorus (~25% in) for 20s!
      const startGuess = decoded.durationSec > 50 ? Math.floor(decoded.durationSec * 0.25) : 0;
      const endGuess = Math.min(decoded.durationSec, startGuess + 20);
      syncRange(startGuess, endGuess, decoded.durationSec);
      hapticLight();
    } catch {
      setSearchError(
        lang === 'vi'
          ? 'Trình duyệt/iOS không đọc được định dạng file này. Khuyên dùng .MP3, .M4A hoặc .WAV.'
          : 'Unsupported audio file format. Please choose .MP3, .M4A, or .WAV.'
      );
    } finally {
      setLoadingAudio(false);
    }
  };

  const togglePreviewClip = () => {
    if (!editorTrack) return;
    if (isPreviewPlaying) {
      stopEditorPlayback();
      return;
    }

    stopSavedAudition();
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    const src = ctx.createBufferSource();
    src.buffer = editorTrack.decoded.audioBuffer;
    const gain = ctx.createGain();
    const clipLen = Math.max(0.5, endSec - startSec);

    if (fadeInOut) {
      const fadeIn = Math.min(0.35, clipLen * 0.2);
      const fadeOut = Math.min(0.6, clipLen * 0.25);
      gain.gain.setValueAtTime(0.01, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + fadeIn);
      gain.gain.setValueAtTime(1, ctx.currentTime + Math.max(fadeIn, clipLen - fadeOut));
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + clipLen);
    }

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0, startSec, clipLen);

    audioCtxRef.current = ctx;
    sourceNodeRef.current = src;
    setIsPreviewPlaying(true);

    const startedAt = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - startedAt) / 1000;
      if (elapsed >= clipLen) {
        stopEditorPlayback();
        return;
      }
      setPlayheadSec(startSec + elapsed);
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);
  };

  const toggleAuditionSaved = async () => {
    if (playingSaved) {
      stopSavedAudition();
      return;
    }
    stopEditorPlayback();

    let audioSrc = '/alarm_chime.wav';
    if (settings.ringtoneMode === 'custom') {
      const blob = await loadCustomRingtoneBlob();
      if (blob) {
        const url = URL.createObjectURL(blob);
        savedUrlRef.current = url;
        audioSrc = url;
      }
    }

    const audio = new Audio(audioSrc);
    savedAudioRef.current = audio;
    audio.onended = () => stopSavedAudition();
    audio.play().catch(() => stopSavedAudition());
    setPlayingSaved(true);
  };

  const handleSaveRingtone = async () => {
    if (!editorTrack) return;
    stopEditorPlayback();
    setSaving(true);
    try {
      const { wavBytes, blob, actualDurationSec } = encodeTrimmedClipToWav(
        editorTrack.decoded.audioBuffer,
        startSec,
        endSec,
        fadeInOut
      );
      await saveCustomRingtoneBlob(blob);
      const iosSoundFile = await installCustomSoundToIosLibrary(wavBytes);
      const meta: CustomRingtoneMeta = {
        id: `ring_${Date.now().toString(36)}`,
        name: editorTrack.title,
        artist: editorTrack.artist,
        artworkUrl: editorTrack.artworkUrl,
        source: editorTrack.source,
        spotifyUrl: editorTrack.spotifyUrl,
        startSec,
        endSec: startSec + actualDurationSec,
        totalDurationSec: editorTrack.decoded.durationSec,
        iosSoundFile,
      };
      onApplyCustomRingtone(meta);
      hapticSuccess();
      setEditorTrack(null);
    } finally {
      setSaving(false);
    }
  };

  // Pointer drag handling on the waveform timeline
  const posToSec = (clientX: number, dur: number): number => {
    const el = waveRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * dur;
  };

  const onWavePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: 'start' | 'end' | 'window'
  ) => {
    if (!editorTrack) return;
    e.stopPropagation();
    stopEditorPlayback();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragModeRef.current = mode;
    if (mode === 'window') {
      const sec = posToSec(e.clientX, editorTrack.decoded.durationSec);
      dragOffsetRef.current = sec - startSec;
    }
    hapticSelection();
  };

  const onWavePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editorTrack || !dragModeRef.current) return;
    const dur = editorTrack.decoded.durationSec;
    const sec = posToSec(e.clientX, dur);
    const clipLen = endSec - startSec;

    if (dragModeRef.current === 'start') {
      const clampedStart = Math.max(0, Math.min(endSec - 1.5, sec));
      const adjustedEnd =
        endSec - clampedStart > MAX_IOS_RINGTONE_SEC
          ? clampedStart + MAX_IOS_RINGTONE_SEC
          : endSec;
      syncRange(clampedStart, adjustedEnd, dur);
    } else if (dragModeRef.current === 'end') {
      const clampedEnd = Math.min(dur, Math.max(startSec + 1.5, sec));
      const adjustedStart =
        clampedEnd - startSec > MAX_IOS_RINGTONE_SEC
          ? clampedEnd - MAX_IOS_RINGTONE_SEC
          : startSec;
      syncRange(adjustedStart, clampedEnd, dur);
    } else if (dragModeRef.current === 'window') {
      const nextStart = Math.max(0, Math.min(dur - clipLen, sec - dragOffsetRef.current));
      syncRange(nextStart, nextStart + clipLen, dur);
    }
  };

  const onWavePointerUp = () => {
    dragModeRef.current = null;
  };

  const activeCustom = settings.ringtoneMode === 'custom' ? settings.customRingtone : undefined;

  return (
    <div className="space-y-4">
      {/* ===== 1. ACTIVE RINGTONE SUMMARY CARD ===== */}
      <div
        className="rounded-2xl p-3.5 border flex items-center justify-between gap-3"
        style={{
          background: activeCustom
            ? 'linear-gradient(135deg, rgba(29, 185, 84, 0.14), rgba(18, 26, 42, 0.65))'
            : 'var(--subtle)',
          borderColor: activeCustom ? 'rgba(29, 185, 84, 0.42)' : 'var(--line)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {activeCustom?.artworkUrl ? (
            <img
              src={activeCustom.artworkUrl}
              alt={activeCustom.name}
              className="w-11 h-11 rounded-xl object-cover shrink-0 border"
              style={{ borderColor: 'var(--line-strong)' }}
            />
          ) : (
            <span
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: activeCustom ? 'rgba(29,185,84,0.22)' : 'var(--accent-tint)',
                color: activeCustom ? '#4ade80' : 'var(--accent)',
              }}
            >
              <Disc3 className={`w-5 h-5 ${playingSaved ? 'animate-spin' : ''}`} />
            </span>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                style={{ color: activeCustom ? '#4ade80' : 'var(--accent)' }}
              >
                {activeCustom
                  ? activeCustom.source === 'spotify'
                    ? 'Spotify Ringtone'
                    : lang === 'vi'
                      ? 'Nhạc chuông tự cắt'
                      : 'Custom Ringtone'
                  : lang === 'vi'
                    ? 'Chuông mặc định'
                    : 'Default Chime'}
              </span>
              {activeCustom && (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-black/25 whitespace-nowrap shrink-0">
                  {formatSecToMmSs(activeCustom.startSec)}–{formatSecToMmSs(activeCustom.endSec)}
                </span>
              )}
            </div>
            <div className="text-xs font-extrabold truncate mt-0.5">
              {activeCustom
                ? activeCustom.name
                : lang === 'vi'
                  ? 'Crystal Chime (12 giây)'
                  : 'Crystal Chime (12s)'}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
              {activeCustom
                ? activeCustom.artist
                : lang === 'vi'
                  ? 'Âm báo hài hòa tích hợp sẵn'
                  : 'Built-in harmonic alarm tone'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleAuditionSaved}
            className="w-9 h-9 rounded-full flex items-center justify-center border transition-colors"
            style={{
              background: playingSaved ? 'var(--accent)' : 'var(--surface)',
              borderColor: playingSaved ? 'var(--accent)' : 'var(--line-strong)',
              color: playingSaved ? '#0b1730' : 'var(--ink)',
            }}
            title={lang === 'vi' ? 'Nghe thử chuông đang chọn' : 'Play active ringtone'}
          >
            {playingSaved ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          </button>

          {activeCustom && (
            <button
              type="button"
              onClick={async () => {
                stopSavedAudition();
                await clearCustomRingtoneBlob();
                onResetToBuiltin();
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center border hover:bg-[var(--subtle)]"
              style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
              title={lang === 'vi' ? 'Quay về chuông mặc định' : 'Reset to default chime'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ===== 2. WAVEFORM xx:xx - xx:xx TRIMMER (when a track is loaded) ===== */}
      <AnimatePresence mode="wait">
        {editorTrack ? (
          <motion.div
            key="trimmer-editor"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.26, ease: KURATO_EASE }}
            className="rounded-2xl p-4 border space-y-3.5"
            style={{
              background: 'var(--surface-raised)',
              borderColor: 'rgba(169, 200, 255, 0.36)',
            }}
          >
            {/* Loaded Track Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {editorTrack.artworkUrl ? (
                  <img
                    src={editorTrack.artworkUrl}
                    alt={editorTrack.title}
                    className="w-10 h-10 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                  >
                    <Music2 className="w-5 h-5" />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">{editorTrack.title}</div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                    {editorTrack.artist} · {formatSecToMmSs(editorTrack.decoded.durationSec)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopEditorPlayback();
                  setEditorTrack(null);
                }}
                className="text-[11px] font-bold px-2.5 py-1 rounded-full border hover:bg-[var(--subtle)] shrink-0"
                style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                {lang === 'vi' ? 'Đổi bài' : 'Change'}
              </button>
            </div>

            {/* Interactive 80-Bar Visual Waveform Trimmer */}
            {(() => {
              const dur = Math.max(1, editorTrack.decoded.durationSec);
              const leftPct = (startSec / dur) * 100;
              const rightPct = (endSec / dur) * 100;
              const widthPct = Math.max(2, rightPct - leftPct);
              const playPct =
                playheadSec !== null ? Math.min(100, Math.max(0, (playheadSec / dur) * 100)) : null;

              return (
                <div className="space-y-1.5">
                  <div
                    ref={waveRef}
                    onPointerMove={onWavePointerMove}
                    onPointerUp={onWavePointerUp}
                    onPointerCancel={onWavePointerUp}
                    className="relative h-20 rounded-xl px-1.5 py-2 select-none touch-none overflow-hidden border"
                    style={{ background: 'var(--canvas)', borderColor: 'var(--line)' }}
                  >
                    {/* Waveform Bars */}
                    <div className="w-full h-full flex items-center gap-[2px]">
                      {editorTrack.decoded.peaks.map((pk, idx) => {
                        const barPct = ((idx + 0.5) / editorTrack.decoded.peaks.length) * 100;
                        const inside = barPct >= leftPct && barPct <= rightPct;
                        return (
                          <div
                            key={idx}
                            className="flex-1 rounded-full transition-colors"
                            style={{
                              height: `${Math.max(14, Math.round(pk * 100))}%`,
                              background: inside
                                ? editorTrack.source === 'spotify'
                                  ? '#1DB954'
                                  : 'var(--accent)'
                                : 'var(--line-strong)',
                              opacity: inside ? 0.95 : 0.35,
                            }}
                          />
                        );
                      })}
                    </div>

                    {/* Draggable Selected Range Window */}
                    <div
                      onPointerDown={(e) => onWavePointerDown(e, 'window')}
                      className="absolute top-0 bottom-0 cursor-grab active:cursor-grabbing"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        background:
                          editorTrack.source === 'spotify'
                            ? 'rgba(29, 185, 84, 0.14)'
                            : 'rgba(169, 200, 255, 0.15)',
                        borderTop: `2px solid ${editorTrack.source === 'spotify' ? '#1DB954' : 'var(--accent)'}`,
                        borderBottom: `2px solid ${editorTrack.source === 'spotify' ? '#1DB954' : 'var(--accent)'}`,
                      }}
                    />

                    {/* Start Handle */}
                    <div
                      onPointerDown={(e) => onWavePointerDown(e, 'start')}
                      className="absolute top-0 bottom-0 w-4 -ml-2 cursor-ew-resize flex items-center justify-center z-20"
                      style={{ left: `${leftPct}%` }}
                      title={lang === 'vi' ? 'Kéo điểm bắt đầu' : 'Drag start handle'}
                    >
                      <span
                        className="w-2.5 h-11 rounded-full shadow-md"
                        style={{
                          background: editorTrack.source === 'spotify' ? '#4ade80' : '#b8d3ff',
                          border: '1.5px solid #0a0e18',
                        }}
                      />
                    </div>

                    {/* End Handle */}
                    <div
                      onPointerDown={(e) => onWavePointerDown(e, 'end')}
                      className="absolute top-0 bottom-0 w-4 -ml-2 cursor-ew-resize flex items-center justify-center z-20"
                      style={{ left: `${rightPct}%` }}
                      title={lang === 'vi' ? 'Kéo điểm kết thúc' : 'Drag end handle'}
                    >
                      <span
                        className="w-2.5 h-11 rounded-full shadow-md"
                        style={{
                          background: editorTrack.source === 'spotify' ? '#4ade80' : '#b8d3ff',
                          border: '1.5px solid #0a0e18',
                        }}
                      />
                    </div>

                    {/* Animated Playhead */}
                    {playPct !== null && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-[2px] z-30"
                        style={{
                          left: `${playPct}%`,
                          background: '#ffffff',
                          boxShadow: '0 0 8px #ffffff',
                        }}
                      />
                    )}
                  </div>

                  {/* Exact xx:xx - xx:xx Inputs & Clip Length Counter */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div
                      className="rounded-xl p-2 border flex items-center justify-between gap-1.5"
                      style={{ background: 'var(--subtle)', borderColor: 'var(--line)' }}
                    >
                      <span className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--muted)' }}>
                        {lang === 'vi' ? 'Từ' : 'Start'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => syncRange(startSec - 1, endSec, dur)}
                          className="w-6 h-6 rounded-lg text-xs font-bold hover:bg-[var(--surface)]"
                        >
                          -
                        </button>
                        <input
                          type="text"
                          value={startInput}
                          onChange={(e) => setStartInput(e.target.value)}
                          onBlur={() => {
                            const parsed = parseMmSsToSec(startInput);
                            if (parsed !== null) syncRange(parsed, endSec, dur);
                            else setStartInput(formatSecToMmSs(startSec));
                          }}
                          className="w-12 text-center font-mono text-xs font-extrabold bg-transparent outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => syncRange(startSec + 1, endSec, dur)}
                          className="w-6 h-6 rounded-lg text-xs font-bold hover:bg-[var(--surface)]"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div
                      className="rounded-xl p-2 border flex items-center justify-between gap-1.5"
                      style={{ background: 'var(--subtle)', borderColor: 'var(--line)' }}
                    >
                      <span className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--muted)' }}>
                        {lang === 'vi' ? 'Đến' : 'End'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => syncRange(startSec, endSec - 1, dur)}
                          className="w-6 h-6 rounded-lg text-xs font-bold hover:bg-[var(--surface)]"
                        >
                          -
                        </button>
                        <input
                          type="text"
                          value={endInput}
                          onChange={(e) => setEndInput(e.target.value)}
                          onBlur={() => {
                            const parsed = parseMmSsToSec(endInput);
                            if (parsed !== null) syncRange(startSec, parsed, dur);
                            else setEndInput(formatSecToMmSs(endSec));
                          }}
                          className="w-12 text-center font-mono text-xs font-extrabold bg-transparent outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => syncRange(startSec, endSec + 1, dur)}
                          className="w-6 h-6 rounded-lg text-xs font-bold hover:bg-[var(--surface)]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Quick Clip Duration Presets + Fade Toggle */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1 text-[11px]">
                    <div className="flex items-center gap-1">
                      <span className="font-bold mr-1" style={{ color: 'var(--muted)' }}>
                        {(endSec - startSec).toFixed(1)}s / {MAX_IOS_RINGTONE_SEC}s
                      </span>
                      {[10, 15, 20, 29].map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => syncRange(startSec, Math.min(dur, startSec + len), dur)}
                          className="px-2 py-0.5 rounded-full font-mono font-bold border hover:border-[var(--accent)]"
                          style={{
                            borderColor:
                              Math.abs(endSec - startSec - len) < 0.8
                                ? 'var(--accent)'
                                : 'var(--line)',
                            color:
                              Math.abs(endSec - startSec - len) < 0.8
                                ? 'var(--accent)'
                                : 'var(--muted)',
                          }}
                        >
                          {len}s
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fadeInOut}
                        onChange={(e) => setFadeInOut(e.target.checked)}
                        className="accent-[#7498f4]"
                      />
                      <span style={{ color: 'var(--muted)' }}>Fade mượt</span>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* Preview & Save Buttons */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={togglePreviewClip}
                className="btn btn-secondary !text-xs !rounded-xl shrink-0"
              >
                {isPreviewPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    {lang === 'vi' ? 'Dừng nghe' : 'Stop'}
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {lang === 'vi' ? 'Nghe đoạn cắt' : 'Preview clip'}
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveRingtone}
                className="btn btn-primary flex-1 !text-xs !rounded-xl"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" strokeWidth={2.8} />
                )}
                {saving
                  ? lang === 'vi'
                    ? 'Đang đóng gói .WAV...'
                    : 'Encoding .WAV...'
                  : lang === 'vi'
                    ? 'Đặt làm chuông báo thức'
                    : 'Set as alarm ringtone'}
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="picker-stage"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-3"
          >
            {/* Source Tabs: Spotify Link/Search vs Local Full Song */}
            <div
              className="grid grid-cols-2 p-1 rounded-full border"
              style={{ background: 'var(--subtle)', borderColor: 'var(--line)' }}
            >
              {(
                [
                  {
                    id: 'spotify',
                    label: lang === 'vi' ? 'Spotify / Tìm bài hát' : 'Spotify / Search track',
                  },
                  {
                    id: 'local',
                    label: lang === 'vi' ? 'File nhạc full (iPhone/PC)' : 'Full local audio file',
                  },
                ] as const
              ).map((tab) => {
                const active = sourceTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSourceTab(tab.id);
                      setSearchError(null);
                    }}
                    className="relative isolate py-1.5 px-3 rounded-full text-xs font-bold transition-colors"
                    style={{ color: active ? 'var(--pill-active-ink)' : 'var(--muted)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="ringtone-source-pill"
                        transition={KURATO_SPRING}
                        className="absolute inset-0 -z-10 rounded-full"
                        style={{ background: 'var(--pill-active-bg)' }}
                      />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {sourceTab === 'spotify' ? (
              <div className="space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSearch();
                  }}
                  className="flex gap-2"
                >
                  <div
                    className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border"
                    style={{ background: 'var(--subtle)', borderColor: 'var(--line-strong)' }}
                  >
                    <Search className="w-4 h-4 shrink-0" style={{ color: '#1DB954' }} />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        lang === 'vi'
                          ? 'Dán link Spotify, YouTube, Apple Music, .mp3 hoặc gõ tên bài...'
                          : 'Paste Spotify, YouTube, Apple Music, .mp3 URL or search song...'
                      }
                      className="flex-1 min-w-0 bg-transparent text-xs font-semibold outline-none"
                      style={{ color: 'var(--ink)' }}
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setSearchError(null);
                          setResolvedNote(null);
                        }}
                        className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-[var(--surface)] shrink-0"
                        style={{ color: 'var(--muted)' }}
                        aria-label={lang === 'vi' ? 'Xóa link' : 'Clear'}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={searching}
                    className="btn btn-primary !text-xs !px-3.5 !rounded-xl shrink-0"
                  >
                    {searching ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isSpotifyUrl(query) ? (
                      lang === 'vi' ? 'Lấy bài' : 'Load'
                    ) : lang === 'vi' ? (
                      'Tìm'
                    ) : (
                      'Search'
                    )}
                  </button>
                </form>

                {/* Quick 1-Tap Search Chips */}
                {results.length === 0 && !searching && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {lang === 'vi' ? 'Thử nhanh:' : 'Try:'}
                    </span>
                    {QUICK_SUGGESTIONS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => handleSearch(term)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold border hover:border-[var(--accent)] transition-colors"
                        style={{
                          background: 'var(--surface-raised)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                )}

                {resolvedNote && (
                  <div
                    className="text-[11px] font-bold px-3 py-1.5 rounded-xl flex items-center gap-2"
                    style={{ background: 'rgba(29,185,84,0.14)', color: '#4ade80' }}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'vi'
                        ? `Đã nhận diện từ ${resolvedNote.source}: "${resolvedNote.title}" — bấm "Cắt đoạn" bên dưới để chọn mốc xx:xx - xx:xx!`
                        : `Resolved from ${resolvedNote.source}: "${resolvedNote.title}" — tap Trim below to slice xx:xx - xx:xx!`}
                    </span>
                  </div>
                )}

                {loadingAudio && (
                  <div className="py-5 text-center text-xs font-bold flex items-center justify-center gap-2" style={{ color: 'var(--accent)' }}>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {lang === 'vi' ? 'Đang tải sóng âm để cắt đoạn...' : 'Loading waveform for trimming...'}
                  </div>
                )}

                {/* Search Results List */}
                {results.length > 0 && !loadingAudio && (
                  <div className="space-y-1.5 max-h-[210px] overflow-y-auto thin-scroll pr-0.5">
                    {results.map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center justify-between gap-2.5 p-2 rounded-xl border hover:border-[var(--line-strong)] transition-colors"
                        style={{
                          background: 'var(--surface-raised)',
                          borderColor: 'var(--line)',
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {track.artworkUrl ? (
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              className="w-9 h-9 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <span
                              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                              style={{ background: 'var(--subtle)' }}
                            >
                              <Music2 className="w-4 h-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-extrabold truncate">{track.title}</span>
                              {track.sourceLabel && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0"
                                  style={{
                                    background:
                                      track.sourceLabel === 'Spotify'
                                        ? 'rgba(29,185,84,0.2)'
                                        : 'var(--subtle)',
                                    color:
                                      track.sourceLabel === 'Spotify' ? '#4ade80' : 'var(--muted)',
                                  }}
                                >
                                  {track.sourceLabel}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                              {track.artist}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {track.spotifyUrl && (
                            <a
                              href={track.spotifyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--subtle)]"
                              style={{ color: '#1DB954' }}
                              title="Spotify"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => loadTrackIntoTrimmer(track)}
                            className="btn btn-subtle !min-h-[30px] !px-2.5 !text-[11px] !rounded-lg"
                          >
                            <Scissors className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                            {lang === 'vi' ? 'Cắt đoạn' : 'Trim'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--quiet)' }}>
                  {lang === 'vi'
                    ? 'Hỗ trợ dán link Spotify (/track/, spotify.link trên iPhone), YouTube / YT Music, Apple Music, SoundCloud, link file .mp3/.m4a trực tiếp hoặc gõ tên bài hát. Muốn cắt bất kỳ mốc xx:xx nào trong cả bài full (VD 01:25 - 01:50), chọn tab "File nhạc full".'
                    : 'Supports Spotify (/track/, spotify.link on iPhone), YouTube / YT Music, Apple Music, SoundCloud, direct .mp3/.m4a URLs, or song search. To trim any arbitrary timestamp from a full song, use "Full local audio file".'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.aac,.flac,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLocalFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-7 px-4 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-2 text-center hover:border-[var(--accent)] transition-colors"
                  style={{
                    background: 'var(--surface-raised)',
                    borderColor: 'var(--line-strong)',
                  }}
                >
                  {loadingAudio ? (
                    <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--accent)' }} />
                  ) : (
                    <Upload className="w-7 h-7" style={{ color: 'var(--accent)' }} />
                  )}
                  <div className="text-xs font-extrabold">
                    {lang === 'vi'
                      ? 'Chọn file nhạc full (.MP3, .M4A, .WAV) từ Tệp trên iPhone / Máy'
                      : 'Choose full audio file (.MP3, .M4A, .WAV) from iPhone Files / Device'}
                  </div>
                  <p className="text-[11px] max-w-xs" style={{ color: 'var(--muted)' }}>
                    {lang === 'vi'
                      ? 'Cắt tự do mọi mốc xx:xx - xx:xx trong cả bài (tối đa 29s chuẩn thông báo iOS) và tự lưu vào iPhone Library/Sounds.'
                      : 'Freely slice any xx:xx - xx:xx across the entire track (up to 29s iOS lock-screen limit).'}
                  </p>
                </button>
              </div>
            )}

            {searchError && (
              <p className="text-xs font-semibold" style={{ color: 'var(--amber)' }}>
                {searchError}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
