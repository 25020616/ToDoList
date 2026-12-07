import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlarmClock,
  Bell,
  BellOff,
  BellRing,
  Check,
  ChevronRight,
  Coffee,
  Disc3,
  Download,
  ExternalLink,
  Loader2,
  Music2,
  RefreshCw,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CustomRingtoneMeta,
  IntervalAlarmConfig,
  Lang,
  NotificationSettings,
  RingingAlarm,
  TaskItem,
} from '../types';
import { CATEGORY_META } from '../i18n';
import { formatDuration, formatTimeDisplay } from '../utils/dateUtils';
import {
  isNativeApp,
  startInAppAlarmSound,
  type PermissionState,
} from '../utils/notifications';
import { formatSecToMmSs } from '../utils/ringtoneEngine';
import {
  checkForOtaUpdate,
  downloadAndApplyOtaUpdate,
  getCurrentSemver,
  type OtaManifest,
} from '../utils/otaUpdater';
import { hapticAlarm } from '../utils/haptics';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';
import { RingtoneStudio } from './RingtoneStudio';
import { IntervalAlarmPanel } from './IntervalAlarmPanel';

export type NotifModalTab = 'alarms' | 'interval' | 'ringtone';

export const IPA_RELEASE_URL = 'https://github.com/25020616/ToDoList/releases/latest';

/* ============================================================================
   1. Notification, Alarm & Spotify Ringtone Control Center Modal
   ============================================================================ */
