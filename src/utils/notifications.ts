import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import type { Lang, NotificationSettings, TaskItem } from '../types';
import { formatDuration, formatTimeDisplay, parseDateKey, timeToMinutes } from './dateUtils';
import { loadCustomRingtoneBlob } from './ringtoneEngine';

export const NOTIF_SETTINGS_KEY = 'giahuy_todolist_notif_settings_v1';
export const ALARM_ACTION_TYPE_ID = 'TASK_ALARM';
const MAX_IOS_PENDING = 58; // iOS caps local notifications at 64; keep safety margin

export const DEFAULT_NOTIF_SETTINGS: NotificationSettings = {
  enabled: false,
  alarmMode: 'burst',
  leadMinutes: 5,
  soundEnabled: true,
  ringtoneMode: 'builtin',
};

export function loadNotifSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(NOTIF_SETTINGS_KEY);
    if (!raw) return DEFAULT_NOTIF_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    return {
      enabled: !!parsed.enabled,
      alarmMode: parsed.alarmMode === 'chime' ? 'chime' : 'burst',
      leadMinutes:
        parsed.leadMinutes === 0 ||
        parsed.leadMinutes === 5 ||
        parsed.leadMinutes === 10 ||
        parsed.leadMinutes === 15
          ? parsed.leadMinutes
          : 5,
      soundEnabled: parsed.soundEnabled !== false,
      ringtoneMode: parsed.ringtoneMode === 'custom' && parsed.customRingtone ? 'custom' : 'builtin',
      customRingtone: parsed.customRingtone,
    };
  } catch {
    return DEFAULT_NOTIF_SETTINGS;
  }
}

export function getActiveIosSoundName(settings: NotificationSettings): string | undefined {
  if (!settings.soundEnabled) return undefined;
  if (settings.ringtoneMode === 'custom' && settings.customRingtone?.iosSoundFile) {
    return settings.customRingtone.iosSoundFile;
  }
  return 'alarm_chime.wav';
}

export function saveNotifSettings(settings: NotificationSettings) {
  try {
    localStorage.setItem(NOTIF_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function isNativeIos(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export async function checkNotificationPermission(): Promise<PermissionState> {
  if (isNativeApp()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  if (isNativeApp()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    return res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function registerNotificationActionTypes(lang: Lang) {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: ALARM_ACTION_TYPE_ID,
          actions: [
            {
              id: 'complete',
              title: lang === 'vi' ? '✓ Hoàn thành' : '✓ Complete',
            },
            {
              id: 'snooze',
              title: lang === 'vi' ? '⏰ Báo lại +5 phút' : '⏰ Snooze +5m',
            },
          ],
        },
      ],
    });
  } catch {
    // Ignore registration errors
  }
}

function stableId(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % 2000000000) + 1000;
}

export function getTaskTriggerDate(task: TaskItem): Date {
  const d = parseDateKey(task.date);
  const mins = timeToMinutes(task.time);
  d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return d;
}

/**
 * Syncs all upcoming incomplete tasks into native iOS UNUserNotificationCenter.
 * Respects iOS's 64-notification ceiling while supporting pre-reminders and
 * alarm-style repeat bursts (T, T+1m, T+2m) with bundled 12s alarm_chime.wav.
 */
export async function syncTaskNotifications(
  tasks: TaskItem[],
  settings: NotificationSettings,
  lang: Lang
): Promise<number> {
  if (!isNativeApp()) return 0;

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    if (!settings.enabled) return 0;
    const perm = await checkNotificationPermission();
    if (perm !== 'granted') return 0;

    const nowMs = Date.now();
    const upcoming = tasks
      .filter((t) => !t.done && t.alarmEnabled !== false)
      .map((t) => ({ task: t, at: getTaskTriggerDate(t) }))
      .filter((x) => x.at.getTime() > nowMs + 4000)
      .sort((a, b) => a.at.getTime() - b.at.getTime());

    const queue: LocalNotificationSchema[] = [];
    const soundFile = getActiveIosSoundName(settings);

    for (const { task, at } of upcoming) {
      if (queue.length >= MAX_IOS_PENDING) break;

      const timeLabel = formatTimeDisplay(task.time, lang);
      const durLabel = formatDuration(task.durationMin, lang);

      // 1. Optional pre-reminder lead notification
      if (settings.leadMinutes > 0 && queue.length < MAX_IOS_PENDING) {
        const preAt = new Date(at.getTime() - settings.leadMinutes * 60 * 1000);
        if (preAt.getTime() > nowMs + 4000) {
          queue.push({
            id: stableId(`${task.id}_pre_${settings.leadMinutes}`),
            title:
              lang === 'vi'
                ? `Sắp tới sau ${settings.leadMinutes} phút · ${timeLabel}`
                : `In ${settings.leadMinutes} min · ${timeLabel}`,
            body: `${task.title}${task.notes ? ` — ${task.notes}` : ''}`,
            schedule: { at: preAt, allowWhileIdle: true },
            sound: settings.soundEnabled ? 'default' : undefined,
            interruptionLevel: 'active',
            extra: { taskId: task.id, kind: 'lead' },
          });
        }
      }

      // 2. Main Alarm Notification at exact scheduled time (12s bundled alarm chime)
      if (queue.length < MAX_IOS_PENDING) {
        queue.push({
          id: stableId(`${task.id}_main`),
          title: `⏰ ${timeLabel} · ${task.title}`,
          body:
            task.notes ||
            (lang === 'vi'
              ? `Đến giờ thực hiện lịch trình (${durLabel}). Nhấn giữ để Hoàn thành hoặc Báo lại +5p.`
              : `Time to start (${durLabel}). Press & hold to Complete or Snooze +5m.`),
          schedule: { at, allowWhileIdle: true },
          sound: soundFile,
          interruptionLevel: 'active',
          actionTypeId: ALARM_ACTION_TYPE_ID,
          extra: { taskId: task.id, kind: 'alarm' },
        });
      }

      // 3. Alarm Repeat Burst (T+1m & T+2m) for persistent alarm-clock reliability on iOS lockscreen
      if (settings.alarmMode === 'burst') {
        for (const offsetMin of [1, 2]) {
          if (queue.length >= MAX_IOS_PENDING) break;
          const burstAt = new Date(at.getTime() + offsetMin * 60 * 1000);
          queue.push({
            id: stableId(`${task.id}_burst_${offsetMin}`),
            title:
              lang === 'vi'
                ? `🔔 Nhắc báo thức (${timeLabel}): ${task.title}`
                : `🔔 Alarm reminder (${timeLabel}): ${task.title}`,
            body:
              lang === 'vi'
                ? 'Chạm để mở lịch trình hoặc nhấn giữ để đánh dấu Hoàn thành.'
                : 'Tap to open schedule or press & hold to mark Complete.',
            schedule: { at: burstAt, allowWhileIdle: true },
            sound: soundFile,
            interruptionLevel: 'active',
            actionTypeId: ALARM_ACTION_TYPE_ID,
            extra: { taskId: task.id, kind: 'burst' },
          });
        }
      }
    }

    if (queue.length > 0) {
      await LocalNotifications.schedule({ notifications: queue });
    }
    return queue.length;
  } catch {
    return 0;
  }
}

