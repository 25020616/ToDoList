import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlarmClock,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Coffee,
  Laptop,
  Play,
  Repeat,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type {
  IntervalAlarmConfig,
  Lang,
  NotificationSettings,
  RingingIntervalAlarm,
} from '../types';
import { formatCountdownMmSs, isWithinActiveHours } from '../utils/intervalAlarm';
import {
  isNativeApp,
  startInAppAlarmSound,
  type PermissionState,
} from '../utils/notifications';
import { isIosSafariBrowserTab, unlockAlarmAudio } from '../utils/backgroundTimer';
import { hapticAlarm, hapticLight } from '../utils/haptics';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';

const WORK_PRESETS = [20, 30, 45, 50, 60, 90];
const BREAK_PRESETS = [3, 5, 10, 15];

const LABEL_SUGGESTIONS_VI = [
  'Đứng dậy đi lại, giãn cơ & uống nước',
  'Nhìn xa 6m trong 20s để nghỉ mắt (20-20-20)',
  'Vươn vai, đi bộ quanh phòng 5 phút',
];

const LABEL_SUGGESTIONS_EN = [
  'Stand up, stretch & drink water',
  '20-20-20 eye rest — look away from screen',
  'Walk around & loosen shoulders for 5 min',
];

/* ============================================================================
   1. Interval Break Alarm Settings & Live Controller Panel (inside Alarm Modal)
   ============================================================================ */
interface IntervalAlarmPanelProps {
  lang: Lang;
  config: IntervalAlarmConfig;
  remainingSec: number;
  permission: PermissionState;
  scheduledIntervalCount: number;
  onRequestPermission: () => Promise<void>;
  onTestBackgroundAlert: () => Promise<void>;
  onUpdateConfig: (patch: Partial<IntervalAlarmConfig>) => void;
  onStartCycle: () => void;
  onSwitchPhaseNow: () => void;
  onStopCycle: () => void;
  onPreviewBreakRing: () => void;
}

