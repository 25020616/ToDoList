import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlarmClock,
  Bell,
  BellOff,
  BellRing,
  Check,
  Download,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Lang, NotificationSettings, RingingAlarm, TaskItem } from '../types';
import { CATEGORY_META } from '../i18n';
import { formatDuration, formatTimeDisplay } from '../utils/dateUtils';
import {
  isNativeApp,
  startInAppAlarmSound,
  type PermissionState,
} from '../utils/notifications';
import { hapticAlarm } from '../utils/haptics';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';

export const IPA_RELEASE_URL = 'https://github.com/25020616/ToDoList/releases/latest';

/* ============================================================================
   1. Notification & Alarm Control Center Modal
   ============================================================================ */
interface NotificationCenterModalProps {
  open: boolean;
  lang: Lang;
  settings: NotificationSettings;
  permission: PermissionState;
  scheduledCount: number;
  onClose: () => void;
  onRequestPermission: () => Promise<void>;
  onChangeSettings: (next: NotificationSettings) => void;
  onTestNotification: () => Promise<void>;
  onPreviewAlarmOverlay: () => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  open,
  lang,
  settings,
  permission,
  scheduledCount,
  onClose,
  onRequestPermission,
  onChangeSettings,
  onTestNotification,
  onPreviewAlarmOverlay,
}) => {
  const native = isNativeApp();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(5, 10, 24, 0.72)', backdropFilter: 'blur(12px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.24, ease: KURATO_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="bento w-full max-w-lg p-5 md:p-6 space-y-4 max-h-[88dvh] overflow-y-auto thin-scroll"
            style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-lg)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                >
                  <AlarmClock className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold tracking-tight">
                    {lang === 'vi' ? 'Báo thức & Thông báo lịch trình' : 'Schedule Alarms & Notifications'}
                  </h2>
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                    {native
                      ? lang === 'vi'
                        ? `Đang chạy app iPhone · đã hẹn ${scheduledCount} thông báo hệ thống`
                        : `iPhone native mode · ${scheduledCount} system alerts scheduled`
                      : lang === 'vi'
                        ? 'Nhắc đúng giờ kèm chuông báo thức trên web & iPhone (.IPA)'
                        : 'On-time alarm alerts on web & native iPhone (.IPA)'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--subtle)]"
                style={{ color: 'var(--muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Permission Status & Master Enable Card */}
            <div
              className="rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                background:
                  settings.enabled && permission === 'granted'
                    ? 'var(--emerald-bg)'
                    : 'var(--subtle)',
                borderColor:
                  settings.enabled && permission === 'granted'
                    ? 'rgba(74, 222, 128, 0.34)'
                    : 'var(--line)',
              }}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  {settings.enabled && permission === 'granted' ? (
                    <>
                      <BellRing className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
                      <span style={{ color: 'var(--emerald)' }}>
                        {lang === 'vi' ? 'Báo thức lịch trình đang BẬT' : 'Schedule alarms ACTIVE'}
                      </span>
                    </>
                  ) : permission === 'denied' ? (
                    <>
                      <BellOff className="w-4 h-4" style={{ color: 'var(--rose)' }} />
                      <span style={{ color: 'var(--rose)' }}>
                        {lang === 'vi'
                          ? 'Quyền thông báo đang bị chặn'
                          : 'Notifications are blocked'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" style={{ color: 'var(--amber)' }} />
                      <span>
                        {lang === 'vi'
                          ? 'Chưa bật quyền thông báo'
                          : 'Notifications not enabled yet'}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  {permission === 'denied'
                    ? lang === 'vi'
                      ? 'Vào Cài đặt iPhone → Thông báo → ToDoList để bật lại.'
                      : 'Open iPhone Settings → Notifications → ToDoList to allow alerts.'
                    : lang === 'vi'
                      ? 'Tự động hẹn báo thức cho mọi lịch trình chưa xong, kể cả khi khóa màn hình.'
                      : 'Automatically schedules native alarms for every upcoming task, even when locked.'}
                </p>
              </div>

              {permission !== 'granted' ? (
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="btn btn-primary !text-xs !rounded-full shrink-0"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  {lang === 'vi' ? 'Cấp quyền ngay' : 'Allow alerts'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, enabled: !settings.enabled })
                  }
                  className="btn btn-secondary !text-xs !rounded-full shrink-0"
                >
                  {settings.enabled
                    ? lang === 'vi'
                      ? 'Tạm tắt'
                      : 'Pause'
                    : lang === 'vi'
                      ? 'Bật lại'
                      : 'Resume'}
                </button>
              )}
            </div>

            {/* Alarm Mode Selector */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold block">
                {lang === 'vi' ? 'Kiểu reo báo thức khi đến mốc giờ' : 'Alarm style at scheduled time'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'burst',
                      titleVi: 'Báo thức liên hồi (Khuyên dùng)',
                      titleEn: 'Alarm Burst (Recommended)',
                      descVi: 'Chuông 12s đúng giờ + nhắc lại ở phút +1 và +2 nếu chưa tắt',
                      descEn: '12s ringtone on time + follow-up rings at +1m & +2m',
                    },
                    {
                      id: 'chime',
                      titleVi: 'Chuông 1 lần',
                      titleEn: 'Single 12s Chime',
                      descVi: 'Reo 1 nhịp chuông dài 12 giây đúng mốc giờ lịch trình',
                      descEn: 'Single 12-second harmonic alarm banner at start time',
                    },
                  ] as const
                ).map((mode) => {
                  const active = settings.alarmMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, alarmMode: mode.id })}
                      className="text-left p-3 rounded-2xl border transition-all"
                      style={{
                        background: active ? 'var(--accent-tint)' : 'var(--subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--line)',
                      }}
                    >
                      <div className="text-xs font-extrabold" style={{ color: active ? 'var(--accent)' : 'var(--ink)' }}>
                        {lang === 'vi' ? mode.titleVi : mode.titleEn}
                      </div>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                        {lang === 'vi' ? mode.descVi : mode.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pre-Reminder Lead Time */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold">
                  {lang === 'vi' ? 'Nhắc trước giờ bắt đầu' : 'Pre-reminder heads-up'}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, soundEnabled: !settings.soundEnabled })
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border"
                  style={{
                    background: settings.soundEnabled ? 'var(--accent-tint)' : 'var(--subtle)',
                    borderColor: settings.soundEnabled ? 'var(--accent)' : 'var(--line)',
                    color: settings.soundEnabled ? 'var(--accent)' : 'var(--muted)',
                  }}
                >
                  {settings.soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  {settings.soundEnabled
                    ? lang === 'vi'
                      ? 'Âm chuông: Bật'
                      : 'Sound: On'
                    : lang === 'vi'
                      ? 'Âm chuông: Tắt'
                      : 'Sound: Off'}
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {([0, 5, 10, 15] as const).map((mins) => {
                  const active = settings.leadMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, leadMinutes: mins })}
                      className="py-2 rounded-xl text-xs font-bold border transition-all"
                      style={{
                        background: active ? 'var(--pill-active-bg)' : 'var(--subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--line)',
                        color: active ? 'var(--pill-active-ink)' : 'var(--muted)',
                      }}
                    >
                      {mins === 0
                        ? lang === 'vi'
                          ? 'Đúng giờ'
                          : 'On time'
                        : lang === 'vi'
                          ? `Trước ${mins}p`
                          : `${mins}m early`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Test Alarm Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onTestNotification}
                className="btn btn-primary flex-1 !text-xs"
              >
                <BellRing className="w-4 h-4" />
                {native
                  ? lang === 'vi'
                    ? 'Thử thông báo iPhone (sau 3.5 giây)'
                    : 'Test iPhone alert (in 3.5s)'
                  : lang === 'vi'
                    ? 'Gửi thông báo thử ngay'
                    : 'Send test notification'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreviewAlarmOverlay();
                }}
                className="btn btn-secondary !text-xs"
              >
                <AlarmClock className="w-4 h-4" />
                {lang === 'vi' ? 'Thử màn hình reo chuông' : 'Preview alarm screen'}
              </button>
            </div>

            {/* Download iPhone .IPA Banner (shown on web so user can grab .IPA directly!) */}
            {!native && (
              <div
                className="rounded-2xl p-4 border space-y-2.5"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(35, 62, 111, 0.36), rgba(18, 26, 42, 0.72))',
                  borderColor: 'rgba(169, 200, 255, 0.3)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                    >
                      <Smartphone className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-xs font-extrabold">
                        {lang === 'vi' ? 'Phiên bản iPhone (.IPA) — Full 100% tính năng' : 'iPhone App (.IPA) — 100% Full Features'}
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                        {lang === 'vi'
                          ? 'Cài trực tiếp bằng SideStore / AltStore / Sideloadly / TrollStore. Có thông báo màn hình khóa + chuông báo thức 12s + rung Haptics.'
                          : 'Sideload via SideStore / AltStore / Sideloadly / TrollStore. Includes native lock-screen alarms, 12s chime & Haptics.'}
                      </p>
                    </div>
                  </div>
                </div>
                <a
                  href={IPA_RELEASE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary !w-full !text-xs !rounded-xl"
                >
                  <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  {lang === 'vi' ? 'Tải file ToDoList-iOS.ipa (GitHub Releases)' : 'Download ToDoList-iOS.ipa (GitHub Releases)'}
                </a>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================================
   2. Full-Screen Glass Foreground Alarm Ringing Overlay
   ============================================================================ */
interface AlarmRingingOverlayProps {
  ringing: RingingAlarm | null;
  soundEnabled: boolean;
  lang: Lang;
  onComplete: (task: TaskItem) => void;
  onSnooze: (task: TaskItem, minutes: number) => void;
  onDismiss: () => void;
}

export const AlarmRingingOverlay: React.FC<AlarmRingingOverlayProps> = ({
  ringing,
  soundEnabled,
  lang,
  onComplete,
  onSnooze,
  onDismiss,
}) => {
  useEffect(() => {
    if (!ringing) return;
    hapticAlarm();
    const hapticLoop = window.setInterval(() => hapticAlarm(), 2600);
    const stopSound = soundEnabled ? startInAppAlarmSound() : () => {};
    return () => {
      window.clearInterval(hapticLoop);
      stopSound();
    };
  }, [ringing, soundEnabled]);

  return (
    <AnimatePresence>
      {ringing && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-5"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(65, 110, 210, 0.36), rgba(6, 10, 22, 0.92) 72%)',
            backdropFilter: 'blur(20px)',
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={KURATO_SPRING}
            className="bento w-full max-w-md p-6 md:p-7 text-center space-y-5 relative overflow-hidden"
            style={{
              borderColor: 'rgba(169, 200, 255, 0.42)',
              boxShadow: '0 24px 80px rgba(2, 6, 18, 0.72)',
            }}
          >
            {/* Animated Pulsing Alarm Emblem */}
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <motion.span
                animate={{ scale: [1, 1.55, 1.75], opacity: [0.55, 0.2, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full"
                style={{ border: '2px solid #a9c8ff' }}
              />
              <motion.span
                animate={{ scale: [1, 1.35, 1.55], opacity: [0.65, 0.25, 0] }}
                transition={{ duration: 1.8, delay: 0.45, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full"
                style={{ border: '2px solid #7498f4' }}
              />
              <motion.div
                animate={{ rotate: [-10, 10, -8, 8, 0] }}
                transition={{ duration: 0.75, repeat: Infinity, repeatDelay: 0.6 }}
                className="w-16 h-16 rounded-full flex items-center justify-center relative z-10"
                style={{
                  background: 'linear-gradient(135deg, #b8d3ff, #7498f4)',
                  color: '#0b1730',
                  boxShadow: '0 8px 28px rgba(116, 152, 244, 0.45)',
                }}
              >
                <AlarmClock className="w-8 h-8" strokeWidth={2.4} />
              </motion.div>
            </div>

            {/* Time & Task Info */}
            <div className="space-y-1.5">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  background: CATEGORY_META[ringing.task.category].bg,
                  color: CATEGORY_META[ringing.task.category].color,
                }}
              >
                {lang === 'vi'
                  ? CATEGORY_META[ringing.task.category].labelVi
                  : CATEGORY_META[ringing.task.category].labelEn}{' '}
                · {formatDuration(ringing.task.durationMin, lang)}
              </span>

              <div className="text-4xl font-mono font-extrabold tracking-tight pt-1">
                {formatTimeDisplay(ringing.task.time, lang)}
              </div>

              <h2 className="text-xl font-extrabold leading-snug">{ringing.task.title}</h2>
              {ringing.task.notes && (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {ringing.task.notes}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => onComplete(ringing.task)}
                className="btn btn-primary w-full !min-h-[46px] !rounded-2xl !text-sm"
              >
                <Check className="w-4 h-4" strokeWidth={3} />
                {lang === 'vi' ? 'Hoàn thành ngay' : 'Mark Complete'}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSnooze(ringing.task, 5)}
                  className="btn btn-secondary !min-h-[42px] !rounded-2xl !text-xs"
                >
                  <AlarmClock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  {lang === 'vi' ? 'Báo lại +5 phút' : 'Snooze +5m'}
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="btn btn-subtle !min-h-[42px] !rounded-2xl !text-xs"
                >
                  <X className="w-4 h-4" />
                  {lang === 'vi' ? 'Tắt chuông' : 'Dismiss'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
