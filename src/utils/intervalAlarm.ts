import type { IntervalAlarmConfig } from '../types';

export const INTERVAL_ALARM_KEY = 'giahuy_todolist_interval_alarm_v1';

export const DEFAULT_INTERVAL_ALARM: IntervalAlarmConfig = {
  enabled: false,
  workMinutes: 45,
  breakMinutes: 5,
  autoLoop: true,
  label: 'Đứng dậy đi lại, giãn cơ & uống nước',
  activeHoursOnly: true,
  activeStartHour: 7,
  activeEndHour: 23,
  phase: 'idle',
  cyclesCompleted: 0,
};

export function loadIntervalAlarm(): IntervalAlarmConfig {
  try {
    const raw = localStorage.getItem(INTERVAL_ALARM_KEY);
    if (!raw) return DEFAULT_INTERVAL_ALARM;
    const parsed = JSON.parse(raw) as Partial<IntervalAlarmConfig>;
    return {
      enabled: !!parsed.enabled,
      workMinutes:
        typeof parsed.workMinutes === 'number' && parsed.workMinutes >= 1
          ? Math.min(240, Math.round(parsed.workMinutes))
          : 45,
      breakMinutes:
        typeof parsed.breakMinutes === 'number' && parsed.breakMinutes >= 1
          ? Math.min(60, Math.round(parsed.breakMinutes))
          : 5,
      autoLoop: parsed.autoLoop !== false,
      label:
        typeof parsed.label === 'string' && parsed.label.trim()
          ? parsed.label
          : DEFAULT_INTERVAL_ALARM.label,
      activeHoursOnly: parsed.activeHoursOnly !== false,
      activeStartHour:
        typeof parsed.activeStartHour === 'number'
          ? Math.max(0, Math.min(23, parsed.activeStartHour))
          : 7,
      activeEndHour:
        typeof parsed.activeEndHour === 'number'
          ? Math.max(1, Math.min(24, parsed.activeEndHour))
          : 23,
      phase:
        parsed.phase === 'work' || parsed.phase === 'break' ? parsed.phase : 'idle',
      phaseStartedAt:
        typeof parsed.phaseStartedAt === 'number' ? parsed.phaseStartedAt : undefined,
      phaseEndsAt:
        typeof parsed.phaseEndsAt === 'number' ? parsed.phaseEndsAt : undefined,
      cyclesCompleted:
        typeof parsed.cyclesCompleted === 'number' ? Math.max(0, parsed.cyclesCompleted) : 0,
    };
  } catch {
    return DEFAULT_INTERVAL_ALARM;
  }
}

export function saveIntervalAlarm(cfg: IntervalAlarmConfig) {
  try {
    localStorage.setItem(INTERVAL_ALARM_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors
  }
}

export function isWithinActiveHours(
  date: Date,
  activeHoursOnly: boolean,
  startHour: number,
  endHour: number
): boolean {
  if (!activeHoursOnly) return true;
  const h = date.getHours();
  if (startHour <= endHour) {
    return h >= startHour && h < endHour;
  }
  return h >= startHour || h < endHour;
}

export function formatCountdownMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