export const IntervalAlarmPanel: React.FC<IntervalAlarmPanelProps> = ({
  lang,
  config,
  remainingSec,
  permission,
  scheduledIntervalCount,
  onRequestPermission,
  onTestBackgroundAlert,
  onUpdateConfig,
  onStartCycle,
  onSwitchPhaseNow,
  onStopCycle,
  onPreviewBreakRing,
}) => {
  const [workDraft, setWorkDraft] = useState(String(config.workMinutes));
  const [breakDraft, setBreakDraft] = useState(String(config.breakMinutes));
  const [testCountdown, setTestCountdown] = useState<number>(0);

  useEffect(() => {
    setWorkDraft(String(config.workMinutes));
  }, [config.workMinutes]);

  useEffect(() => {
    setBreakDraft(String(config.breakMinutes));
  }, [config.breakMinutes]);

  useEffect(() => {
    if (testCountdown <= 0) return;
    const t = window.setTimeout(() => setTestCountdown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [testCountdown]);

  const native = isNativeApp();
  const iosSafariTab = !native && isIosSafariBrowserTab();
  const isRunning = config.enabled && config.phase !== 'idle';
  const isBreak = config.phase === 'break';
  const totalPhaseSec = (isBreak ? config.breakMinutes : config.workMinutes) * 60;
  const progressPct = isRunning
    ? Math.min(100, Math.max(0, ((totalPhaseSec - remainingSec) / Math.max(1, totalPhaseSec)) * 100))
    : 0;
  const nextTriggerDate = new Date(
    isRunning && config.phaseEndsAt
      ? config.phaseEndsAt
      : Date.now() + Math.max(1, config.workMinutes) * 60 * 1000
  );
  const blockedByQuietHours =
    config.activeHoursOnly &&
    !isWithinActiveHours(
      nextTriggerDate,
      config.activeHoursOnly,
      config.activeStartHour,
      config.activeEndHour
    );

  const suggestions = lang === 'vi' ? LABEL_SUGGESTIONS_VI : LABEL_SUGGESTIONS_EN;

  return (
    <div className="space-y-4">
      {/* Live Status & Big Countdown Card */}
      <div
        className="rounded-2xl p-4 border space-y-3"
        style={{
          background: isRunning
            ? isBreak
              ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(18, 26, 42, 0.78))'
              : 'linear-gradient(135deg, rgba(59, 130, 246, 0.18), rgba(18, 26, 42, 0.82))'
            : 'var(--subtle)',
          borderColor: isRunning
            ? isBreak
              ? 'rgba(74, 222, 128, 0.4)'
              : 'rgba(169, 200, 255, 0.4)'
            : 'var(--line)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: isRunning
                  ? isBreak
                    ? 'var(--emerald-bg)'
                    : 'var(--accent-tint)'
                  : 'var(--surface)',
                color: isRunning
                  ? isBreak
                    ? 'var(--emerald)'
                    : 'var(--accent)'
                  : 'var(--muted)',
              }}
            >
              {isBreak ? <Coffee className="w-5 h-5" /> : <Laptop className="w-5 h-5" />}
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{
                    color: isRunning
                      ? isBreak
                        ? 'var(--emerald)'
                        : 'var(--accent)'
                      : 'var(--muted)',
                  }}
                >
                  {isRunning
                    ? isBreak
                      ? lang === 'vi'
                        ? 'Đang đứng dậy nghỉ ngơi'
                        : 'Break time — stand & stretch'
                      : lang === 'vi'
                        ? 'Đang ngồi tập trung'
                        : 'Focus session running'
                    : lang === 'vi'
                      ? 'Nhắc nghỉ định kỳ đang tắt'
                      : 'Interval break alarm idle'}
                </span>
                {config.cyclesCompleted > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                    style={{ background: 'var(--surface)', color: 'var(--accent)' }}
                  >
                    {lang === 'vi'
                      ? `${config.cyclesCompleted} vòng`
                      : `${config.cyclesCompleted} cycles`}
                  </span>
                )}
              </div>

              <div className="text-2xl font-mono font-extrabold tracking-tight leading-tight mt-0.5">
                {isRunning
                  ? formatCountdownMmSs(remainingSec)
                  : `${config.workMinutes}${lang === 'vi' ? 'p' : 'm'} → ${config.breakMinutes}${lang === 'vi' ? 'p' : 'm'}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isRunning ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    onSwitchPhaseNow();
                  }}
                  className="btn btn-secondary !min-h-[34px] !px-2.5 !text-[11px] !rounded-full"
                  title={
                    isBreak
                      ? lang === 'vi'
                        ? 'Quay lại ngồi tiếp ngay'
                        : 'Resume work now'
                      : lang === 'vi'
                        ? 'Đứng dậy nghỉ ngay'
                        : 'Start break now'
                  }
                >
                  {isBreak ? (
                    <>
                      <Laptop className="w-3.5 h-3.5" />
                      {lang === 'vi' ? 'Ngồi tiếp' : 'Work'}
                    </>
                  ) : (
                    <>
                      <Coffee className="w-3.5 h-3.5" />
                      {lang === 'vi' ? 'Nghỉ ngay' : 'Break'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    onStopCycle();
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center border hover:bg-[var(--rose-bg)]"
                  style={{ borderColor: 'var(--line-strong)', color: 'var(--rose)' }}
                  title={lang === 'vi' ? 'Dừng chu kỳ' : 'Stop cycle'}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onStartCycle();
                }}
                className="btn btn-primary !text-xs !rounded-full"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {lang === 'vi' ? 'Bắt đầu ngay' : 'Start cycle'}
              </button>
            )}
          </div>
        </div>

        {isRunning && (
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface)' }}>
            <motion.div
              className="h-full rounded-full"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.4, ease: KURATO_EASE }}
              style={{
                background: isBreak
                  ? 'linear-gradient(90deg, #34d399, #4ade80)'
                  : 'linear-gradient(90deg, #7498f4, #a9c8ff)',
              }}
            />
          </div>
        )}
      </div>

      {/* Out-of-app Background Notification Health Banner */}
      {permission !== 'granted' ? (
        <div
          className="rounded-2xl p-3 border flex items-center justify-between gap-2.5 flex-wrap"
          style={{
            background: permission === 'denied' ? 'var(--rose-bg)' : 'var(--amber-bg)',
            borderColor: permission === 'denied' ? 'rgba(251, 113, 133, 0.35)' : 'rgba(251, 191, 36, 0.35)',
          }}
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: permission === 'denied' ? 'var(--rose)' : 'var(--amber)' }}
            />
            <div className="text-[11px] leading-snug">
              <div className="font-extrabold">
                {permission === 'denied'
                  ? lang === 'vi'
                    ? 'Quyền thông báo đang bị chặn — thoát app sẽ không hiện thông báo!'
                    : 'Notifications blocked — out-of-app alerts cannot appear!'
                  : lang === 'vi'
                    ? 'Cần bật quyền thông báo để kêu kể cả khi bạn đang ở app khác'
                    : 'Enable notifications so break alerts fire while in other apps'}
              </div>
              <p className="mt-0.5 opacity-85" style={{ color: 'var(--ink)' }}>
                {permission === 'denied'
                  ? native
                    ? lang === 'vi'
                      ? 'Vào Cài đặt iPhone → ToDoList → Thông báo → bật Cho phép & Kiểu biểu ngữ: Liên tục.'
                      : 'Open iPhone Settings → ToDoList → Notifications → Allow & set Banner Style: Persistent.'
                    : lang === 'vi'
                      ? 'Bấm biểu tượng ổ khóa trên thanh địa chỉ trình duyệt → Thông báo → Cho phép rồi tải lại.'
                      : 'Click the lock icon in your browser address bar → Notifications → Allow.'
                  : iosSafariTab
                    ? lang === 'vi'
                      ? 'Mẹo iPhone: Safari web tự dừng khi thoát app. Hãy cài file .IPA hoặc Thêm vào MH chính để chạy ngầm chuẩn.'
                      : 'iPhone tip: Safari tabs pause in background. Use the .IPA app or Add to Home Screen.'
                    : lang === 'vi'
                      ? 'Bật 1 lần là tự chạy ngầm bằng Web Worker / iOS Notification Center.'
                      : 'Enable once for background Web Worker / iOS Notification Center delivery.'}
              </p>
            </div>
          </div>
          {permission !== 'denied' && (
            <button
              type="button"
              onClick={() => {
                unlockAlarmAudio();
                onRequestPermission();
              }}
              className="btn btn-primary !min-h-[32px] !px-3 !text-[11px] !rounded-full shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" />
              {lang === 'vi' ? 'Bật thông báo ngay' : 'Allow alerts'}
            </button>
          )}
        </div>
      ) : (
        <div
          className="rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 flex-wrap"
          style={{
            background: 'rgba(16, 185, 129, 0.08)',
            borderColor: 'rgba(74, 222, 128, 0.28)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--emerald)' }} />
            <span className="text-[11px] font-bold" style={{ color: 'var(--ink)' }}>
              {native
                ? isRunning
                  ? lang === 'vi'
                    ? `Chạy ngầm iOS: đã hẹn ${Math.max(1, scheduledIntervalCount)} thông báo (kể cả khi thoát app / ở app khác)`
                    : `iOS background armed: ${Math.max(1, scheduledIntervalCount)} alerts scheduled even outside app`
                  : lang === 'vi'
                    ? 'Quyền thông báo iOS đã sẵn sàng — bấm Bắt đầu để hẹn lịch chạy ngầm'
                    : 'iOS notifications ready — start cycle to arm out-of-app alerts'
                : lang === 'vi'
                  ? 'Chạy ngầm Web Worker + Thông báo hệ thống sẵn sàng (báo kể cả khi ở app khác)'
                  : 'Background Web Worker + persistent OS notifications armed across apps'}
            </span>
          </div>
        </div>
      )}

      {/* Quiet hours warning if active right now */}
      {blockedByQuietHours && (
        <div
          className="rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 flex-wrap"
          style={{
            background: 'var(--amber-bg)',
            borderColor: 'rgba(251, 191, 36, 0.35)',
          }}
        >
          <span className="text-[11px] font-bold" style={{ color: 'var(--ink)' }}>
            {lang === 'vi'
              ? `Đang nằm ngoài khung giờ hoạt động (${String(config.activeStartHour).padStart(2, '0')}:00–${String(config.activeEndHour).padStart(2, '0')}:00) nên lần báo tới sẽ bị tắt tiếng!`
              : `Next alert falls outside active hours (${String(config.activeStartHour).padStart(2, '0')}:00–${String(config.activeEndHour).padStart(2, '0')}:00) and will be muted!`}
          </span>
          <button
            type="button"
            onClick={() => onUpdateConfig({ activeHoursOnly: false })}
            className="btn btn-secondary !min-h-[28px] !px-2.5 !text-[11px] !rounded-full shrink-0"
          >
            {lang === 'vi' ? 'Bật báo 24/7 ngay' : 'Allow 24/7'}
          </button>
        </div>
      )}

      {/* X Minutes Work / Sit Setting */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-extrabold">
            {lang === 'vi'
              ? 'Cứ mỗi X phút sẽ báo thức đứng dậy'
              : 'Alert to stand up every X minutes'}
          </label>
          <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--accent)' }}>
            {config.workMinutes} {lang === 'vi' ? 'phút' : 'min'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {WORK_PRESETS.map((m) => {
            const active = config.workMinutes === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  hapticLight();
                  onUpdateConfig({ workMinutes: m });
                }}
                className="px-2.5 py-1.5 rounded-xl font-mono text-xs font-bold border transition-all"
                style={{
                  background: active ? 'var(--pill-active-bg)' : 'var(--subtle)',
                  borderColor: active ? 'var(--accent)' : 'var(--line)',
                  color: active ? 'var(--pill-active-ink)' : 'var(--muted)',
                }}
              >
                {m}{lang === 'vi' ? 'p' : 'm'}
              </button>
            );
          })}

          <label
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border"
            style={{
              background: !WORK_PRESETS.includes(config.workMinutes)
                ? 'var(--accent-tint)'
                : 'var(--surface-raised)',
              borderColor: !WORK_PRESETS.includes(config.workMinutes)
                ? 'var(--accent)'
                : 'var(--line-strong)',
            }}
          >
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={240}
              value={workDraft}
              onChange={(e) => {
                setWorkDraft(e.target.value);
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v) && v >= 1) {
                  onUpdateConfig({ workMinutes: Math.min(240, v) });
                }
              }}
              onBlur={() => {
                const v = parseInt(workDraft, 10);
                const clamped = Number.isNaN(v) ? 45 : Math.max(1, Math.min(240, v));
                setWorkDraft(String(clamped));
                onUpdateConfig({ workMinutes: clamped });
              }}
              aria-label={lang === 'vi' ? 'Tự nhập X phút ngồi' : 'Custom work minutes'}
              className="w-12 bg-transparent text-center font-mono text-xs font-extrabold outline-none"
              style={{ color: 'var(--ink)' }}
            />
            <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              {lang === 'vi' ? 'phút' : 'min'}
            </span>
          </label>
        </div>
      </div>

      {/* Y Minutes Break Setting */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-extrabold">
            {lang === 'vi'
              ? 'Thời gian đứng dậy nghỉ rồi ngồi tiếp'
              : 'Stand-up break duration before resuming'}
          </label>
          <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--emerald)' }}>
            {config.breakMinutes} {lang === 'vi' ? 'phút' : 'min'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {BREAK_PRESETS.map((m) => {
            const active = config.breakMinutes === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  hapticLight();
                  onUpdateConfig({ breakMinutes: m });
                }}
                className="px-3 py-1.5 rounded-xl font-mono text-xs font-bold border transition-all"
                style={{
                  background: active ? 'var(--emerald-bg)' : 'var(--subtle)',
                  borderColor: active ? 'var(--emerald)' : 'var(--line)',
                  color: active ? 'var(--emerald)' : 'var(--muted)',
                }}
              >
                {m}{lang === 'vi' ? 'p' : 'm'}
              </button>
            );
          })}

          <label
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border"
            style={{
              background: !BREAK_PRESETS.includes(config.breakMinutes)
                ? 'var(--emerald-bg)'
                : 'var(--surface-raised)',
              borderColor: !BREAK_PRESETS.includes(config.breakMinutes)
                ? 'var(--emerald)'
                : 'var(--line-strong)',
            }}
          >
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={breakDraft}
              onChange={(e) => {
                setBreakDraft(e.target.value);
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v) && v >= 1) {
                  onUpdateConfig({ breakMinutes: Math.min(60, v) });
                }
              }}
              onBlur={() => {
                const v = parseInt(breakDraft, 10);
                const clamped = Number.isNaN(v) ? 5 : Math.max(1, Math.min(60, v));
                setBreakDraft(String(clamped));
                onUpdateConfig({ breakMinutes: clamped });
              }}
              aria-label={lang === 'vi' ? 'Tự nhập phút nghỉ' : 'Custom break minutes'}
              className="w-11 bg-transparent text-center font-mono text-xs font-extrabold outline-none"
              style={{ color: 'var(--ink)' }}
            />
            <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
              {lang === 'vi' ? 'phút' : 'min'}
            </span>
          </label>
        </div>
      </div>

      {/* Custom Break Reminder Message */}
      <div className="space-y-1.5">
        <label className="text-xs font-extrabold block">
          {lang === 'vi' ? 'Nội dung nhắc khi đứng dậy' : 'Break reminder message'}
        </label>
        <input
          type="text"
          value={config.label}
          onChange={(e) => onUpdateConfig({ label: e.target.value })}
          placeholder={
            lang === 'vi'
              ? 'VD: Đứng dậy đi lại, giãn cơ, uống nước...'
              : 'e.g. Stand up, stretch & hydrate...'
          }
          className="w-full px-3 py-2 rounded-xl text-xs font-semibold border outline-none focus:border-[var(--accent)]"
          style={{
            background: 'var(--subtle)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        />
        <div className="flex flex-wrap gap-1">
          {suggestions.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => onUpdateConfig({ label: text })}
              className="px-2 py-0.5 rounded-full text-[10px] font-bold border hover:border-[var(--accent)] transition-colors"
              style={{
                background: 'var(--surface-raised)',
                borderColor: 'var(--line)',
                color: 'var(--muted)',
              }}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      {/* Loop & Active Hours Switches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onUpdateConfig({ autoLoop: !config.autoLoop })}
          className="flex items-center justify-between gap-2 p-3 rounded-2xl border text-left transition-colors"
          style={{
            background: config.autoLoop ? 'var(--accent-tint)' : 'var(--subtle)',
            borderColor: config.autoLoop ? 'var(--accent)' : 'var(--line)',
          }}
        >
          <div className="min-w-0">
            <div className="text-xs font-extrabold flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {lang === 'vi' ? 'Lặp tự động cả ngày' : 'Auto-loop cycles'}
            </div>
            <p className="text-[10px] mt-0.5" style={{ color: 'var(--muted)' }}>
              {lang === 'vi'
                ? 'Hết nghỉ tự báo ngồi tiếp vòng mới'
                : 'Auto-alerts back to work after break'}
            </p>
          </div>
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0"
            style={{
              background: config.autoLoop ? 'var(--accent)' : 'var(--surface)',
              color: config.autoLoop ? '#0b1730' : 'var(--muted)',
            }}
          >
            {config.autoLoop ? 'ON' : 'OFF'}
          </span>
        </button>

        <div
          className="flex items-center justify-between gap-2 p-3 rounded-2xl border"
          style={{
            background: config.activeHoursOnly ? 'var(--surface-raised)' : 'var(--subtle)',
            borderColor: config.activeHoursOnly ? 'var(--line-strong)' : 'var(--line)',
          }}
        >
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onUpdateConfig({ activeHoursOnly: !config.activeHoursOnly })}
              className="text-xs font-extrabold flex items-center gap-1.5 text-left"
            >
              <Sun className="w-3.5 h-3.5" style={{ color: 'var(--amber)' }} />
              {lang === 'vi' ? 'Tránh kêu lúc ngủ' : 'Active hours only'}
            </button>
            <div className="flex items-center gap-1 mt-1 text-[11px] font-mono font-bold">
              <select
                value={config.activeStartHour}
                onChange={(e) => onUpdateConfig({ activeStartHour: Number(e.target.value) })}
                disabled={!config.activeHoursOnly}
                className="bg-transparent outline-none"
                style={{ color: 'var(--ink)' }}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h} style={{ background: '#121a2a' }}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
              <span style={{ color: 'var(--muted)' }}>–</span>
              <select
                value={config.activeEndHour}
                onChange={(e) => onUpdateConfig({ activeEndHour: Number(e.target.value) })}
                disabled={!config.activeHoursOnly}
                className="bg-transparent outline-none"
                style={{ color: 'var(--ink)' }}
              >
                {Array.from({ length: 24 }, (_, idx) => {
                  const h = idx + 1;
                  return (
                    <option key={h} value={h} style={{ background: '#121a2a' }}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateConfig({ activeHoursOnly: !config.activeHoursOnly })}
            className="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0"
            style={{
              background: config.activeHoursOnly ? 'var(--amber-bg)' : 'var(--surface)',
              color: config.activeHoursOnly ? 'var(--amber)' : 'var(--muted)',
            }}
          >
            {config.activeHoursOnly ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Footer Actions: Test 10s Out-of-App Alert + Preview Overlay + Reset Count */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={async () => {
            hapticLight();
            unlockAlarmAudio();
            setTestCountdown(10);
            await onTestBackgroundAlert();
          }}
          className="btn btn-secondary !text-xs !rounded-xl"
          style={{
            borderColor: testCountdown > 0 ? 'var(--emerald)' : undefined,
            color: testCountdown > 0 ? 'var(--emerald)' : undefined,
          }}
        >
          <Send className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          {testCountdown > 0
            ? lang === 'vi'
              ? `Thoát app để test (${testCountdown}s)...`
              : `Switch apps to test (${testCountdown}s)...`
            : lang === 'vi'
              ? 'Test báo ngoài app (10s)'
              : 'Test out-of-app alert (10s)'}
        </button>

        <button
          type="button"
          onClick={() => {
            unlockAlarmAudio();
            onPreviewBreakRing();
          }}
          className="btn btn-secondary !text-xs !rounded-xl"
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--emerald)' }} />
          {lang === 'vi' ? 'Xem thử màn hình báo thức' : 'Preview alarm screen'}
        </button>
      </div>

      {config.cyclesCompleted > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onUpdateConfig({ cyclesCompleted: 0 })}
            className="btn btn-quiet !text-xs !rounded-xl"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {lang === 'vi' ? 'Reset số vòng' : 'Reset cycles'}
          </button>
        </div>
      )}

      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--quiet)' }}>
        {native
          ? lang === 'vi'
            ? 'Trên iPhone (.IPA): tự hẹn sẵn tới 24 thông báo Ngồi ↔ Nghỉ (kèm nhắc bồi +35s) trực tiếp trong iOS Notification Center, reo đúng nhạc chuông Spotify/mặc định kể cả khi bạn đang ở app khác hoặc khóa màn hình.'
            : 'On iPhone (.IPA): pre-schedules up to 24 Sit ↔ Break alerts (+35s follow-up) in iOS Notification Center using your chosen ringtone even in other apps or locked.'
          : lang === 'vi'
            ? 'Trên Web/PC: dùng Web Worker chạy ngầm + Service Worker thông báo ghim lên màn hình + tự chuyển nhịp Ngồi ↔ Nghỉ ngay cả khi bạn đang làm việc ở app khác (hãy giữ tab mở ở nền và cấp quyền thông báo).'
            : 'On Web/Desktop: uses a background Web Worker + persistent Service Worker OS notifications + auto-looping Sit ↔ Break transitions even while working in other apps.'}
      </p>
    </div>
  );
};

/* ============================================================================
   2. Live Compact Sit-Stand Countdown Pill Strip (visible while running)
   ============================================================================ */
interface IntervalLiveBarProps {
  lang: Lang;
  config: IntervalAlarmConfig;
  remainingSec: number;
  onOpenSettings: () => void;
  onSwitchPhaseNow: () => void;
  onStopCycle: () => void;
}

export const IntervalLiveBar: React.FC<IntervalLiveBarProps> = ({
  lang,
  config,
  remainingSec,
  onOpenSettings,
  onSwitchPhaseNow,
  onStopCycle,
}) => {
  const isRunning = config.enabled && config.phase !== 'idle';
  const isBreak = config.phase === 'break';
  const totalSec = (isBreak ? config.breakMinutes : config.workMinutes) * 60;
  const pct = Math.min(100, Math.max(0, ((totalSec - remainingSec) / Math.max(1, totalSec)) * 100));

  return (
    <AnimatePresence>
      {isRunning && (
        <motion.div
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={KURATO_SPRING}
          className="bento p-3 sm:px-4 flex flex-col gap-2"
          style={{
            borderColor: isBreak
              ? 'rgba(74, 222, 128, 0.42)'
              : 'rgba(169, 200, 255, 0.38)',
            background: isBreak
              ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), var(--surface))'
              : 'linear-gradient(135deg, rgba(59, 130, 246, 0.14), var(--surface))',
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: isBreak ? 'var(--emerald-bg)' : 'var(--accent-tint)',
                  color: isBreak ? 'var(--emerald)' : 'var(--accent)',
                }}
              >
                {isBreak ? <Coffee className="w-4 h-4" /> : <Timer className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold truncate">
                    {isBreak
                      ? lang === 'vi'
                        ? `Đứng dậy nghỉ (${config.breakMinutes}p)`
                        : `Stand-up break (${config.breakMinutes}m)`
                      : lang === 'vi'
                        ? `Nhắc nghỉ sau mỗi ${config.workMinutes}p`
                        : `Break reminder every ${config.workMinutes}m`}
                  </span>
                  <span
                    className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-full"
                    style={{
                      background: isBreak ? 'var(--emerald-bg)' : 'var(--accent-tint)',
                      color: isBreak ? 'var(--emerald)' : 'var(--accent)',
                    }}
                  >
                    {formatCountdownMmSs(remainingSec)}
                  </span>
                </div>
                <p className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                  {isBreak
                    ? config.label
                    : lang === 'vi'
                      ? `Hết giờ sẽ nhắc đứng dậy nghỉ ${config.breakMinutes}p · Vòng #${config.cyclesCompleted + 1}`
                      : `Break for ${config.breakMinutes}m up next · Cycle #${config.cyclesCompleted + 1}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onSwitchPhaseNow}
                className="btn btn-subtle !min-h-[30px] !px-2.5 !text-[11px] !rounded-full"
              >
                {isBreak
                  ? lang === 'vi'
                    ? 'Ngồi tiếp'
                    : 'Resume'
                  : lang === 'vi'
                    ? 'Nghỉ ngay'
                    : 'Break now'}
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-8 h-8 rounded-full border flex items-center justify-center hover:bg-[var(--subtle)]"
                style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                title={lang === 'vi' ? 'Chỉnh X phút' : 'Configure interval'}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onStopCycle}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--rose-bg)]"
                style={{ color: 'var(--rose)' }}
                title={lang === 'vi' ? 'Dừng chu kỳ' : 'Stop'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--subtle)' }}>
            <motion.div
              className="h-full rounded-full"
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.4 }}
              style={{
                background: isBreak
                  ? 'linear-gradient(90deg, #34d399, #4ade80)'
                  : 'linear-gradient(90deg, #7498f4, #a9c8ff)',
              }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================================
   3. Full-Screen Glass Sit/Stand Break Alarm Ringing Overlay
   ============================================================================ */
interface IntervalAlarmOverlayProps {
  ringing: RingingIntervalAlarm | null;
  settings: NotificationSettings;
  lang: Lang;
  onStartNextPhase: (finishedPhase: 'work' | 'break') => void;
  onExtendMinutes: (minutes: number) => void;
  onStopLoop: () => void;
}

export const IntervalAlarmRingingOverlay: React.FC<IntervalAlarmOverlayProps> = ({
  ringing,
  settings,
  lang,
  onStartNextPhase,
  onExtendMinutes,
  onStopLoop,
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

  const isStandUpTime = ringing?.finishedPhase === 'work';

  return (
    <AnimatePresence>
      {ringing && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          className="fixed inset-0 z-[72] flex items-center justify-center p-5"
          style={{
            background: isStandUpTime
              ? 'radial-gradient(circle at 50% 35%, rgba(16, 185, 129, 0.34), rgba(6, 10, 22, 0.93) 72%)'
              : 'radial-gradient(circle at 50% 35%, rgba(65, 110, 210, 0.36), rgba(6, 10, 22, 0.93) 72%)',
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
              borderColor: isStandUpTime
                ? 'rgba(74, 222, 128, 0.45)'
                : 'rgba(169, 200, 255, 0.45)',
              boxShadow: '0 24px 80px rgba(2, 6, 18, 0.72)',
            }}
          >
            {/* Pulsing Stand-Up / Resume Emblem */}
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <motion.span
                animate={{ scale: [1, 1.55, 1.75], opacity: [0.55, 0.2, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full"
                style={{
                  border: `2px solid ${isStandUpTime ? '#4ade80' : '#a9c8ff'}`,
                }}
              />
              <motion.div
                animate={{ rotate: [-8, 8, -6, 6, 0] }}
                transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 0.55 }}
                className="w-16 h-16 rounded-full flex items-center justify-center relative z-10"
                style={{
                  background: isStandUpTime
                    ? 'linear-gradient(135deg, #6ee7b7, #10b981)'
                    : 'linear-gradient(135deg, #b8d3ff, #7498f4)',
                  color: '#081511',
                  boxShadow: isStandUpTime
                    ? '0 8px 28px rgba(16, 185, 129, 0.45)'
                    : '0 8px 28px rgba(116, 152, 244, 0.45)',
                }}
              >
                {isStandUpTime ? (
                  <Coffee className="w-8 h-8" strokeWidth={2.4} />
                ) : (
                  <Laptop className="w-8 h-8" strokeWidth={2.4} />
                )}
              </motion.div>
            </div>

            <div className="space-y-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  background: isStandUpTime ? 'var(--emerald-bg)' : 'var(--accent-tint)',
                  color: isStandUpTime ? 'var(--emerald)' : 'var(--accent)',
                }}
              >
                <AlarmClock className="w-3.5 h-3.5" />
                {isStandUpTime
                  ? lang === 'vi'
                    ? `Đã ngồi đủ ${ringing.workMinutes} phút`
                    : `${ringing.workMinutes}m focus done`
                  : lang === 'vi'
                    ? `Đã nghỉ xong ${ringing.breakMinutes} phút`
                    : `${ringing.breakMinutes}m break finished`}
              </span>

              <h2 className="text-2xl font-extrabold tracking-tight leading-snug pt-1">
                {isStandUpTime
                  ? lang === 'vi'
                    ? `Đứng dậy nghỉ ${ringing.breakMinutes} phút nhé!`
                    : `Stand up & recharge for ${ringing.breakMinutes}m!`
                  : lang === 'vi'
                    ? `Quay lại ngồi làm tiếp ${ringing.workMinutes} phút!`
                    : `Back to desk for ${ringing.workMinutes}m!`}
              </h2>

              <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                {isStandUpTime
                  ? ringing.label
                  : lang === 'vi'
                    ? 'Cơ thể đã thư giãn xong — tiếp tục nhịp làm việc hiệu quả nào!'
                    : 'Refreshed and ready — let’s roll into the next focused block!'}
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => onStartNextPhase(ringing.finishedPhase)}
                className="btn btn-primary w-full !min-h-[46px] !rounded-2xl !text-sm"
                style={
                  isStandUpTime
                    ? {
                        background: 'linear-gradient(135deg, #6ee7b7, #10b981)',
                        color: '#062016',
                      }
                    : undefined
                }
              >
                {isStandUpTime ? (
                  <>
                    <Coffee className="w-4 h-4" strokeWidth={2.6} />
                    {lang === 'vi'
                      ? `Bắt đầu nghỉ ${ringing.breakMinutes} phút`
                      : `Start ${ringing.breakMinutes}m break`}
                  </>
                ) : (
                  <>
                    <Laptop className="w-4 h-4" strokeWidth={2.6} />
                    {lang === 'vi'
                      ? `Ngồi tiếp (${ringing.workMinutes} phút)`
                      : `Resume focus (${ringing.workMinutes}m)`}
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onExtendMinutes(isStandUpTime ? 5 : 3)}
                  className="btn btn-secondary !min-h-[42px] !rounded-2xl !text-xs"
                >
                  <Timer className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  {isStandUpTime
                    ? lang === 'vi'
                      ? 'Ngồi thêm +5p'
                      : '+5m more work'
                    : lang === 'vi'
                      ? 'Nghỉ thêm +3p'
                      : '+3m more break'}
                </button>
                <button
                  type="button"
                  onClick={onStopLoop}
                  className="btn btn-subtle !min-h-[42px] !rounded-2xl !text-xs"
                >
                  <X className="w-4 h-4" />
                  {lang === 'vi' ? 'Tắt chu kỳ' : 'Stop cycle'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