interface NotificationCenterModalProps {
  open: boolean;
  initialTab?: NotifModalTab;
  lang: Lang;
  settings: NotificationSettings;
  permission: PermissionState;
  scheduledCount: number;
  scheduledIntervalCount: number;
  intervalConfig: IntervalAlarmConfig;
  intervalRemainingSec: number;
  onUpdateIntervalConfig: (patch: Partial<IntervalAlarmConfig>) => void;
  onStartIntervalCycle: () => void;
  onSwitchIntervalPhase: () => void;
  onStopIntervalCycle: () => void;
  onPreviewIntervalAlarm: () => void;
  onTestBackgroundBreak: () => Promise<void>;
  onClose: () => void;
  onRequestPermission: () => Promise<void>;
  onChangeSettings: (next: NotificationSettings) => void;
  onApplyCustomRingtone: (meta: CustomRingtoneMeta) => void;
  onResetRingtoneToBuiltin: () => void;
  onTestNotification: () => Promise<void>;
  onPreviewAlarmOverlay: () => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  open,
  initialTab = 'alarms',
  lang,
  settings,
  permission,
  scheduledCount,
  scheduledIntervalCount,
  intervalConfig,
  intervalRemainingSec,
  onUpdateIntervalConfig,
  onStartIntervalCycle,
  onSwitchIntervalPhase,
  onStopIntervalCycle,
  onPreviewIntervalAlarm,
  onTestBackgroundBreak,
  onClose,
  onRequestPermission,
  onChangeSettings,
  onApplyCustomRingtone,
  onResetRingtoneToBuiltin,
  onTestNotification,
  onPreviewAlarmOverlay,
}) => {
  const native = isNativeApp();
  const [modalTab, setModalTab] = useState<NotifModalTab>(initialTab);
  const [otaState, setOtaState] = useState<'idle' | 'checking' | 'available' | 'latest' | 'updating' | 'error'>('idle');
  const [otaManifest, setOtaManifest] = useState<OtaManifest | null>(null);
  const [otaProgress, setOtaProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });

  useEffect(() => {
    if (open) setModalTab(initialTab);
  }, [open, initialTab]);

  const handleCheckOta = async () => {
    setOtaState('checking');
    try {
      const res = await checkForOtaUpdate();
      if (res.hasUpdate && res.remoteManifest) {
        setOtaManifest(res.remoteManifest);
        setOtaState('available');
      } else {
        setOtaState('latest');
      }
    } catch {
      setOtaState('error');
    }
  };

  const handleApplyOta = async () => {
    if (!otaManifest) return;
    setOtaState('updating');
    try {
      await downloadAndApplyOtaUpdate(otaManifest, (done, total) => {
        setOtaProgress({ done, total });
      });
    } catch {
      setOtaState('error');
    }
  };

  const activeCustom =
    settings.ringtoneMode === 'custom' ? settings.customRingtone : undefined;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ background: 'rgba(5, 10, 24, 0.72)', backdropFilter: 'blur(12px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.24, ease: KURATO_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="bento w-full max-w-xl p-5 md:p-6 space-y-4 rounded-b-none sm:rounded-[20px] rounded-t-3xl max-h-[92dvh] overflow-y-auto thin-scroll"
            style={{
              borderColor: 'var(--line-strong)',
              boxShadow: 'var(--shadow-lg)',
              paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto -mt-1 mb-1" style={{ background: 'var(--line-strong)' }} />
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
                    {lang === 'vi'
                      ? 'Báo thức, Thông báo & Nhạc Spotify'
                      : 'Alarms, Alerts & Spotify Ringtone'}
                  </h2>
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                    {native
                      ? lang === 'vi'
                        ? `Đang chạy app iPhone · đã hẹn ${scheduledCount} thông báo hệ thống`
                        : `iPhone native mode · ${scheduledCount} system alerts scheduled`
                      : lang === 'vi'
                        ? 'Cắt nhạc Spotify / file mp3 làm chuông báo thức trên web & iPhone (.IPA)'
                        : 'Trim Spotify / local tracks into custom alarms on web & iPhone (.IPA)'}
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

            {/* 3-Tab KURATO Sliding Switcher: Schedule Alarms | Interval Break Xm | Spotify Ringtone */}
            <div
              className="grid grid-cols-3 p-1 rounded-full border"
              style={{ background: 'var(--subtle)', borderColor: 'var(--line)' }}
            >
              {(
                [
                  {
                    id: 'alarms',
                    icon: BellRing,
                    label: lang === 'vi' ? 'Báo thức' : 'Alarms',
                  },
                  {
                    id: 'interval',
                    icon: Coffee,
                    label:
                      lang === 'vi'
                        ? `Nghỉ ${intervalConfig.workMinutes}p`
                        : `Every ${intervalConfig.workMinutes}m`,
                  },
                  {
                    id: 'ringtone',
                    icon: Music2,
                    label: lang === 'vi' ? 'Nhạc Spotify' : 'Ringtone',
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = modalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setModalTab(tab.id)}
                    className="relative isolate flex items-center justify-center gap-1 py-2 px-2 rounded-full text-[11px] sm:text-xs font-extrabold transition-colors whitespace-nowrap"
                    style={{ color: active ? 'var(--pill-active-ink)' : 'var(--muted)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="notif-modal-tab-pill"
                        transition={KURATO_SPRING}
                        className="absolute inset-0 -z-10 rounded-full"
                        style={{ background: 'var(--pill-active-bg)' }}
                      />
                    )}
                    <Icon
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color:
                          tab.id === 'ringtone' && active
                            ? '#4ade80'
                            : tab.id === 'interval' && (active || (intervalConfig.enabled && intervalConfig.phase !== 'idle'))
                              ? 'var(--emerald)'
                              : active
                                ? '#a9c8ff'
                                : undefined,
                      }}
                    />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {modalTab === 'ringtone' ? (
              <RingtoneStudio
                lang={lang}
                settings={settings}
                onApplyCustomRingtone={onApplyCustomRingtone}
                onResetToBuiltin={onResetRingtoneToBuiltin}
              />
            ) : modalTab === 'interval' ? (
              <IntervalAlarmPanel
                lang={lang}
                config={intervalConfig}
                remainingSec={intervalRemainingSec}
                permission={permission}
                scheduledIntervalCount={scheduledIntervalCount}
                onRequestPermission={onRequestPermission}
                onTestBackgroundAlert={onTestBackgroundBreak}
                onUpdateConfig={onUpdateIntervalConfig}
                onStartCycle={onStartIntervalCycle}
                onSwitchPhaseNow={onSwitchIntervalPhase}
                onStopCycle={onStopIntervalCycle}
                onPreviewBreakRing={() => {
                  onClose();
                  onPreviewIntervalAlarm();
                }}
              />
            ) : (
              <div className="space-y-4">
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
                            {lang === 'vi'
                              ? 'Báo thức lịch trình đang BẬT'
                              : 'Schedule alarms ACTIVE'}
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

                {/* Quick Shortcut to Interval Break Alarm */}
                <button
                  type="button"
                  onClick={() => setModalTab('interval')}
                  className="w-full rounded-2xl p-3.5 border flex items-center justify-between gap-3 text-left transition-colors hover:border-[var(--emerald)]"
                  style={{
                    background:
                      intervalConfig.enabled && intervalConfig.phase !== 'idle'
                        ? 'var(--emerald-bg)'
                        : 'var(--surface-raised)',
                    borderColor:
                      intervalConfig.enabled && intervalConfig.phase !== 'idle'
                        ? 'rgba(74, 222, 128, 0.4)'
                        : 'var(--line)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        background: 'var(--emerald-bg)',
                        color: 'var(--emerald)',
                      }}
                    >
                      <Coffee className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {lang === 'vi'
                          ? `Báo thức nhắc nghỉ mỗi ${intervalConfig.workMinutes} phút (nghỉ ${intervalConfig.breakMinutes}p)`
                          : `Sit-Stand break alarm every ${intervalConfig.workMinutes}m (${intervalConfig.breakMinutes}m rest)`}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                        {intervalConfig.enabled && intervalConfig.phase !== 'idle'
                          ? lang === 'vi'
                            ? `Đang chạy · chạm để chỉnh X phút hoặc tạm dừng`
                            : `Active · tap to adjust interval or pause`
                          : lang === 'vi'
                            ? 'Ngồi lâu báo thức đứng dậy 5p rồi ngồi tiếp · Nhấn để bật'
                            : 'Reminds you to stand up, rest & resume · Tap to start'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--muted)' }} />
                </button>

                {/* Quick Shortcut to Spotify Ringtone Studio */}
                <button
                  type="button"
                  onClick={() => setModalTab('ringtone')}
                  className="w-full rounded-2xl p-3.5 border flex items-center justify-between gap-3 text-left transition-colors hover:border-[var(--accent)]"
                  style={{
                    background: activeCustom
                      ? 'linear-gradient(135deg, rgba(29, 185, 84, 0.14), rgba(18, 26, 42, 0.6))'
                      : 'var(--surface-raised)',
                    borderColor: activeCustom ? 'rgba(29, 185, 84, 0.4)' : 'var(--line)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {activeCustom?.artworkUrl ? (
                      <img
                        src={activeCustom.artworkUrl}
                        alt={activeCustom.name}
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          background: 'rgba(29, 185, 84, 0.18)',
                          color: '#4ade80',
                        }}
                      >
                        <Music2 className="w-5 h-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {activeCustom
                          ? activeCustom.name
                          : lang === 'vi'
                            ? 'Đổi tiếng chuông từ Spotify / Cắt đoạn xx:xx - xx:xx'
                            : 'Custom Spotify Ringtone / Trim xx:xx - xx:xx'}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                        {activeCustom
                          ? `${activeCustom.artist} · ${formatSecToMmSs(activeCustom.startSec)} – ${formatSecToMmSs(activeCustom.endSec)}`
                          : lang === 'vi'
                            ? 'Hiện đang dùng: Crystal Chime 12s · Nhấn để chọn nhạc Spotify'
                            : 'Active: Crystal Chime 12s · Tap to pick & trim a track'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--muted)' }} />
                </button>

                {/* Alarm Mode Selector */}
                <div className="space-y-2">
                  <label className="text-xs font-extrabold block">
                    {lang === 'vi'
                      ? 'Kiểu reo báo thức khi đến mốc giờ'
                      : 'Alarm style at scheduled time'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'burst',
                          titleVi: 'Báo thức liên hồi (Khuyên dùng)',
                          titleEn: 'Alarm Burst (Recommended)',
                          descVi: 'Reo đúng giờ + nhắc lại ở phút +1 và +2 nếu chưa tắt',
                          descEn: 'Rings on time + follow-up alerts at +1m & +2m',
                        },
                        {
                          id: 'chime',
                          titleVi: 'Chuông 1 lần',
                          titleEn: 'Single Ring',
                          descVi: 'Reo 1 nhịp chuông đúng mốc giờ lịch trình',
                          descEn: 'Single alarm banner & ringtone at start time',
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
                          <div
                            className="text-xs font-extrabold"
                            style={{ color: active ? 'var(--accent)' : 'var(--ink)' }}
                          >
                            {lang === 'vi' ? mode.titleVi : mode.titleEn}
                          </div>
                          <p
                            className="text-[11px] mt-0.5 leading-snug"
                            style={{ color: 'var(--muted)' }}
                          >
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
                        onChangeSettings({
                          ...settings,
                          soundEnabled: !settings.soundEnabled,
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border"
                      style={{
                        background: settings.soundEnabled
                          ? 'var(--accent-tint)'
                          : 'var(--subtle)',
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

                {/* Live In-App OTA Updater Card (for native iPhone app — zero IPA reinstall!) */}
                {native && (
                  <div
                    className="rounded-2xl p-3.5 border space-y-2.5"
                    style={{
                      background: 'var(--surface-raised)',
                      borderColor:
                        otaState === 'available'
                          ? 'rgba(169, 200, 255, 0.45)'
                          : 'var(--line)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold flex items-center gap-1.5">
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${otaState === 'checking' || otaState === 'updating' ? 'animate-spin' : ''}`}
                            style={{ color: 'var(--accent)' }}
                          />
                          {lang === 'vi'
                            ? `Cập nhật trực tiếp OTA (v${getCurrentSemver()})`
                            : `Live OTA Updates (v${getCurrentSemver()})`}
                        </div>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                          {otaState === 'available' && otaManifest
                            ? lang === 'vi'
                              ? `Đã có bản mới (${otaManifest.appVersion})! Cập nhật thẳng vào app, không cần cài lại IPA.`
                              : `New version (${otaManifest.appVersion}) ready! Updates live without reinstalling IPA.`
                            : otaState === 'latest'
                              ? lang === 'vi'
                                ? 'App của bạn đang ở phiên bản mới nhất!'
                                : 'Your app is already up to date!'
                              : otaState === 'updating'
                                ? lang === 'vi'
                                  ? `Đang tải cập nhật (${otaProgress.done}/${otaProgress.total})...`
                                  : `Downloading update (${otaProgress.done}/${otaProgress.total})...`
                                : otaState === 'error'
                                  ? lang === 'vi'
                                    ? 'Không kiểm tra được mạng lúc này.'
                                    : 'Unable to reach update server.'
                                  : lang === 'vi'
                                    ? 'Tự cập nhật UI & tính năng mới thẳng vào app từ todolist.giahuydevtrai.online.'
                                    : 'Pulls UI & feature updates straight from todolist.giahuydevtrai.online.'}
                        </p>
                      </div>

                      {otaState === 'available' ? (
                        <button
                          type="button"
                          onClick={handleApplyOta}
                          className="btn btn-primary !text-xs !rounded-full shrink-0"
                        >
                          {lang === 'vi' ? 'Cập nhật ngay' : 'Update now'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={otaState === 'checking' || otaState === 'updating'}
                          onClick={handleCheckOta}
                          className="btn btn-secondary !text-xs !rounded-full shrink-0"
                        >
                          {otaState === 'checking' || otaState === 'updating' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          {lang === 'vi' ? 'Kiểm tra' : 'Check'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Download iPhone .IPA Banner (shown on web) */}
                {!native && (
                  <div
                    className="rounded-2xl p-4 border space-y-2.5"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(35, 62, 111, 0.36), rgba(18, 26, 42, 0.72))',
                      borderColor: 'rgba(169, 200, 255, 0.3)',
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                      >
                        <Smartphone className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-xs font-extrabold">
                          {lang === 'vi'
                            ? 'Phiên bản iPhone (.IPA) — Full 100% + Chuông Spotify'
                            : 'iPhone App (.IPA) — 100% Full + Spotify Ringtones'}
                        </div>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                          {lang === 'vi'
                            ? 'Cài trực tiếp bằng SideStore / AltStore / Sideloadly / TrollStore. Đoạn nhạc bạn cắt được tự ghi vào iOS Library/Sounds để reo cả khi khóa màn hình.'
                            : 'Sideload via SideStore / AltStore / Sideloadly / TrollStore. Trimmed clips write straight into iOS Library/Sounds for lock-screen playback.'}
                        </p>
                      </div>
                    </div>
                    <a
                      href={IPA_RELEASE_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary !w-full !text-xs !rounded-xl"
                    >
                      <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      {lang === 'vi'
                        ? 'Tải file ToDoList-iOS.ipa (GitHub Releases)'
                        : 'Download ToDoList-iOS.ipa (GitHub Releases)'}
                    </a>
                  </div>
                )}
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
  settings: NotificationSettings;
  lang: Lang;
  onComplete: (task: TaskItem) => void;
  onSnooze: (task: TaskItem, minutes: number) => void;
  onDismiss: () => void;
}

export const AlarmRingingOverlay: React.FC<AlarmRingingOverlayProps> = ({
  ringing,
  settings,
  lang,
  onComplete,
  onSnooze,
  onDismiss,
}) => {
  useEffect(() => {
    if (!ringing) return;
    hapticAlarm();
    const hapticLoop = window.setInterval(() => hapticAlarm(), 2600);
    const stopSound = settings.soundEnabled ? startInAppAlarmSound(settings) : () => {};
    return () => {
      window.clearInterval(hapticLoop);
      stopSound();
    };
  }, [ringing, settings]);

  const activeCustom =
    settings.ringtoneMode === 'custom' ? settings.customRingtone : undefined;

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
            {/* Animated Pulsing Alarm / Album Art Emblem */}
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <motion.span
                animate={{ scale: [1, 1.55, 1.75], opacity: [0.55, 0.2, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full"
                style={{
                  border: `2px solid ${activeCustom?.source === 'spotify' ? '#1DB954' : '#a9c8ff'}`,
                }}
              />
              <motion.span
                animate={{ scale: [1, 1.35, 1.55], opacity: [0.65, 0.25, 0] }}
                transition={{
                  duration: 1.8,
                  delay: 0.45,
                  repeat: Infinity,
                  ease: 'easeOut',
                }}
                className="absolute inset-0 rounded-full"
                style={{ border: '2px solid #7498f4' }}
              />

              {activeCustom?.artworkUrl ? (
                <img
                  src={activeCustom.artworkUrl}
                  alt={activeCustom.name}
                  className="w-16 h-16 rounded-full object-cover relative z-10 border-2 shadow-xl animate-[spin_10s_linear_infinite]"
                  style={{ borderColor: '#4ade80' }}
                />
              ) : (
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
              )}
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

              {/* Active Ringtone Now-Playing Pill */}
              {activeCustom && (
                <div className="pt-2 flex flex-col items-center gap-1.5">
                  <div
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold border"
                    style={{
                      background: 'rgba(29, 185, 84, 0.14)',
                      borderColor: 'rgba(29, 185, 84, 0.35)',
                      color: '#4ade80',
                    }}
                  >
                    <Disc3 className="w-3.5 h-3.5 animate-spin" />
                    <span className="truncate max-w-[200px]">{activeCustom.name}</span>
                    <span className="font-mono text-[10px] opacity-85">
                      {formatSecToMmSs(activeCustom.startSec)}–{formatSecToMmSs(activeCustom.endSec)}
                    </span>
                  </div>
                  {activeCustom.spotifyUrl && (
                    <a
                      href={activeCustom.spotifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                      style={{ color: '#4ade80' }}
                    >
                      {lang === 'vi' ? 'Mở bản full trên Spotify' : 'Open full track on Spotify'}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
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
