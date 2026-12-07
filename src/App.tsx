import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  CopyPlus,
  ExternalLink,
  Flame,
  GitBranch,
  Keyboard,
  LayoutList,
  Moon,
  Music2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  CategoryId,
  FocusSession,
  HabitItem,
  IntervalAlarmConfig,
  Lang,
  NotificationSettings,
  RingingAlarm,
  RingingIntervalAlarm,
  ScheduleSnapshot,
  TabId,
  TaskItem,
  ThemeMode,
  TimelineViewMode,
  ToastAction,
} from './types';
import { CATEGORY_META, getStrings } from './i18n';
import { DAY_TEMPLATES } from './data/seedData';
import { useScheduleStore } from './hooks/useScheduleStore';
import {
  addDays,
  formatFullDate,
  formatMonthShort,
  formatTimeDisplay,
  getTodayKey,
  parseDateKey,
  playGentleChime,
  uid,
} from './utils/dateUtils';
import { parseQuickTaskInput } from './utils/quickParser';
import {
  downloadIcsForDate,
  downloadJsonBackup,
  formatDayMarkdown,
} from './utils/exportUtils';
import {
  checkNotificationPermission,
  fireWebNotification,
  isNativeApp,
  loadNotifSettings,
  registerNotificationActionTypes,
  requestNotificationPermission,
  saveNotifSettings,
  scheduleBackgroundBreakTest,
  scheduleSnoozeAlarm,
  sendTestAlarmNotification,
  startInAppAlarmSound,
  syncTaskNotifications,
  type PermissionState,
} from './utils/notifications';
import {
  registerNotificationServiceWorker,
  setBackgroundKeepAlive,
  startBackgroundWorkerTicker,
  unlockAlarmAudio,
} from './utils/backgroundTimer';
import { hapticLight, hapticSuccess } from './utils/haptics';
import {
  formatCountdownMmSs,
  isWithinActiveHours,
  loadIntervalAlarm,
  saveIntervalAlarm,
} from './utils/intervalAlarm';
import {
  checkForOtaUpdate,
  downloadAndApplyOtaUpdate,
  type OtaManifest,
} from './utils/otaUpdater';
import { AnimatedNumber, KURATO_EASE, KURATO_SPRING } from './components/MotionPrimitives';
import { BranchedTimeline } from './components/BranchedTimeline';
import { DateScrubberBar } from './components/DateScrubberBar';
import { UpNextView } from './components/UpNextView';
import { PrioritiesHabitsView } from './components/PrioritiesHabitsView';
import { InsightsView } from './components/InsightsView';
import {
  CommandPalette,
  FocusDock,
  TaskModal,
  UndoToast,
} from './components/Overlays';
import {
  AlarmRingingOverlay,
  IPA_RELEASE_URL,
  NotificationCenterModal,
  type NotifModalTab,
} from './components/AlarmNotificationUI';
import {
  IntervalAlarmRingingOverlay,
  IntervalLiveBar,
} from './components/IntervalAlarmPanel';

const THEME_KEY = 'giahuy_todolist_theme';
const LANG_KEY = 'giahuy_todolist_lang';

const WORKSPACE_LINKS = [
  { name: 'Gia Huy Portfolio', url: 'https://giahuydevtrai.online/', tag: 'Hub' },
  { name: 'GHSub Studio', url: 'https://ghsubstudio.giahuydevtrai.online/', tag: '#06' },
  { name: 'AuraWall', url: 'https://aurawallpaper.giahuydevtrai.online/', tag: '#05' },
  { name: 'HealthyCalculator', url: 'https://healthycalculator.giahuydevtrai.online/', tag: '#02' },
  { name: 'Codex Presence', url: 'https://codexpresence.giahuydevtrai.online/', tag: '#01' },
];

