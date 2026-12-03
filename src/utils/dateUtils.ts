import type { Lang } from '../types';

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(key: string, delta: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function getDaysInMonth(year: number, monthIndex0: number): string[] {
  const count = new Date(year, monthIndex0 + 1, 0).getDate();
  const list: string[] = [];
  for (let day = 1; day <= count; day++) {
    list.push(
      `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    );
  }
  return list;
}

export function timeToMinutes(time: string): number {
  const m = time.match(/^(\d{1,2})[:h](\d{2})$/i);
  if (!m) return 0;
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return hh * 60 + mm;
}

export function normalizeTime(raw: string): string {
  const clean = raw.trim().replace(/h/i, ':');
  const m = clean.match(/^(\d{1,2}):(\d{1,2})$/);
  if (!m) return '09:00';
  const hh = String(Math.min(23, Math.max(0, Number(m[1])))).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, Number(m[2])))).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimeDisplay(time: string, lang: Lang): string {
  const norm = normalizeTime(time);
  if (lang === 'vi') {
    return norm.replace(':', 'h');
  }
  return norm;
}

export function getCurrentTimeMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function getPeriodKey(time: string): 'morning' | 'midday' | 'afternoon' | 'evening' | 'night' {
  const mins = timeToMinutes(time);
  if (mins >= 300 && mins < 660) return 'morning'; // 05:00 - 10:59
  if (mins >= 660 && mins < 810) return 'midday'; // 11:00 - 13:29
  if (mins >= 810 && mins < 1050) return 'afternoon'; // 13:30 - 17:29
  if (mins >= 1050 && mins < 1320) return 'evening'; // 17:30 - 21:59
  return 'night';
}

export function formatWeekdayShort(key: string, lang: Lang): string {
  const d = parseDateKey(key);
  if (lang === 'vi') {
    const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return map[d.getDay()];
  }
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatFullDate(key: string, lang: Lang): string {
  const d = parseDateKey(key);
  if (lang === 'vi') {
    const weekdays = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return `${weekdays[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
  }
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthShort(monthIndex0: number, lang: Lang): string {
  if (lang === 'vi') {
    return `Thg ${monthIndex0 + 1}`;
  }
  return new Date(2026, monthIndex0, 1).toLocaleDateString('en-US', { month: 'short' });
}

export function formatMonthLong(monthIndex0: number, lang: Lang): string {
  if (lang === 'vi') {
    return `Tháng ${monthIndex0 + 1}`;
  }
  return new Date(2026, monthIndex0, 1).toLocaleDateString('en-US', { month: 'long' });
}

export function formatDuration(mins: number, lang: Lang): string {
  if (mins < 60) return lang === 'vi' ? `${mins}p` : `${mins}m`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) return lang === 'vi' ? `${h}g` : `${h}h`;
  return lang === 'vi' ? `${h}g ${rem}p` : `${h}h ${rem}m`;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Plays a gentle dual-tone marimba chime via Web Audio API when Pomodoro completes.
 */
export function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880]; // D5 -> A5 pleasant fifth
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  } catch {
    // Ignore audio context blocks
  }
}