export async function scheduleSnoozeAlarm(
  task: TaskItem,
  minutes: number,
  settings: NotificationSettings,
  lang: Lang
) {
  const snoozeAt = new Date(Date.now() + minutes * 60 * 1000);
  if (isNativeApp()) {
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: stableId(`${task.id}_snooze_${Date.now()}`),
            title: `⏰ ${lang === 'vi' ? 'Báo lại' : 'Snoozed'}: ${task.title}`,
            body:
              lang === 'vi'
                ? `Đã hết ${minutes} phút báo lại — đến lúc bắt đầu rồi!`
                : `${minutes}-minute snooze finished — time to dive in!`,
            schedule: { at: snoozeAt, allowWhileIdle: true },
            sound: getActiveIosSoundName(settings),
            interruptionLevel: 'active',
            actionTypeId: ALARM_ACTION_TYPE_ID,
            extra: { taskId: task.id, kind: 'snooze' },
          },
        ],
      });
    } catch {
      // Ignore
    }
    return;
  }

  // Web fallback timer for snooze
  window.setTimeout(() => {
    fireWebNotification(
      `⏰ ${lang === 'vi' ? 'Báo lại' : 'Snoozed'}: ${task.title}`,
      lang === 'vi' ? `Đã hết ${minutes} phút báo lại!` : `Snooze finished!`
    );
  }, minutes * 60 * 1000);
}

export async function sendTestAlarmNotification(settings: NotificationSettings, lang: Lang) {
  if (isNativeApp()) {
    const at = new Date(Date.now() + 3500);
    const ringLabel =
      settings.ringtoneMode === 'custom' && settings.customRingtone
        ? ` (${settings.customRingtone.name})`
        : '';
    await LocalNotifications.schedule({
      notifications: [
        {
          id: stableId(`test_alarm_${Date.now()}`),
          title:
            lang === 'vi'
              ? `⏰ Thử báo thức ToDoList${ringLabel}`
              : `⏰ ToDoList Alarm Test${ringLabel}`,
          body:
            lang === 'vi'
              ? 'Thông báo & nhạc chuông trên iPhone đã hoạt động. Nhấn giữ để thử nút Hoàn thành / Báo lại.'
              : 'iPhone notifications & custom alarm ringtone are active. Press & hold for Quick Actions.',
          schedule: { at, allowWhileIdle: true },
          sound: getActiveIosSoundName(settings),
          interruptionLevel: 'active',
          actionTypeId: ALARM_ACTION_TYPE_ID,
          extra: { kind: 'test' },
        },
      ],
    });
    return;
  }

  // Web preview test notification
  fireWebNotification(
    lang === 'vi' ? '⏰ Thử báo thức ToDoList thành công!' : '⏰ ToDoList Alarm Test Ready!',
    lang === 'vi'
      ? 'Thông báo trình duyệt đang hoạt động. Khi cài file .IPA trên iPhone sẽ reo đúng đoạn nhạc chuông bạn đã cắt cả khi khóa màn hình!'
      : 'Browser alerts active. Install the iPhone .IPA for lock-screen native custom ringtones!'
  );
}

export function fireWebNotification(title: string, body: string) {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: '/apple-touch-icon.png',
      });
    }
  } catch {
    // Ignore
  }
}

/**
 * Plays either the user's trimmed Spotify/local custom WAV clip (from IndexedDB)
 * or the bundled 12-second harmonic alarm_chime.wav in-app (returns stop handle).
 */
export function startInAppAlarmSound(settings?: NotificationSettings): () => void {
  let stopped = false;
  let audioEl: HTMLAudioElement | null = null;
  let objectUrl: string | null = null;

  const launch = async () => {
    let src = '/alarm_chime.wav';
    if (settings?.ringtoneMode === 'custom') {
      const blob = await loadCustomRingtoneBlob();
      if (stopped) return;
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        src = objectUrl;
      }
    }
    if (stopped) return;
    try {
      audioEl = new Audio(src);
      audioEl.loop = true;
      audioEl.volume = 0.92;
      audioEl.play().catch(() => {
        // Autoplay blocked before user gesture; ignore gracefully
      });
    } catch {
      // Ignore
    }
  };

  launch();

  return () => {
    if (stopped) return;
    stopped = true;
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
      audioEl = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  };
}