export default function App() {
  const store = useScheduleStore();

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'vi';
  });

  const [activeTab, setActiveTab] = useState<TabId>('timeline');
  const [hoveredNav, setHoveredNav] = useState<TabId | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayKey);
  const [viewMode, setViewMode] = useState<TimelineViewMode>('timeline');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');

  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);

  const [toast, setToast] = useState<ToastAction | null>(null);
  const [focusSession, setFocusSession] = useState<FocusSession | null>(null);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifInitialTab, setNotifInitialTab] = useState<NotifModalTab>('alarms');
  const [availableOta, setAvailableOta] = useState<OtaManifest | null>(null);
  const [otaApplying, setOtaApplying] = useState(false);
  const [otaProgress, setOtaProgress] = useState('');
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(loadNotifSettings);
  const [notifPermission, setNotifPermission] = useState<PermissionState>('prompt');
  const [scheduledNotifCount, setScheduledNotifCount] = useState(0);
  const [scheduledIntervalCount, setScheduledIntervalCount] = useState(0);
  const [ringingAlarm, setRingingAlarm] = useState<RingingAlarm | null>(null);
  const [intervalConfig, setIntervalConfig] = useState<IntervalAlarmConfig>(loadIntervalAlarm);
  const [intervalRemainingSec, setIntervalRemainingSec] = useState(0);
  const [ringingInterval, setRingingInterval] = useState<RingingIntervalAlarm | null>(null);
  const firedAlarmKeysRef = useRef<Set<string>>(new Set());
  const firedIntervalEndsAtRef = useRef<number>(0);
  const bgSoundStopRef = useRef<(() => void) | null>(null);
  const [liveClock, setLiveClock] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  const t = getStrings(lang);
  const todayKey = getTodayKey();

  // Sync theme attribute to <html> + native iOS StatusBar style
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a0e18' : '#f2f5fb');
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
    registerNotificationActionTypes(lang);
  }, [lang]);

  // Check notification permission on startup & auto-enable on native if already granted
  useEffect(() => {
    let active = true;
    checkNotificationPermission().then((perm) => {
      if (!active) return;
      setNotifPermission(perm);
      if (perm === 'granted' && isNativeApp()) {
        setNotifSettings((prev) => {
          if (prev.enabled) return prev;
          const next = { ...prev, enabled: true };
          saveNotifSettings(next);
          return next;
        });
      }
    });

    // Register lightweight notification Service Worker on Web / PWA
    if (!isNativeApp()) {
      registerNotificationServiceWorker();
    }

    // Silent background OTA update check on native iPhone app (3s after startup)
    let otaTimer: number | undefined;
    if (isNativeApp()) {
      otaTimer = window.setTimeout(() => {
        checkForOtaUpdate()
          .then((res) => {
            if (active && res.hasUpdate && res.remoteManifest) {
              setAvailableOta(res.remoteManifest);
            }
          })
          .catch(() => {});
      }, 3000);
    }

    return () => {
      active = false;
      if (otaTimer) window.clearTimeout(otaTimer);
    };
  }, []);

  // Automatically sync all upcoming task alarms & interval break cycles with iOS UNUserNotificationCenter
  useEffect(() => {
    saveNotifSettings(notifSettings);
    saveIntervalAlarm(intervalConfig);
    if (!isNativeApp()) return;

    const runSync = () => {
      syncTaskNotifications(store.snapshot.tasks, notifSettings, lang, intervalConfig).then(
        (res) => {
          setScheduledNotifCount(res.verifiedPending);
          setScheduledIntervalCount(res.intervalCount);
        }
      );
    };

    runSync();

    // Re-top-up the 24-slot iOS notification queue whenever app resumes or moves to background
    const handleVisibility = () => {
      runSync();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [store.snapshot.tasks, notifSettings, intervalConfig, lang]);

  // Helper to start/advance Sit-Stand Interval phase cleanly
  const startIntervalPhase = useCallback(
    (
      phase: 'work' | 'break',
      customMinutes?: number,
      incrementCycle = false,
      extraPatch?: Partial<IntervalAlarmConfig>
    ) => {
      unlockAlarmAudio();
      if (bgSoundStopRef.current) {
        bgSoundStopRef.current();
        bgSoundStopRef.current = null;
      }
      setIntervalConfig((prev) => {
        const merged = { ...prev, ...extraPatch };
        const mins =
          customMinutes ?? (phase === 'work' ? merged.workMinutes : merged.breakMinutes);
        const now = Date.now();
        const endsAt = now + Math.max(1, mins) * 60 * 1000;
        const next: IntervalAlarmConfig = {
          ...merged,
          enabled: true,
          phase,
          phaseStartedAt: now,
          phaseEndsAt: endsAt,
          cyclesCompleted: incrementCycle ? merged.cyclesCompleted + 1 : merged.cyclesCompleted,
        };
        saveIntervalAlarm(next);
        return next;
      });
    },
    []
  );

  // Listen for Service Worker Notification action clicks on Web (when user clicks OS popup from another app)
  useEffect(() => {
    if (isNativeApp() || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || msg.type !== 'TODOLIST_NOTIFICATION_ACTION') return;
      const finishedPhase =
        (msg.data?.finishedPhase as 'work' | 'break' | undefined) ?? 'work';
      if (msg.action === 'interval_delay_5m') {
        startIntervalPhase(finishedPhase, 5);
        setRingingInterval(null);
      } else if (msg.action === 'interval_next') {
        startIntervalPhase(
          finishedPhase === 'work' ? 'break' : 'work',
          undefined,
          finishedPhase === 'break'
        );
        setRingingInterval(null);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, [startIntervalPhase]);

  // Background-resilient Web Worker 1-second countdown & phase-end trigger for Sit-Stand Interval Alarm
  useEffect(() => {
    const isActive =
      intervalConfig.enabled && intervalConfig.phase !== 'idle' && !!intervalConfig.phaseEndsAt;

    if (!isActive) {
      setIntervalRemainingSec(0);
      if (!isNativeApp()) setBackgroundKeepAlive(false);
      return;
    }

    if (!isNativeApp()) {
      setBackgroundKeepAlive(true);
    }

    const tick = (nowInput?: number) => {
      const now = nowInput ?? Date.now();
      const endsAt = intervalConfig.phaseEndsAt!;
      const remSec = Math.max(0, Math.ceil((endsAt - now) / 1000));
      setIntervalRemainingSec(remSec);

      if (now >= endsAt && firedIntervalEndsAtRef.current !== endsAt) {
        firedIntervalEndsAtRef.current = endsAt;
        const finishedPhase = intervalConfig.phase === 'break' ? 'break' : 'work';
        const workMs = Math.max(1, intervalConfig.workMinutes) * 60 * 1000;
        const breakMs = Math.max(1, intervalConfig.breakMinutes) * 60 * 1000;

        // Only fast-forward silently if app/browser was completely closed for > 1 full cycle & > 15m
        const overdueMs = now - endsAt;
        if (overdueMs > Math.max(15 * 60_000, workMs + breakMs) && intervalConfig.autoLoop) {
          let cursor = endsAt;
          let phaseCursor: 'work' | 'break' = finishedPhase;
          let addedCycles = 0;
          let guard = 0;
          while (cursor <= now && guard < 240) {
            if (phaseCursor === 'break') addedCycles += 1;
            phaseCursor = phaseCursor === 'work' ? 'break' : 'work';
            cursor += phaseCursor === 'work' ? workMs : breakMs;
            guard += 1;
          }
          setIntervalConfig((prev) => ({
            ...prev,
            phase: phaseCursor,
            phaseStartedAt: cursor - (phaseCursor === 'work' ? workMs : breakMs),
            phaseEndsAt: cursor,
            cyclesCompleted: prev.cyclesCompleted + addedCycles,
          }));
          return;
        }

        const withinHours = isWithinActiveHours(
          new Date(now),
          intervalConfig.activeHoursOnly,
          intervalConfig.activeStartHour,
          intervalConfig.activeEndHour
        );

        if (withinHours) {
          const isHidden = typeof document !== 'undefined' && document.hidden;

          if (!isNativeApp()) {
            fireWebNotification(
              finishedPhase === 'work'
                ? lang === 'vi'
                  ? `🧘 Đã ngồi ${intervalConfig.workMinutes} phút! Đứng dậy nghỉ ${intervalConfig.breakMinutes}p`
                  : `🧘 ${intervalConfig.workMinutes}m up! Stand & break ${intervalConfig.breakMinutes}m`
                : lang === 'vi'
                  ? `💻 Hết ${intervalConfig.breakMinutes} phút nghỉ! Ngồi tiếp nhé`
                  : `💻 Break over! Resume ${intervalConfig.workMinutes}m focus`,
              finishedPhase === 'work'
                ? intervalConfig.label
                : lang === 'vi'
                  ? `Bắt đầu vòng mới ${intervalConfig.workMinutes} phút.`
                  : `Ready for your next ${intervalConfig.workMinutes}-minute block.`,
              {
                tag: 'todolist-interval-alarm',
                requireInteraction: true,
                data: { kind: 'interval', finishedPhase },
                actions: [
                  {
                    action: 'interval_next',
                    title:
                      finishedPhase === 'work'
                        ? lang === 'vi'
                          ? `🧘 Nghỉ ${intervalConfig.breakMinutes}p ngay`
                          : `🧘 Break ${intervalConfig.breakMinutes}m`
                        : lang === 'vi'
                          ? `💻 Ngồi tiếp ${intervalConfig.workMinutes}p`
                          : `💻 Focus ${intervalConfig.workMinutes}m`,
                  },
                  {
                    action: 'interval_delay_5m',
                    title: lang === 'vi' ? '⏰ Thêm +5 phút' : '⏰ +5 min',
                  },
                ],
              }
            );
          }

          if (isHidden && intervalConfig.autoLoop) {
            // User is in another app: play background alarm chime clearly for 14s and auto-advance cycle
            // so the next transition (e.g. break end -> back to work) ALSO alerts autonomously!
            if (!isNativeApp() && notifSettings.soundEnabled) {
              if (bgSoundStopRef.current) bgSoundStopRef.current();
              bgSoundStopRef.current = startInAppAlarmSound(notifSettings, { autoStopMs: 14_000 });
            }
            startIntervalPhase(
              finishedPhase === 'work' ? 'break' : 'work',
              undefined,
              finishedPhase === 'break'
            );
          } else {
            setRingingInterval({
              finishedPhase,
              workMinutes: intervalConfig.workMinutes,
              breakMinutes: intervalConfig.breakMinutes,
              label: intervalConfig.label,
              triggeredAt: now,
            });
          }
        } else if (intervalConfig.autoLoop) {
          // Quiet hours: advance silently without waking user
          startIntervalPhase(
            finishedPhase === 'work' ? 'break' : 'work',
            undefined,
            finishedPhase === 'break'
          );
        }
      }
    };

    tick(Date.now());
    const stopTicker = startBackgroundWorkerTicker(tick);
    return () => {
      stopTicker();
    };
  }, [intervalConfig, lang, notifSettings, startIntervalPhase]);

  // Live Browser Tab Title countdown & ringing alert flash (helps visibility across desktop windows)
  useEffect(() => {
    if (isNativeApp() || typeof document === 'undefined') return;
    const baseTitle = 'ToDoList · Gia Huy Daily Timeline';

    if (ringingInterval) {
      let toggle = false;
      const alertTitle =
        ringingInterval.finishedPhase === 'work'
          ? lang === 'vi'
            ? `🔔 ĐỨNG DẬY NGHỈ ${ringingInterval.breakMinutes}p!`
            : `🔔 STAND UP — ${ringingInterval.breakMinutes}m BREAK!`
          : lang === 'vi'
            ? '💻 HẾT NGHỈ — NGỒI TIẾP!'
            : '💻 BREAK OVER — RESUME!';
      document.title = alertTitle;
      const flash = window.setInterval(() => {
        toggle = !toggle;
        document.title = toggle ? `⏰ ${baseTitle}` : alertTitle;
      }, 1100);
      return () => {
        window.clearInterval(flash);
        document.title = baseTitle;
      };
    }

    if (intervalConfig.enabled && intervalConfig.phase !== 'idle') {
      const mmss = formatCountdownMmSs(intervalRemainingSec);
      const phaseLabel =
        intervalConfig.phase === 'break'
          ? lang === 'vi'
            ? 'Nghỉ'
            : 'Break'
          : lang === 'vi'
            ? 'Ngồi'
            : 'Focus';
      document.title = `[${mmss}] ${phaseLabel} · ToDoList`;
      return;
    }

    document.title = baseTitle;
  }, [intervalConfig.enabled, intervalConfig.phase, intervalRemainingSec, ringingInterval, lang]);

  // Listen for iPhone Lock Screen Notification Quick Actions (Task Complete/Snooze & Interval Next/Extend)
  useEffect(() => {
    if (!isNativeApp()) return;
    const handlePromise = LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (event) => {
        const kind = event.notification.extra?.kind as string | undefined;

        if (kind === 'interval') {
          const finishedPhase =
            (event.notification.extra?.finishedPhase as 'work' | 'break' | undefined) ?? 'work';
          if (event.actionId === 'interval_delay_5m') {
            startIntervalPhase(finishedPhase, 5);
            setRingingInterval(null);
          } else if (event.actionId === 'interval_next') {
            startIntervalPhase(
              finishedPhase === 'work' ? 'break' : 'work',
              undefined,
              finishedPhase === 'break'
            );
            setRingingInterval(null);
          } else {
            setRingingInterval({
              finishedPhase,
              workMinutes: intervalConfig.workMinutes,
              breakMinutes: intervalConfig.breakMinutes,
              label: intervalConfig.label,
              triggeredAt: Date.now(),
            });
          }
          return;
        }

        const taskId = event.notification.extra?.taskId as string | undefined;
        if (!taskId) return;
        const target = store.snapshot.tasks.find((item) => item.id === taskId);
        if (!target) return;

        if (event.actionId === 'complete') {
          if (!target.done) {
            store.toggleTaskDone(target.id);
            hapticSuccess();
          }
          setRingingAlarm(null);
        } else if (event.actionId === 'snooze') {
          scheduleSnoozeAlarm(target, 5, notifSettings, lang);
          setRingingAlarm(null);
        } else {
          setSelectedDate(target.date);
          setActiveTab('timeline');
          if (!target.done && kind !== 'lead') {
            setRingingAlarm({ task: target, triggeredAt: Date.now() });
          }
        }
      }
    );

    return () => {
      handlePromise.then((h) => h.remove()).catch(() => {});
    };
  }, [store, notifSettings, intervalConfig, lang, startIntervalPhase]);

  // Foreground exact-minute Alarm Trigger Loop (works on BOTH iPhone when open & Web!)
  useEffect(() => {
    if (!notifSettings.enabled) return;
    const checkNow = () => {
      const now = new Date();
      const today = getTodayKey();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      for (const task of store.snapshot.tasks) {
        if (task.done || task.alarmEnabled === false || task.date !== today) continue;
        if (task.time === hhmm) {
          const fireKey = `${task.id}@${today}_${hhmm}`;
          if (!firedAlarmKeysRef.current.has(fireKey)) {
            firedAlarmKeysRef.current.add(fireKey);
            setRingingAlarm({ task, triggeredAt: Date.now() });
            if (!isNativeApp()) {
              fireWebNotification(
                `⏰ ${formatTimeDisplay(task.time, lang)} · ${task.title}`,
                task.notes || (lang === 'vi' ? 'Đến giờ thực hiện lịch trình!' : 'Time to start your scheduled task!')
              );
            }
            break;
          }
        }
      }
    };

    const id = window.setInterval(checkNow, 2500);
    return () => window.clearInterval(id);
  }, [notifSettings.enabled, store.snapshot.tasks, lang]);

  // Live clock tick
  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setLiveClock(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      );
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  // Toast helper with auto-dismiss
  const showToast = useCallback(
    (message: string, options?: { canUndo?: boolean; tone?: ToastAction['tone'] }) => {
      const id = uid('toast');
      setToast({
        id,
        message,
        tone: options?.tone,
        undoLabel: t.toasts.undo,
        onUndo: options?.canUndo
          ? () => {
              if (store.undo()) {
                setToast({
                  id: uid('toast'),
                  message: t.toasts.undone,
                });
              }
            }
          : undefined,
      });
    },
    [store, t.toasts.undo, t.toasts.undone]
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Pomodoro Focus Session Timer Loop + Document Title Countdown
  useEffect(() => {
    if (!focusSession || !focusSession.running) {
      document.title = 'ToDoList · Gia Huy Daily Timeline';
      return;
    }

    const mins = Math.floor(focusSession.remainingSeconds / 60);
    const secs = focusSession.remainingSeconds % 60;
    document.title = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} · ${focusSession.taskTitle}`;

    const id = window.setInterval(() => {
      setFocusSession((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.remainingSeconds <= 1) {
          playGentleChime();
          return { ...prev, remainingSeconds: 0, running: false };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [focusSession]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping) {
        e.preventDefault();
        if (store.undo()) {
          showToast(t.toasts.undone);
        }
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        return;
      }

      if (isTyping || paletteOpen || taskModalOpen) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedDate((d) => addDays(d, -1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedDate((d) => addDays(d, 1));
      } else if (e.key.toLowerCase() === 't') {
        setSelectedDate(getTodayKey());
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingTask(null);
        setTaskModalOpen(true);
      } else if (e.key === '?') {
        setShortcutsOpen((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, taskModalOpen, store, showToast, t.toasts.undone]);

  // Tasks for selected date (unfiltered & filtered)
  const dayTasksAll = useMemo(
    () => store.snapshot.tasks.filter((item) => item.date === selectedDate),
    [store.snapshot.tasks, selectedDate]
  );

  const dayTasksFiltered = useMemo(() => {
    return dayTasksAll.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter === 'pending' && item.done) return false;
      if (statusFilter === 'done' && !item.done) return false;
      return true;
    });
  }, [dayTasksAll, categoryFilter, statusFilter]);

  // Count unfinished past tasks for QOL Carry-Over button
  const overduePastCount = useMemo(
    () => store.snapshot.tasks.filter((item) => !item.done && item.date < todayKey).length,
    [store.snapshot.tasks, todayKey]
  );

  // Day KPI metrics
  const dayMetrics = useMemo(() => {
    const total = dayTasksAll.length;
    const done = dayTasksAll.filter((x) => x.done).length;
    const progress = total > 0 ? Math.round((done / total) * 100) : 0;
    const totalHours = dayTasksAll.reduce((acc, x) => acc + x.durationMin, 0) / 60;
    const highCount = dayTasksAll.filter(
      (x) => !x.done && (x.priority === 'high' || x.priority === 'critical')
    ).length;

    // Calculate consecutive days with >= 1 completed task ending today or yesterday
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const k = addDays(todayKey, -i);
      const completed = store.snapshot.tasks.some((x) => x.date === k && x.done);
      if (completed) {
        streak += 1;
      } else if (i > 0) {
        break;
      }
    }
    return { total, done, progress, totalHours, highCount, streak };
  }, [dayTasksAll, store.snapshot.tasks, todayKey]);

  const relativeDayBadge = useMemo(() => {
    if (selectedDate === todayKey) return t.today;
    if (selectedDate === addDays(todayKey, 1)) return t.tomorrow;
    if (selectedDate === addDays(todayKey, -1)) return t.yesterday;
    return null;
  }, [selectedDate, todayKey, t.today, t.tomorrow, t.yesterday]);

  // Handlers
  const handleToggleTaskDone = useCallback(
    (task: TaskItem) => {
      store.toggleTaskDone(task.id);
      if (!task.done) hapticSuccess();
      else hapticLight();
      showToast(
        `${task.done ? t.toasts.taskReopened : t.toasts.taskCompleted} ${task.title}`,
        { canUndo: true }
      );
    },
    [store, showToast, t.toasts.taskCompleted, t.toasts.taskReopened]
  );

  const handleToggleTaskAlarm = useCallback(
    (task: TaskItem) => {
      const nextEnabled = task.alarmEnabled === false;
      store.updateTask(task.id, { alarmEnabled: nextEnabled });
      hapticLight();
      showToast(
        nextEnabled
          ? lang === 'vi'
            ? `Đã bật báo thức lúc ${formatTimeDisplay(task.time, lang)}`
            : `Alarm enabled for ${task.time}`
          : lang === 'vi'
            ? `Đã tắt báo thức cho: ${task.title}`
            : `Muted alarm for: ${task.title}`,
        { canUndo: true }
      );
    },
    [store, lang, showToast]
  );

  const handleRequestNotifications = useCallback(async () => {
    unlockAlarmAudio();
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      const next = { ...notifSettings, enabled: true };
      setNotifSettings(next);
      saveNotifSettings(next);
      hapticSuccess();
      const res = await syncTaskNotifications(
        store.snapshot.tasks,
        next,
        lang,
        intervalConfig
      );
      setScheduledNotifCount(res.verifiedPending);
      setScheduledIntervalCount(res.intervalCount);
      showToast(
        lang === 'vi'
          ? 'Đã bật quyền thông báo & báo thức chạy ngầm!'
          : 'Background notifications & schedule alarms enabled!'
      );
    } else if (perm === 'denied') {
      showToast(
        lang === 'vi'
          ? 'Quyền thông báo đang bị tắt trong Cài đặt.'
          : 'Notifications are blocked in device Settings.',
        { tone: 'warning' }
      );
    }
  }, [notifSettings, store.snapshot.tasks, intervalConfig, lang, showToast]);

  const handleDeleteTask = useCallback(
    (task: TaskItem) => {
      store.deleteTask(task.id);
      showToast(`${t.toasts.taskDeleted} ${task.title}`, { canUndo: true });
    },
    [store, showToast, t.toasts.taskDeleted]
  );

  const handleStartFocus = useCallback((task: TaskItem) => {
    const secs = Math.max(5, Math.min(90, task.durationMin || 25)) * 60;
    setFocusSession({
      taskId: task.id,
      taskTitle: task.title,
      totalSeconds: secs,
      remainingSeconds: secs,
      running: true,
    });
  }, []);

  const handleApplyTemplate = useCallback(
    (templateId: string) => {
      const tpl = DAY_TEMPLATES.find((x) => x.id === templateId);
      if (!tpl) return;
      store.applyTemplate(templateId, selectedDate);
      setTemplateMenuOpen(false);
      showToast(`${t.toasts.templateApplied} ${lang === 'vi' ? tpl.nameVi : tpl.nameEn}`, {
        canUndo: true,
      });
    },
    [store, selectedDate, lang, showToast, t.toasts.templateApplied]
  );

  const handleExportIcs = useCallback(() => {
    downloadIcsForDate(selectedDate, dayTasksAll);
    showToast(t.toasts.exportedIcs);
  }, [selectedDate, dayTasksAll, showToast, t.toasts.exportedIcs]);

  const handleCopyMarkdown = useCallback(async () => {
    const md = formatDayMarkdown(selectedDate, dayTasksAll, lang);
    try {
      await navigator.clipboard.writeText(md);
      showToast(t.toasts.copiedMd);
    } catch {
      showToast(t.toasts.copiedMd);
    }
  }, [selectedDate, dayTasksAll, lang, showToast, t.toasts.copiedMd]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as { data?: ScheduleSnapshot } | ScheduleSnapshot;
        const incoming = 'data' in parsed && parsed.data ? parsed.data : (parsed as ScheduleSnapshot);
        if (!Array.isArray(incoming.tasks)) throw new Error('Invalid');
        store.importSnapshot(incoming);
        showToast(t.toasts.importedJson, { canUndo: true });
      } catch {
        showToast(t.toasts.invalidJson, { tone: 'warning' });
      }
    },
    [store, showToast, t.toasts.importedJson, t.toasts.invalidJson]
  );

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'timeline', label: t.tabs.timeline, icon: GitBranch },
    { id: 'upnext', label: t.tabs.upnext, icon: CalendarClock },
    { id: 'priorities', label: t.tabs.priorities, icon: ShieldCheck },
    { id: 'insights', label: t.tabs.insights, icon: BarChart3 },
  ];

  const parsedSelected = parseDateKey(selectedDate);

  return (
    <div className="app-shell">
      {/* Solid blurred shield behind iPhone Dynamic Island / Status Bar */}
      <div className="ios-status-shield" aria-hidden="true" />

      {/* ==================== STICKY FLOATING GLASS CHROME (giahuydevtrai DNA) ==================== */}
      <header className="app-container chrome">
        <div className="chrome-top">
          {/* Left: Brand & Workspace Switcher */}
          <div className="chrome-identity">
            <button
              type="button"
              onClick={() => {
                setActiveTab('timeline');
                setSelectedDate(getTodayKey());
              }}
              className="brand"
            >
              <span className="brand-mark">
                <GitBranch className="w-[18px] h-[18px]" strokeWidth={2.4} />
              </span>
              <span>
                ToDo<i>List</i>
              </span>
            </button>

            <div className="workspace-divider">
              <button
                type="button"
                onClick={() => setWorkspaceOpen((v) => !v)}
                className="btn btn-quiet !min-h-[34px] !px-2.5 !rounded-xl"
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-extrabold"
                  style={{ background: '#a9c8ff', color: '#0d1930' }}
                >
                  GH
                </span>
                <span className="workspace-label text-xs font-bold">Workspace</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>

              <AnimatePresence>
                {workspaceOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: KURATO_EASE }}
                    onMouseLeave={() => setWorkspaceOpen(false)}
                    className="absolute top-[calc(100%+10px)] left-0 z-50 w-56 p-2 rounded-2xl border shadow-2xl space-y-0.5"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--line-strong)',
                      boxShadow: 'var(--shadow-lg)',
                    }}
                  >
                    <div
                      className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      giahuydevtrai.online
                    </div>
                    {WORKSPACE_LINKS.map((link) => (
                      <a
                        key={link.name}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold hover:bg-[var(--subtle)] transition-colors"
                      >
                        <span>{link.name}</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px]" style={{ color: 'var(--muted)' }}>
                          {link.tag}
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      </a>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Center: Command Search Trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="chrome-search-btn btn btn-subtle"
            aria-label={t.searchPlaceholder}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--muted)' }} />
            <span
              className="chrome-search-text flex-1 text-left text-xs font-semibold truncate"
              style={{ color: 'var(--muted)' }}
            >
              {t.searchPlaceholder}
            </span>
            <kbd className="chrome-search-kbd kbd-cap">Ctrl K</kbd>
          </button>

          {/* Right: Quick Add, Language, Theme, Shortcuts */}
          <div className="chrome-tools">
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              className="btn btn-primary !px-2.5 sm:!px-3.5 !min-w-[36px]"
              aria-label={t.quickAdd}
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={2.6} />
              <span className="hidden sm:inline">{t.quickAdd}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotifInitialTab('ringtone');
                setNotifModalOpen(true);
              }}
              className="btn btn-secondary btn-icon relative"
              aria-label={lang === 'vi' ? 'Nhạc chuông Spotify' : 'Spotify Ringtone'}
              title={lang === 'vi' ? 'Chọn nhạc Spotify & cắt đoạn làm chuông' : 'Spotify & Custom Alarm Ringtone'}
            >
              <Music2
                className="w-4 h-4"
                style={{
                  color: notifSettings.ringtoneMode === 'custom' ? '#4ade80' : 'var(--accent)',
                }}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setNotifInitialTab('alarms');
                setNotifModalOpen(true);
              }}
              className="btn btn-secondary btn-icon relative"
              aria-label={lang === 'vi' ? 'Báo thức & Thông báo' : 'Alarms & Notifications'}
              title={lang === 'vi' ? 'Báo thức & Thông báo iPhone' : 'Alarms & iPhone Notifications'}
            >
              {notifSettings.enabled && notifPermission === 'granted' ? (
                <BellRing className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              ) : (
                <Bell className="w-4 h-4" />
              )}
              {notifSettings.enabled && notifPermission === 'granted' && (
                <span
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full"
                  style={{ background: 'var(--emerald)', boxShadow: '0 0 6px var(--emerald)' }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
              className="btn btn-secondary !px-2.5 !min-w-[40px] font-mono !text-xs"
              title="Switch language VI / EN"
            >
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="btn btn-secondary btn-icon"
              aria-label="Toggle dark and light theme"
              title={t.shortcuts.toggleTheme}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.18 }}
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </motion.span>
              </AnimatePresence>
            </button>

            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setShortcutsOpen((v) => !v)}
                className="btn btn-quiet btn-icon"
                title={t.shortcuts.title}
                aria-label={t.shortcuts.title}
              >
                <Keyboard className="w-4 h-4" />
              </button>
              <AnimatePresence>
                {shortcutsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: KURATO_EASE }}
                    onMouseLeave={() => setShortcutsOpen(false)}
                    className="absolute right-0 top-[calc(100%+10px)] z-50 w-72 p-3.5 rounded-2xl border shadow-2xl space-y-2"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--line-strong)',
                      boxShadow: 'var(--shadow-lg)',
                    }}
                  >
                    <div className="text-xs font-extrabold">{t.shortcuts.title}</div>
                    {[
                      { k: 'Ctrl K', d: t.shortcuts.palette },
                      { k: 'N', d: t.shortcuts.quickAdd },
                      { k: '← / →', d: t.shortcuts.prevNextDay },
                      { k: 'T', d: t.shortcuts.jumpToday },
                      { k: 'Ctrl Z', d: t.shortcuts.undo },
                      { k: 'Alt T', d: t.shortcuts.toggleTheme },
                    ].map((s) => (
                      <div key={s.k} className="flex items-center justify-between gap-2 text-xs">
                        <span style={{ color: 'var(--muted)' }}>{s.d}</span>
                        <kbd className="kbd-cap">{s.k}</kbd>
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Bottom Chrome Bar: KURATO Staggered Sliding Nav Pills + Live Status */}
        <div className="chrome-bottom">
          <nav
            className="main-nav"
            aria-label="Primary navigation"
            onMouseLeave={() => setHoveredNav(null)}
          >
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const hovered = hoveredNav === item.id && !active;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  data-active={active}
                  initial={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{
                    duration: 0.36,
                    delay: idx * 0.055,
                    ease: KURATO_EASE,
                  }}
                  onClick={() => setActiveTab(item.id)}
                  onMouseEnter={() => setHoveredNav(item.id)}
                  className="nav-pill-btn"
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={KURATO_SPRING}
                      className="selected-pill"
                    />
                  )}
                  {hovered && (
                    <motion.span
                      layoutId="nav-hover-pill"
                      transition={KURATO_SPRING}
                      className="ghost-pill"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </motion.button>
              );
            })}
          </nav>

          {/* Live Status Pill */}
          <div className="chrome-live-clock flex items-center gap-2 text-xs font-bold shrink-0" style={{ color: 'var(--muted)' }}>
            <span className="live-dot" />
            <span className="font-mono">{liveClock}</span>
            <span className="chrome-status-full">
              · {dayMetrics.done}/{dayMetrics.total} {t.metrics.tasks}
            </span>
          </div>
        </div>
      </header>

      {/* ==================== MAIN CONTENT STAGE ==================== */}
      <main className="app-container flex-1 py-4 sm:py-6 md:py-7">
        {/* Live OTA Update Banner on iPhone (updates straight inside app without re-signing IPA!) */}
        <AnimatePresence>
          {availableOta && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bento mb-4 p-3.5 flex items-center justify-between gap-3"
              style={{
                borderColor: 'rgba(169, 200, 255, 0.45)',
                background:
                  'linear-gradient(135deg, rgba(35, 62, 111, 0.45), rgba(18, 26, 42, 0.92))',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${otaApplying ? 'animate-spin' : ''}`}
                  style={{ color: 'var(--accent)' }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">
                    {otaApplying
                      ? lang === 'vi'
                        ? `Đang cập nhật trực tiếp ${otaProgress}...`
                        : `Applying live update ${otaProgress}...`
                      : lang === 'vi'
                        ? `Có bản cập nhật mới (${availableOta.appVersion}) — không cần tải lại IPA!`
                        : `New update ready (${availableOta.appVersion}) — no IPA reinstall needed!`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={otaApplying}
                onClick={async () => {
                  setOtaApplying(true);
                  try {
                    await downloadAndApplyOtaUpdate(availableOta, (d, tot) =>
                      setOtaProgress(`(${d}/${tot})`)
                    );
                  } catch {
                    setOtaApplying(false);
                    showToast(
                      lang === 'vi'
                        ? 'Tải cập nhật thất bại, hãy thử lại khi có mạng ổn định.'
                        : 'Update download failed, please retry.',
                      { tone: 'warning' }
                    );
                  }
                }}
                className="btn btn-primary !min-h-[32px] !px-3 !text-xs !rounded-full shrink-0"
              >
                {lang === 'vi' ? 'Cập nhật ngay' : 'Update'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {activeTab === 'timeline' && (
            <motion.div
              key="tab-timeline"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: KURATO_EASE }}
              className="space-y-5"
            >
              {/* Signature giahuydevtrai Editorial Heading + QOL Action Bar */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="live-dot" />
                    <span
                      className="text-[10px] font-extrabold uppercase tracking-[0.14em]"
                      style={{ color: 'var(--muted)' }}
                    >
                      {t.appEyebrow}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-4xl md:text-[2.95rem] font-extrabold tracking-[-0.055em] leading-[1.06]">
                    {t.heroPrefix}{' '}
                    <em className="hero-em">
                      <span className="float-text">{t.heroEm}</span>
                    </em>
                  </h1>
                  <p className="hidden sm:block text-sm mt-2 max-w-2xl" style={{ color: 'var(--muted)' }}>
                    {t.heroSubtitle}
                  </p>
                </div>

                {/* QOL Quick Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifInitialTab('interval');
                      setNotifModalOpen(true);
                    }}
                    className="btn btn-secondary !text-xs !rounded-full"
                    style={
                      intervalConfig.enabled && intervalConfig.phase !== 'idle'
                        ? {
                            borderColor: 'rgba(74, 222, 128, 0.45)',
                            background: 'var(--emerald-bg)',
                            color: 'var(--emerald)',
                          }
                        : undefined
                    }
                  >
                    <Coffee className="w-3.5 h-3.5" style={{ color: 'var(--emerald)' }} />
                    {intervalConfig.enabled && intervalConfig.phase !== 'idle'
                      ? `${intervalConfig.phase === 'break' ? (lang === 'vi' ? 'Đang nghỉ' : 'Break') : lang === 'vi' ? 'Nhắc nghỉ' : 'Focus'} · ${formatCountdownMmSs(intervalRemainingSec)}`
                      : lang === 'vi'
                        ? `Nhắc nghỉ mỗi ${intervalConfig.workMinutes}p`
                        : `Break every ${intervalConfig.workMinutes}m`}
                  </button>

                  {overduePastCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const moved = store.carryOverUnfinishedToToday();
                        if (moved > 0) {
                          setSelectedDate(todayKey);
                          showToast(`${t.toasts.rolledOver} (${moved})`, { canUndo: true });
                        }
                      }}
                      className="btn btn-secondary !text-xs !rounded-full"
                      style={{ borderColor: 'rgba(251, 191, 36, 0.36)', color: 'var(--amber)' }}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      {t.timeline.carryOver} ({overduePastCount})
                    </button>
                  )}

                  {dayTasksAll.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const count = store.copyDayToTomorrow(selectedDate);
                        if (count > 0) {
                          showToast(`${t.toasts.copiedTomorrow} (${count})`, { canUndo: true });
                        }
                      }}
                      className="btn btn-secondary !text-xs !rounded-full"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                      {t.timeline.copyToTomorrow}
                    </button>
                  )}

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setTemplateMenuOpen((v) => !v)}
                      className="btn btn-secondary !text-xs !rounded-full"
                    >
                      <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      {t.timeline.applyTemplate}
                      <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                    </button>

                    <AnimatePresence>
                      {templateMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.96 }}
                          transition={{ duration: 0.18, ease: KURATO_EASE }}
                          onMouseLeave={() => setTemplateMenuOpen(false)}
                          className="absolute right-0 top-[calc(100%+8px)] z-40 w-72 p-2 rounded-2xl border shadow-2xl space-y-1"
                          style={{
                            background: 'var(--surface)',
                            borderColor: 'var(--line-strong)',
                            boxShadow: 'var(--shadow-lg)',
                          }}
                        >
                          {DAY_TEMPLATES.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => handleApplyTemplate(tpl.id)}
                              className="w-full text-left p-2.5 rounded-xl hover:bg-[var(--subtle)] transition-colors"
                            >
                              <div className="text-xs font-extrabold">
                                {lang === 'vi' ? tpl.nameVi : tpl.nameEn}
                              </div>
                              <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                                {tpl.tasks.length} {t.metrics.tasks} ·{' '}
                                {lang === 'vi' ? tpl.descriptionVi : tpl.descriptionEn}
                              </div>
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* KURATO Top Identity & Rolling KPI Bar (just like Noor Esfahani + Vitals strip!) */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.06, ease: KURATO_EASE }}
                className="bento p-4 md:p-5 grid grid-cols-1 xl:grid-cols-12 gap-4 items-center"
              >
                {/* Left Day Identity Block */}
                <div className="xl:col-span-4 flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-14 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0 border"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(184, 211, 255, 0.22), rgba(116, 152, 244, 0.08))',
                      borderColor: 'rgba(169, 200, 255, 0.34)',
                    }}
                  >
                    <span
                      className="text-[10px] font-extrabold uppercase leading-none"
                      style={{ color: 'var(--accent)' }}
                    >
                      {formatMonthShort(parsedSelected.getMonth(), lang)}
                    </span>
                    <span className="text-2xl font-mono font-extrabold leading-tight">
                      {String(parsedSelected.getDate()).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-extrabold tracking-tight truncate">
                        {formatFullDate(selectedDate, lang)}
                      </h2>
                      {relativeDayBadge && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                          style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                        >
                          {relativeDayBadge}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={store.snapshot.dayNotes[selectedDate] ?? ''}
                      onChange={(e) => store.setDayNote(selectedDate, e.target.value)}
                      placeholder={
                        lang === 'vi'
                          ? 'Ghi chú mục tiêu chính của ngày này...'
                          : 'Set a daily intention note...'
                      }
                      className="w-full bg-transparent text-xs font-medium outline-none mt-1 placeholder:opacity-60"
                      style={{ color: 'var(--muted)' }}
                    />
                  </div>
                </div>

                {/* Right Rolling KPI Metrics (KURATO odometer numbers!) */}
                <div className="xl:col-span-8 grid grid-cols-2 sm:grid-cols-5 gap-3 xl:border-l xl:pl-5" style={{ borderColor: 'var(--line)' }}>
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {t.metrics.progress}
                    </div>
                    <div className="text-xl font-extrabold tracking-tight flex items-baseline gap-1">
                      <AnimatedNumber value={dayMetrics.progress} suffix="%" />
                    </div>
                    <div className="h-1.5 w-full rounded-full overflow-hidden mt-1" style={{ background: 'var(--subtle)' }}>
                      <motion.div
                        className="h-full rounded-full"
                        animate={{ width: `${dayMetrics.progress}%` }}
                        transition={{ duration: 0.55, ease: KURATO_EASE }}
                        style={{
                          background:
                            dayMetrics.progress === 100
                              ? 'var(--emerald)'
                              : 'linear-gradient(90deg, var(--accent-deep), var(--accent))',
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {t.metrics.completed}
                    </div>
                    <div className="text-xl font-extrabold tracking-tight flex items-baseline gap-1">
                      <AnimatedNumber value={dayMetrics.done} />
                      <span className="text-xs font-bold" style={{ color: 'var(--muted)' }}>
                        / {dayMetrics.total}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold" style={{ color: 'var(--emerald)' }}>
                      <CheckCircle2 className="w-3 h-3 inline mr-1" />
                      {t.metrics.tasks}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {t.metrics.focusTime}
                    </div>
                    <div className="text-xl font-extrabold tracking-tight">
                      <AnimatedNumber
                        value={dayMetrics.totalHours}
                        decimals={1}
                        suffix={lang === 'vi' ? 'g' : 'h'}
                      />
                    </div>
                    <div className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                      <Clock className="w-3 h-3 inline mr-1" />
                      {Math.round(dayMetrics.totalHours * 60)} {t.metrics.mins}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {t.metrics.highPriority}
                    </div>
                    <div className="text-xl font-extrabold tracking-tight">
                      <AnimatedNumber value={dayMetrics.highCount} />
                    </div>
                    <div
                      className="text-[10px] font-bold"
                      style={{ color: dayMetrics.highCount > 0 ? 'var(--amber)' : 'var(--emerald)' }}
                    >
                      {dayMetrics.highCount > 0
                        ? lang === 'vi'
                          ? 'cần ưu tiên'
                          : 'needs focus'
                        : lang === 'vi'
                          ? 'đã gọn gàng'
                          : 'all clear'}
                    </div>
                  </div>

                  <div className="space-y-0.5 col-span-2 sm:col-span-1">
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      {t.metrics.streak}
                    </div>
                    <div className="text-xl font-extrabold tracking-tight flex items-baseline gap-1">
                      <AnimatedNumber value={dayMetrics.streak} />
                      <span className="text-xs font-bold" style={{ color: 'var(--muted)' }}>
                        {t.metrics.days}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold" style={{ color: 'var(--amber)' }}>
                      <Flame className="w-3 h-3 inline mr-1" />
                      {lang === 'vi' ? 'giữ nhịp tốt' : 'on target'}
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* KURATO Filter Pills Row + Sliding Timeline / List Toggle (Single-Line Swipe Ribbon on Mobile!) */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
                  {/* Status Pills */}
                  {(
                    [
                      { id: 'all', label: t.filters.all },
                      { id: 'pending', label: t.filters.pending },
                      { id: 'done', label: t.filters.done },
                    ] as const
                  ).map((st) => {
                    const active = statusFilter === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStatusFilter(st.id)}
                        className="relative isolate px-3 py-1.5 rounded-full text-xs font-bold border transition-colors shrink-0 whitespace-nowrap"
                        style={{
                          borderColor: active ? 'transparent' : 'var(--line)',
                          color: active ? 'var(--pill-active-ink)' : 'var(--muted)',
                          background: active ? 'transparent' : 'var(--surface)',
                        }}
                      >
                        {active && (
                          <motion.span
                            layoutId="status-filter-pill"
                            transition={KURATO_SPRING}
                            className="absolute inset-0 -z-10 rounded-full"
                            style={{ background: 'var(--pill-active-bg)' }}
                          />
                        )}
                        {st.label}
                      </button>
                    );
                  })}

                  <span className="h-4 w-px mx-1 shrink-0" style={{ background: 'var(--line)' }} />

                  {/* Category Filter Chips (no duplicate "Tất cả" — uses clear "Mọi nhóm") */}
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className="px-3 py-1.5 rounded-full text-xs font-bold border transition-all shrink-0 whitespace-nowrap"
                    style={{
                      background:
                        categoryFilter === 'all' ? 'var(--accent-tint)' : 'var(--surface)',
                      borderColor:
                        categoryFilter === 'all' ? 'rgba(169,200,255,0.4)' : 'var(--line)',
                      color: categoryFilter === 'all' ? 'var(--accent)' : 'var(--muted)',
                    }}
                  >
                    {lang === 'vi' ? 'Mọi nhóm' : 'All groups'}
                  </button>

                  {(Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => {
                    const meta = CATEGORY_META[cid];
                    const active = categoryFilter === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => setCategoryFilter((prev) => (prev === cid ? 'all' : cid))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all shrink-0 whitespace-nowrap"
                        style={{
                          background: active ? meta.bg : 'var(--surface)',
                          borderColor: active ? meta.dot : 'var(--line)',
                          color: active ? meta.color : 'var(--muted)',
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: meta.dot }} />
                        {lang === 'vi' ? meta.labelVi : meta.labelEn}
                      </button>
                    );
                  })}
                </div>

                {/* KURATO Top-Right Sliding View Switcher: Timeline | List */}
                <div
                  className="inline-flex items-center p-1 rounded-full border"
                  style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
                >
                  {(
                    [
                      { id: 'timeline', label: t.views.timeline, icon: GitBranch },
                      { id: 'list', label: t.views.list, icon: LayoutList },
                    ] as const
                  ).map((vm) => {
                    const Icon = vm.icon;
                    const active = viewMode === vm.id;
                    return (
                      <button
                        key={vm.id}
                        type="button"
                        onClick={() => setViewMode(vm.id)}
                        className="relative isolate inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors"
                        style={{ color: active ? 'var(--pill-active-ink)' : 'var(--muted)' }}
                      >
                        {active && (
                          <motion.span
                            layoutId="timeline-view-switch"
                            transition={KURATO_SPRING}
                            className="absolute inset-0 -z-10 rounded-full"
                            style={{ background: 'var(--pill-active-bg)' }}
                          />
                        )}
                        <Icon className="w-3.5 h-3.5" />
                        {vm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LIVE SIT-STAND INTERVAL BREAK BAR (visible whenever interval alarm is active) */}
              <IntervalLiveBar
                lang={lang}
                config={intervalConfig}
                remainingSec={intervalRemainingSec}
                onOpenSettings={() => {
                  setNotifInitialTab('interval');
                  setNotifModalOpen(true);
                }}
                onSwitchPhaseNow={() => {
                  const nextPhase = intervalConfig.phase === 'break' ? 'work' : 'break';
                  startIntervalPhase(nextPhase, undefined, intervalConfig.phase === 'break');
                  showToast(
                    nextPhase === 'break'
                      ? lang === 'vi'
                        ? `Bắt đầu nghỉ đứng dậy ${intervalConfig.breakMinutes} phút!`
                        : `Started ${intervalConfig.breakMinutes}m break!`
                      : lang === 'vi'
                        ? `Quay lại ngồi tập trung ${intervalConfig.workMinutes} phút!`
                        : `Resumed ${intervalConfig.workMinutes}m focus!`
                  );
                }}
                onStopCycle={() => {
                  setIntervalConfig((prev) => ({
                    ...prev,
                    enabled: false,
                    phase: 'idle',
                    phaseStartedAt: undefined,
                    phaseEndsAt: undefined,
                  }));
                  showToast(
                    lang === 'vi' ? 'Đã tắt chu kỳ nhắc nghỉ định kỳ.' : 'Stopped interval break alarm.'
                  );
                }}
              />

              {/* MAIN BRANCHED DAILY TIMELINE CANVAS */}
              <BranchedTimeline
                selectedDate={selectedDate}
                tasks={dayTasksFiltered}
                customSlots={store.snapshot.customSlotsByDate[selectedDate] ?? []}
                viewMode={viewMode}
                lang={lang}
                activeFocusTaskId={focusSession?.taskId}
                onAddTask={(payload) => {
                  const created = store.addTask(payload);
                  showToast(
                    `${t.toasts.taskAdded} ${formatTimeDisplay(created.time, lang)}: ${created.title}`,
                    { canUndo: true }
                  );
                }}
                onToggleDone={handleToggleTaskDone}
                onDeleteTask={handleDeleteTask}
                onMoveTaskToSlot={(taskId, targetTime) => {
                  store.moveTaskToSlot(taskId, targetTime);
                  showToast(`${t.toasts.taskMoved} ${formatTimeDisplay(targetTime, lang)}`, {
                    canUndo: true,
                  });
                }}
                onUpdateDuration={(taskId, durationMin) => {
                  store.updateTask(taskId, { durationMin });
                  hapticLight();
                  showToast(
                    lang === 'vi'
                      ? `Đã cập nhật thời lượng: ${durationMin} phút`
                      : `Updated duration: ${durationMin} min`,
                    { canUndo: true }
                  );
                }}
                onAddSubtask={(taskId, title) => store.addSubtask(taskId, title)}
                onToggleSubtask={(taskId, subId) => store.toggleSubtask(taskId, subId)}
                onDeleteSubtask={(taskId, subId) => store.deleteSubtask(taskId, subId)}
                onAddEmptySlot={(time) => {
                  const norm = store.addEmptySlot(selectedDate, time);
                  showToast(`${t.toasts.slotAdded} ${formatTimeDisplay(norm, lang)}`, {
                    canUndo: true,
                  });
                }}
                onRenameSlotTime={(oldTime, newTime) => {
                  const norm = store.renameSlotTime(selectedDate, oldTime, newTime);
                  showToast(`${t.toasts.taskMoved} ${formatTimeDisplay(norm, lang)}`, {
                    canUndo: true,
                  });
                }}
                onRemoveEmptySlot={(time) => store.removeEmptySlot(selectedDate, time)}
                onStartFocus={handleStartFocus}
                onEditTask={(task) => {
                  setEditingTask(task);
                  setTaskModalOpen(true);
                }}
                onToggleAlarm={handleToggleTaskAlarm}
                onOpenTemplateMenu={() => setTemplateMenuOpen(true)}
              />

              {/* BOTTOM DRAGGABLE DAY / MONTH / YEAR SCRUBBER BAR */}
              <DateScrubberBar
                selectedDate={selectedDate}
                tasks={store.snapshot.tasks}
                lang={lang}
                onSelectDate={setSelectedDate}
              />
            </motion.div>
          )}

          {activeTab === 'upnext' && (
            <UpNextView
              key="tab-upnext"
              selectedDate={selectedDate}
              tasks={store.snapshot.tasks}
              lang={lang}
              onBookSlot={(payload) => {
                const created = store.addTask({
                  date: payload.date,
                  time: payload.time,
                  title: payload.title,
                  category: payload.category,
                  priority: 'medium',
                  durationMin: 45,
                });
                showToast(
                  `${t.toasts.taskAdded} ${payload.date} · ${formatTimeDisplay(created.time, lang)}`,
                  { canUndo: true }
                );
              }}
              onToggleSubtask={(taskId, subId) => store.toggleSubtask(taskId, subId)}
              onToggleTaskDone={handleToggleTaskDone}
              onStartFocus={handleStartFocus}
              onJumpToTimeline={(dateKey) => {
                setSelectedDate(dateKey);
                setActiveTab('timeline');
              }}
            />
          )}

          {activeTab === 'priorities' && (
            <PrioritiesHabitsView
              key="tab-priorities"
              selectedDate={selectedDate}
              tasks={store.snapshot.tasks}
              habits={store.snapshot.habits}
              lang={lang}
              onToggleTaskDone={handleToggleTaskDone}
              onDeleteTask={handleDeleteTask}
              onAddSubtask={(taskId, title) => store.addSubtask(taskId, title)}
              onToggleHabit={(habit: HabitItem, dKey: string) => {
                store.toggleHabitForDate(habit.id, dKey);
                showToast(`${t.toasts.habitVerified} ${habit.title}`, { canUndo: true });
              }}
              onAddHabit={(h) => {
                store.addHabit(h);
                showToast(`${t.priorities.addHabit}: ${h.title}`, { canUndo: true });
              }}
              onDeleteHabit={(h) => {
                store.deleteHabit(h.id);
                showToast(`${t.toasts.taskDeleted} ${h.title}`, { canUndo: true });
              }}
              onOpenNewTask={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsView
              key="tab-insights"
              selectedDate={selectedDate}
              snapshot={store.snapshot}
              lang={lang}
              onApplyTemplate={handleApplyTemplate}
              onExportIcs={handleExportIcs}
              onExportJson={() => {
                downloadJsonBackup(store.snapshot);
                showToast(t.toasts.exportedJson);
              }}
              onImportJson={handleImportJson}
              onCopyMarkdown={handleCopyMarkdown}
              onResetDemo={() => {
                store.resetDemo();
                showToast(t.insights.resetDemo, { canUndo: true });
              }}
              onClearDay={() => {
                store.clearDay(selectedDate);
                showToast(`${t.insights.clearDay} (${selectedDate})`, { canUndo: true });
              }}
              onSelectDateAndJump={(dateKey) => {
                setSelectedDate(dateKey);
                setActiveTab('timeline');
              }}
            />
          )}
        </AnimatePresence>
      </main>

      {/* ==================== FOOTER (giahuydevtrai style) ==================== */}
      <footer
        className="app-container border-t py-5 mt-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <div className="flex items-center gap-2 font-semibold">
          <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
            todolist.giahuydevtrai.online
          </span>
          <span>·</span>
          <span>Nguyễn Gia Huy</span>
        </div>
        <div className="flex items-center gap-4 font-semibold">
          {!isNativeApp() && (
            <a
              href={IPA_RELEASE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:underline underline-offset-4"
              style={{ color: 'var(--accent)' }}
            >
              <Smartphone className="w-3.5 h-3.5" />
              iPhone (.IPA)
            </a>
          )}
          <a
            href="https://giahuydevtrai.online/"
            target="_blank"
            rel="noreferrer"
            className="hover:underline underline-offset-4"
          >
            Portfolio
          </a>
          <a
            href="https://github.com/25020616/ToDoList"
            target="_blank"
            rel="noreferrer"
            className="hover:underline underline-offset-4"
          >
            GitHub
          </a>
        </div>
      </footer>

      {/* ==================== QOL FLOATING OVERLAYS ==================== */}
      <FocusDock
        session={focusSession}
        lang={lang}
        onToggleRun={() =>
          setFocusSession((prev) => (prev ? { ...prev, running: !prev.running } : null))
        }
        onAddFiveMin={() =>
          setFocusSession((prev) =>
            prev
              ? {
                  ...prev,
                  totalSeconds: prev.totalSeconds + 300,
                  remainingSeconds: prev.remainingSeconds + 300,
                }
              : null
          )
        }
        onReset={() =>
          setFocusSession((prev) =>
            prev ? { ...prev, remainingSeconds: prev.totalSeconds, running: false } : null
          )
        }
        onCompleteTask={() => {
          if (!focusSession) return;
          const target = store.snapshot.tasks.find((x) => x.id === focusSession.taskId);
          if (target && !target.done) {
            handleToggleTaskDone(target);
          }
          setFocusSession(null);
        }}
        onClose={() => setFocusSession(null)}
      />

      <TaskModal
        open={taskModalOpen}
        editingTask={editingTask}
        defaultDate={selectedDate}
        lang={lang}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSave={(payload) => {
          if (payload.id) {
            store.updateTask(payload.id, {
              date: payload.date,
              time: payload.time,
              title: payload.title,
              notes: payload.notes,
              category: payload.category,
              priority: payload.priority,
              durationMin: payload.durationMin,
              recurringDaily: payload.recurringDaily,
              alarmEnabled: payload.alarmEnabled,
            });
            showToast(`${t.timeline.save}: ${payload.title}`, { canUndo: true });
          } else {
            const created = store.addTask(payload);
            setSelectedDate(created.date);
            showToast(
              `${t.toasts.taskAdded} ${formatTimeDisplay(created.time, lang)}: ${created.title}`,
              { canUndo: true }
            );
          }
        }}
      />

      <CommandPalette
        open={paletteOpen}
        tasks={store.snapshot.tasks}
        lang={lang}
        onClose={() => setPaletteOpen(false)}
        onSelectTaskDate={(dKey) => {
          setSelectedDate(dKey);
          setActiveTab('timeline');
        }}
        onQuickCreate={(rawText) => {
          const parsed = parseQuickTaskInput(rawText);
          const created = store.addTask({
            date: selectedDate,
            time: parsed.time ?? '11:45',
            title: parsed.title || rawText.trim(),
            category: parsed.category ?? 'deepwork',
            priority: parsed.priority ?? 'medium',
            durationMin: parsed.durationMin ?? 45,
            recurringDaily: parsed.recurringDaily,
          });
          setActiveTab('timeline');
          showToast(
            `${t.toasts.taskAdded} ${formatTimeDisplay(created.time, lang)}: ${created.title}`,
            { canUndo: true }
          );
        }}
        onJumpToday={() => {
          setSelectedDate(getTodayKey());
          setActiveTab('timeline');
        }}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onExportIcs={handleExportIcs}
        onApplyDefaultTemplate={() => handleApplyTemplate('tpl-uni-dev')}
      />

      <NotificationCenterModal
        open={notifModalOpen}
        initialTab={notifInitialTab}
        lang={lang}
        settings={notifSettings}
        permission={notifPermission}
        scheduledCount={scheduledNotifCount}
        scheduledIntervalCount={scheduledIntervalCount}
        intervalConfig={intervalConfig}
        intervalRemainingSec={intervalRemainingSec}
        onUpdateIntervalConfig={(patch) => {
          setIntervalConfig((prev) => {
            const next = { ...prev, ...patch };
            // If currently running & user adjusted duration of active phase, recalculate end cleanly
            if (next.enabled && next.phase !== 'idle' && next.phaseStartedAt) {
              if (
                (next.phase === 'work' && patch.workMinutes !== undefined) ||
                (next.phase === 'break' && patch.breakMinutes !== undefined)
              ) {
                const mins = next.phase === 'work' ? next.workMinutes : next.breakMinutes;
                next.phaseStartedAt = Date.now();
                next.phaseEndsAt = Date.now() + mins * 60 * 1000;
              }
            }
            return next;
          });
        }}
        onStartIntervalCycle={async () => {
          unlockAlarmAudio();
          let perm = notifPermission;
          if (perm !== 'granted') {
            perm = await requestNotificationPermission();
            setNotifPermission(perm);
          }

          // If quiet hours would block the very next alert right now, auto-enable 24/7 so user isn't muted unexpectedly
          const nextTriggerAt = new Date(
            Date.now() + Math.max(1, intervalConfig.workMinutes) * 60 * 1000
          );
          const bypassQuiet =
            intervalConfig.activeHoursOnly &&
            !isWithinActiveHours(
              nextTriggerAt,
              intervalConfig.activeHoursOnly,
              intervalConfig.activeStartHour,
              intervalConfig.activeEndHour
            );

          const now = Date.now();
          const endsAt = now + Math.max(1, intervalConfig.workMinutes) * 60 * 1000;
          const nextCfg: IntervalAlarmConfig = {
            ...intervalConfig,
            activeHoursOnly: bypassQuiet ? false : intervalConfig.activeHoursOnly,
            enabled: true,
            phase: 'work',
            phaseStartedAt: now,
            phaseEndsAt: endsAt,
          };

          startIntervalPhase('work', undefined, false, bypassQuiet ? { activeHoursOnly: false } : undefined);
          hapticSuccess();

          // Immediately await native iOS sync BEFORE user can swipe out to another app
          if (isNativeApp()) {
            const syncRes = await syncTaskNotifications(
              store.snapshot.tasks,
              notifSettings,
              lang,
              nextCfg
            );
            setScheduledNotifCount(syncRes.verifiedPending);
            setScheduledIntervalCount(syncRes.intervalCount);

            if (perm !== 'granted') {
              showToast(
                lang === 'vi'
                  ? 'Đã bật đếm ngược, nhưng hãy cấp quyền Thông báo iPhone để kêu khi thoát app!'
                  : 'Timer started, but allow iPhone Notifications for out-of-app alerts!',
                { tone: 'warning' }
              );
            } else {
              showToast(
                lang === 'vi'
                  ? `Đã bật nhắc nghỉ (${nextCfg.workMinutes}p → ${nextCfg.breakMinutes}p) · đã hẹn ${syncRes.intervalCount} thông báo chạy ngầm kể cả khi ra app khác!`
                  : `Break cycle active (${nextCfg.workMinutes}m → ${nextCfg.breakMinutes}m) · ${syncRes.intervalCount} iOS alerts armed!`
              );
            }
          } else {
            showToast(
              perm !== 'granted'
                ? lang === 'vi'
                  ? `Đã bật nhắc nghỉ ${nextCfg.workMinutes}p → ${nextCfg.breakMinutes}p (hãy bật quyền Thông báo để hiện popup khi sang app khác).`
                  : `Started ${nextCfg.workMinutes}m → ${nextCfg.breakMinutes}m cycle (enable notifications for out-of-app popups).`
                : bypassQuiet
                  ? lang === 'vi'
                    ? `Đã bật nhắc nghỉ 24/7 (${nextCfg.workMinutes}p → ${nextCfg.breakMinutes}p) — tự báo kể cả khi bạn sang app khác!`
                    : `Break cycle active 24/7 (${nextCfg.workMinutes}m → ${nextCfg.breakMinutes}m) — alerts across apps!`
                  : lang === 'vi'
                    ? `Đã bật nhắc nghỉ (${nextCfg.workMinutes}p → ${nextCfg.breakMinutes}p) — chạy ngầm Web Worker kể cả khi bạn ở app khác!`
                    : `Break cycle active (${nextCfg.workMinutes}m → ${nextCfg.breakMinutes}m) — running in background!`
            );
          }
        }}
        onSwitchIntervalPhase={() => {
          const nextPhase = intervalConfig.phase === 'break' ? 'work' : 'break';
          startIntervalPhase(nextPhase, undefined, intervalConfig.phase === 'break');
        }}
        onStopIntervalCycle={() => {
          if (bgSoundStopRef.current) {
            bgSoundStopRef.current();
            bgSoundStopRef.current = null;
          }
          setIntervalConfig((prev) => ({
            ...prev,
            enabled: false,
            phase: 'idle',
            phaseStartedAt: undefined,
            phaseEndsAt: undefined,
          }));
          showToast(
            lang === 'vi' ? 'Đã dừng chu kỳ nhắc nghỉ định kỳ.' : 'Stopped interval break cycle.'
          );
        }}
        onPreviewIntervalAlarm={() => {
          setRingingInterval({
            finishedPhase: 'work',
            workMinutes: intervalConfig.workMinutes,
            breakMinutes: intervalConfig.breakMinutes,
            label: intervalConfig.label,
            triggeredAt: Date.now(),
          });
        }}
        onTestBackgroundBreak={async () => {
          unlockAlarmAudio();
          let perm = notifPermission;
          if (perm !== 'granted') {
            perm = await requestNotificationPermission();
            setNotifPermission(perm);
          }
          if (perm !== 'granted') {
            showToast(
              lang === 'vi'
                ? 'Hãy bấm Cho phép quyền thông báo trước khi test báo ngoài app!'
                : 'Please allow notifications first to test out-of-app alerts!',
              { tone: 'warning' }
            );
            return;
          }
          await scheduleBackgroundBreakTest(intervalConfig, notifSettings, lang, 10);
          showToast(
            lang === 'vi'
              ? 'Đã hẹn test sau 10 giây — hãy thoát ra app khác hoặc khóa màn hình ngay để kiểm tra!'
              : 'Test scheduled in 10s — switch to another app or lock screen now!'
          );
        }}
        onClose={() => setNotifModalOpen(false)}
        onRequestPermission={handleRequestNotifications}
        onChangeSettings={(next) => {
          setNotifSettings(next);
          saveNotifSettings(next);
          hapticLight();
        }}
        onApplyCustomRingtone={(meta) => {
          const next: NotificationSettings = {
            ...notifSettings,
            soundEnabled: true,
            ringtoneMode: 'custom',
            customRingtone: meta,
          };
          setNotifSettings(next);
          saveNotifSettings(next);
          showToast(
            lang === 'vi'
              ? `Đã đặt chuông báo thức: ${meta.name}`
              : `Alarm ringtone set: ${meta.name}`
          );
        }}
        onResetRingtoneToBuiltin={() => {
          const next: NotificationSettings = {
            ...notifSettings,
            ringtoneMode: 'builtin',
            customRingtone: undefined,
          };
          setNotifSettings(next);
          saveNotifSettings(next);
          showToast(
            lang === 'vi'
              ? 'Đã quay về nhạc chuông Crystal Chime mặc định.'
              : 'Restored default Crystal Chime ringtone.'
          );
        }}
        onTestNotification={async () => {
          let perm = notifPermission;
          if (perm !== 'granted') {
            perm = await requestNotificationPermission();
            setNotifPermission(perm);
          }
          if (perm !== 'granted') {
            showToast(
              lang === 'vi'
                ? 'Hãy cấp quyền thông báo trước khi thử chuông.'
                : 'Please allow notifications before testing.',
              { tone: 'warning' }
            );
            return;
          }
          await sendTestAlarmNotification(notifSettings, lang);
          showToast(
            isNativeApp()
              ? lang === 'vi'
                ? 'Đã hẹn thông báo thử sau 3.5 giây — khóa màn hình iPhone để nghe chuông!'
                : 'Test iPhone alarm scheduled in 3.5s — lock your screen to preview!'
              : lang === 'vi'
                ? 'Đã gửi thông báo thử!'
                : 'Test notification sent!'
          );
        }}
        onPreviewAlarmOverlay={() => {
          const sample =
            dayTasksAll.find((x) => !x.done) ??
            dayTasksAll[0] ?? {
              id: 'preview-alarm',
              date: selectedDate,
              time: liveClock,
              title:
                lang === 'vi'
                  ? 'Kiểm tra báo thức lịch trình ToDoList'
                  : 'ToDoList Schedule Alarm Preview',
              notes:
                lang === 'vi'
                  ? 'Khi đến mốc giờ thực tế, iPhone sẽ reo đúng đoạn nhạc chuông bạn đã cắt.'
                  : 'At scheduled task time, iPhone rings your trimmed alarm clip.',
              category: 'deepwork',
              priority: 'high',
              durationMin: 45,
              done: false,
              subtasks: [],
            };
          setRingingAlarm({ task: sample, triggeredAt: Date.now() });
        }}
      />

      <AlarmRingingOverlay
        ringing={ringingAlarm}
        settings={notifSettings}
        lang={lang}
        onComplete={(task) => {
          if (!task.done && task.id !== 'preview-alarm') {
            handleToggleTaskDone(task);
          } else {
            hapticSuccess();
          }
          setRingingAlarm(null);
        }}
        onSnooze={(task, mins) => {
          scheduleSnoozeAlarm(task, mins, notifSettings, lang);
          hapticLight();
          setRingingAlarm(null);
          showToast(
            lang === 'vi'
              ? `Đã báo lại sau ${mins} phút: ${task.title}`
              : `Snoozed ${mins}m: ${task.title}`
          );
        }}
        onDismiss={() => setRingingAlarm(null)}
      />

      <IntervalAlarmRingingOverlay
        ringing={ringingInterval}
        settings={notifSettings}
        lang={lang}
        onStartNextPhase={(finishedPhase) => {
          const nextPhase = finishedPhase === 'work' ? 'break' : 'work';
          startIntervalPhase(nextPhase, undefined, finishedPhase === 'break');
          hapticSuccess();
          setRingingInterval(null);
          showToast(
            nextPhase === 'break'
              ? lang === 'vi'
                ? `Đứng dậy nghỉ ${intervalConfig.breakMinutes} phút nhé! Hết giờ sẽ báo ngồi tiếp.`
                : `Enjoy your ${intervalConfig.breakMinutes}m break!`
              : lang === 'vi'
                ? `Bắt đầu vòng mới ${intervalConfig.workMinutes} phút!`
                : `Started next ${intervalConfig.workMinutes}m cycle!`
          );
        }}
        onExtendMinutes={(mins) => {
          const phase = ringingInterval?.finishedPhase ?? 'work';
          startIntervalPhase(phase, mins);
          hapticLight();
          setRingingInterval(null);
          showToast(
            lang === 'vi'
              ? `Đã gia hạn thêm +${mins} phút.`
              : `Extended by +${mins} minutes.`
          );
        }}
        onStopLoop={() => {
          setIntervalConfig((prev) => ({
            ...prev,
            enabled: false,
            phase: 'idle',
            phaseStartedAt: undefined,
            phaseEndsAt: undefined,
          }));
          setRingingInterval(null);
          showToast(
            lang === 'vi' ? 'Đã tắt chu kỳ nhắc nghỉ.' : 'Interval break cycle stopped.'
          );
        }}
      />

      <UndoToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
