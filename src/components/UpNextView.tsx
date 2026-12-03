import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { CategoryId, Lang, TaskItem } from '../types';
import { CATEGORY_META, getStrings } from '../i18n';
import {
  addDays,
  formatDuration,
  formatFullDate,
  formatMonthShort,
  formatTimeDisplay,
  formatWeekdayShort,
  getTodayKey,
  parseDateKey,
  timeToMinutes,
} from '../utils/dateUtils';
import {
  BlurHeading,
  KURATO_EASE,
  KURATO_SPRING,
  RollingDigitBox,
} from './MotionPrimitives';

interface UpNextViewProps {
  selectedDate: string;
  tasks: TaskItem[];
  lang: Lang;
  onBookSlot: (payload: {
    date: string;
    time: string;
    title: string;
    category: CategoryId;
  }) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onToggleTaskDone: (task: TaskItem) => void;
  onStartFocus: (task: TaskItem) => void;
  onJumpToTimeline: (dateKey: string) => void;
}

const BOOKABLE_SLOTS = [
  '07:30',
  '09:00',
  '10:30',
  '11:45',
  '13:30',
  '15:00',
  '16:30',
  '18:00',
  '19:30',
  '21:00',
];

export const UpNextView: React.FC<UpNextViewProps> = ({
  selectedDate,
  tasks,
  lang,
  onBookSlot,
  onToggleSubtask,
  onToggleTaskDone,
  onStartFocus,
  onJumpToTimeline,
}) => {
  const t = getStrings(lang);
  const todayKey = getTodayKey();
  const [slotDate, setSlotDate] = useState<string>(selectedDate);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCat, setQuickCat] = useState<CategoryId>('deepwork');
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    setSlotDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Build 10 upcoming days starting from today (like KURATO's next two working weeks strip)
  const dayStrip = useMemo(() => {
    return Array.from({ length: 10 }, (_, idx) => addDays(todayKey, idx));
  }, [todayKey]);

  // Find the nearest upcoming incomplete task (starting from now)
  const nextTask = useMemo(() => {
    const now = new Date(nowTick);
    const candidates = tasks
      .filter((item) => !item.done)
      .map((item) => {
        const d = parseDateKey(item.date);
        const mins = timeToMinutes(item.time);
        d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
        return { item, ts: d.getTime() };
      })
      .sort((a, b) => a.ts - b.ts);

    const future = candidates.find((c) => c.ts >= now.getTime() - 30 * 60 * 1000);
    return future ?? candidates[0] ?? null;
  }, [tasks, nowTick]);

  // Live countdown digits
  const countdown = useMemo(() => {
    if (!nextTask) return { days: '0', hours: '00', mins: '00', secs: '00', overdue: false };
    const diffMs = nextTask.ts - nowTick;
    if (diffMs <= 0) {
      return { days: '0', hours: '00', mins: '00', secs: '00', overdue: true };
    }
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return {
      days: String(days),
      hours: String(hours).padStart(2, '0'),
      mins: String(mins).padStart(2, '0'),
      secs: String(secs).padStart(2, '0'),
      overdue: false,
    };
  }, [nextTask, nowTick]);

  const tasksOnSlotDate = useMemo(() => {
    return tasks
      .filter((item) => item.date === slotDate)
      .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  }, [tasks, slotDate]);

  const occupiedMap = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const item of tasksOnSlotDate) {
      map.set(item.time, item);
    }
    return map;
  }, [tasksOnSlotDate]);

  const handleBook = (slotTime: string) => {
    const fallbackTitle =
      lang === 'vi'
        ? `Phiên tập trung lúc ${formatTimeDisplay(slotTime, lang)}`
        : `Focus block at ${slotTime}`;
    onBookSlot({
      date: slotDate,
      time: slotTime,
      title: quickTitle.trim() || fallbackTitle,
      category: quickCat,
    });
    setQuickTitle('');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: KURATO_EASE }}
      className="space-y-5"
    >
      {/* Header matching KURATO Visits header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <BlurHeading
            text={t.upnext.title}
            className="text-2xl md:text-3xl font-extrabold tracking-tight"
          />
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            {t.upnext.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onJumpToTimeline(slotDate)}
          className="btn btn-secondary self-start sm:self-auto"
        >
          {t.upnext.openInTimeline}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Main 2-Column KURATO Visits Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (5 cols): Live Countdown + Next Task + Checklist */}
        <motion.div
          initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.42, ease: KURATO_EASE }}
          className="bento p-5 md:p-6 lg:col-span-5 space-y-5"
        >
          {nextTask ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
                  style={{
                    background: countdown.overdue ? 'var(--amber-bg)' : 'var(--emerald-bg)',
                    color: countdown.overdue ? 'var(--amber)' : 'var(--emerald)',
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      background: countdown.overdue ? 'var(--amber)' : 'var(--emerald)',
                    }}
                  />
                  {countdown.overdue
                    ? lang === 'vi'
                      ? 'Đang đến giờ'
                      : 'Happening now'
                    : t.upnext.nextUpBadge}
                </span>

                <button
                  type="button"
                  onClick={() => onJumpToTimeline(nextTask.item.date)}
                  className="w-8 h-8 rounded-full border flex items-center justify-center hover:bg-[var(--subtle)] transition-colors"
                  style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                  title={t.upnext.openInTimeline}
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div>
                <h3 className="text-2xl font-extrabold tracking-tight leading-tight">
                  {formatFullDate(nextTask.item.date, lang)}
                </h3>
                <p className="text-sm font-mono font-semibold mt-1" style={{ color: 'var(--accent)' }}>
                  {formatTimeDisplay(nextTask.item.time, lang)} ·{' '}
                  {formatDuration(nextTask.item.durationMin, lang)}
                </p>
              </div>

              {/* KURATO Rolling Countdown Digits */}
              <div className="grid grid-cols-4 gap-2.5">
                <RollingDigitBox value={countdown.days} label={t.upnext.daysLabel} accent />
                <RollingDigitBox value={countdown.hours} label={t.upnext.hoursLabel} accent />
                <RollingDigitBox value={countdown.mins} label={t.upnext.minLabel} accent />
                <RollingDigitBox value={countdown.secs} label={t.upnext.secLabel} />
              </div>

              {/* Next Task Summary Card */}
              <div
                className="rounded-2xl p-4 border flex items-start justify-between gap-3"
                style={{ background: 'var(--subtle)', borderColor: 'var(--line)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ background: CATEGORY_META[nextTask.item.category].dot }}
                    />
                    <span className="text-xs font-bold" style={{ color: 'var(--muted)' }}>
                      {lang === 'vi'
                        ? CATEGORY_META[nextTask.item.category].labelVi
                        : CATEGORY_META[nextTask.item.category].labelEn}
                    </span>
                  </div>
                  <div className="text-base font-extrabold leading-snug">{nextTask.item.title}</div>
                  {nextTask.item.notes && (
                    <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                      {nextTask.item.notes}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartFocus(nextTask.item)}
                    className="btn btn-primary !min-h-[34px] !px-3 !text-xs !rounded-full"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTaskDone(nextTask.item)}
                    className="w-8 h-8 rounded-full border flex items-center justify-center hover:bg-[var(--emerald-bg)] hover:text-[var(--emerald)] transition-colors"
                    style={{ borderColor: 'var(--line-strong)', color: 'var(--muted)' }}
                    title={t.timeline.completeBtn}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Preparation Subtasks Checklist (KURATO "Before the visit") */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span style={{ color: 'var(--muted)' }}>{t.upnext.checklistHeader}</span>
                  <span className="font-mono" style={{ color: 'var(--accent)' }}>
                    {nextTask.item.subtasks.filter((s) => s.done).length} /{' '}
                    {nextTask.item.subtasks.length}
                  </span>
                </div>

                {nextTask.item.subtasks.length > 0 ? (
                  <>
                    <div
                      className="h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'var(--subtle)' }}
                    >
                      <motion.div
                        className="h-full rounded-full"
                        animate={{
                          width: `${Math.round(
                            (nextTask.item.subtasks.filter((s) => s.done).length /
                              nextTask.item.subtasks.length) *
                              100
                          )}%`,
                        }}
                        transition={{ duration: 0.35, ease: KURATO_EASE }}
                        style={{
                          background: 'linear-gradient(90deg, var(--accent-deep), var(--accent))',
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      {nextTask.item.subtasks.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => onToggleSubtask(nextTask.item.id, sub.id)}
                          className="w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors hover:border-[var(--line-strong)]"
                          style={{
                            background: 'var(--surface-raised)',
                            borderColor: 'var(--line)',
                          }}
                        >
                          <span
                            className="w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0"
                            style={{
                              background: sub.done ? 'var(--emerald)' : 'transparent',
                              borderColor: sub.done ? 'var(--emerald)' : 'var(--line-strong)',
                            }}
                          >
                            {sub.done && (
                              <Check className="w-2.5 h-2.5 text-[#081511]" strokeWidth={3} />
                            )}
                          </span>
                          <span
                            className="text-xs font-semibold"
                            style={{
                              color: sub.done ? 'var(--muted)' : 'var(--ink)',
                              textDecoration: sub.done ? 'line-through' : 'none',
                            }}
                          >
                            {sub.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs italic" style={{ color: 'var(--quiet)' }}>
                    {lang === 'vi'
                      ? 'Không có bước chuẩn bị con — bạn sẵn sàng bắt đầu ngay!'
                      : 'No preparation subtasks — ready to dive right in!'}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="py-10 text-center space-y-2">
              <Sparkles className="w-8 h-8 mx-auto" style={{ color: 'var(--emerald)' }} />
              <h3 className="text-lg font-extrabold">{t.upnext.allClear}</h3>
              <p className="text-xs max-w-xs mx-auto" style={{ color: 'var(--muted)' }}>
                {t.upnext.allClearSub}
              </p>
            </div>
          )}
        </motion.div>

        {/* RIGHT COLUMN (7 cols): Book a Slot + Also Scheduled */}
        <div className="lg:col-span-7 space-y-5">
          {/* Book a Slot Card (KURATO frame_08.20s -> 10.20s) */}
          <motion.div
            initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.42, delay: 0.08, ease: KURATO_EASE }}
            className="bento p-5 md:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">{t.upnext.bookSlotTitle}</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                  {t.upnext.bookSlotSub}
                </p>
              </div>
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border self-start"
                style={{
                  background: 'var(--subtle)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <CalendarClock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                {formatFullDate(slotDate, lang)}
              </span>
            </div>

            {/* Quick Task Title + Category selector before tapping a slot */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={t.upnext.quickTaskPlaceholder}
                className="flex-1 px-3.5 py-2.5 rounded-xl text-sm font-semibold border outline-none focus:border-[var(--accent)]"
                style={{
                  background: 'var(--subtle)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => {
                  const meta = CATEGORY_META[cid];
                  const active = quickCat === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setQuickCat(cid)}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition-all"
                      style={{
                        background: active ? meta.bg : 'transparent',
                        borderColor: active ? meta.dot : 'var(--line)',
                        color: active ? meta.color : 'var(--muted)',
                      }}
                    >
                      {lang === 'vi' ? meta.labelVi : meta.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 10-Day Pill Selector Strip (KURATO sliding active tile!) */}
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {dayStrip.map((dKey) => {
                const d = parseDateKey(dKey);
                const active = dKey === slotDate;
                return (
                  <button
                    key={dKey}
                    type="button"
                    onClick={() => setSlotDate(dKey)}
                    className="relative isolate flex flex-col items-center justify-center py-2.5 px-1 rounded-2xl transition-colors"
                    style={{
                      color: active ? 'var(--pill-active-ink)' : 'var(--ink)',
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="slot-day-active"
                        transition={KURATO_SPRING}
                        className="absolute inset-0 -z-10 rounded-2xl"
                        style={{
                          background: 'var(--pill-active-bg)',
                          boxShadow:
                            'inset 0 0 0 1px rgba(169, 200, 255, 0.34), 0 6px 16px rgba(2, 6, 18, 0.32)',
                        }}
                      />
                    )}
                    {!active && (
                      <span
                        className="absolute inset-0 -z-20 rounded-2xl border"
                        style={{
                          background: 'var(--subtle)',
                          borderColor: 'var(--line)',
                        }}
                      />
                    )}
                    <span
                      className="text-[10px] font-bold"
                      style={{
                        color: active ? 'rgba(205, 224, 255, 0.8)' : 'var(--muted)',
                      }}
                    >
                      {formatWeekdayShort(dKey, lang)}
                    </span>
                    <span className="text-base font-extrabold font-mono leading-tight my-0.5">
                      {d.getDate()}
                    </span>
                    <span
                      className="text-[10px] font-semibold"
                      style={{
                        color: active ? 'rgba(205, 224, 255, 0.72)' : 'var(--quiet)',
                      }}
                    >
                      {formatMonthShort(d.getMonth(), lang)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 2x5 Interactive Time Slots Grid (with KURATO click morph -> "taken") */}
            <AnimatePresence mode="wait">
              <motion.div
                key={slotDate}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: KURATO_EASE }}
                className="grid grid-cols-2 sm:grid-cols-5 gap-2"
              >
                {BOOKABLE_SLOTS.map((slotTime, idx) => {
                  const occupied = occupiedMap.get(slotTime);
                  return (
                    <motion.button
                      key={slotTime}
                      type="button"
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: idx * 0.025, duration: 0.25, ease: KURATO_EASE }}
                      whileHover={occupied ? undefined : { y: -2, scale: 1.02 }}
                      whileTap={occupied ? undefined : { scale: 0.94 }}
                      onClick={() => handleBook(slotTime)}
                      className="h-14 rounded-2xl border px-2 flex flex-col items-center justify-center transition-all"
                      style={{
                        background: occupied ? 'var(--subtle)' : 'var(--surface-raised)',
                        borderColor: occupied ? 'var(--line)' : 'var(--line-strong)',
                        opacity: occupied ? 0.65 : 1,
                      }}
                      title={
                        occupied
                          ? `${occupied.title} (${lang === 'vi' ? 'nhấn để thêm thêm việc vào mốc này' : 'click to add another task at this time'})`
                          : undefined
                      }
                    >
                      <span
                        className="font-mono text-sm font-extrabold"
                        style={{ color: occupied ? 'var(--muted)' : 'var(--ink)' }}
                      >
                        {formatTimeDisplay(slotTime, lang)}
                      </span>
                      {occupied ? (
                        <span
                          className="text-[10px] font-semibold truncate max-w-full px-1"
                          style={{ color: 'var(--accent)' }}
                        >
                          {t.upnext.slotTaken}
                        </span>
                      ) : (
                        <span
                          className="text-[10px] font-semibold inline-flex items-center gap-0.5"
                          style={{ color: 'var(--quiet)' }}
                        >
                          <Plus className="w-2.5 h-2.5" />
                          {lang === 'vi' ? 'Trống' : 'Open'}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {/* Also Scheduled Card */}
          <motion.div
            initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.42, delay: 0.14, ease: KURATO_EASE }}
            className="bento p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">{t.upnext.alsoScheduled}</h3>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {tasksOnSlotDate.length} {t.upnext.upcomingCount}
                </p>
              </div>
            </div>

            {tasksOnSlotDate.length === 0 ? (
              <p className="text-xs py-3" style={{ color: 'var(--quiet)' }}>
                {lang === 'vi'
                  ? 'Chưa có lịch nào trong ngày này — nhấn một khung giờ bên trên để thêm nhanh!'
                  : 'Nothing booked on this day yet — tap any open slot above!'}
              </p>
            ) : (
              <div className="space-y-2">
                {tasksOnSlotDate.map((item) => {
                  const cat = CATEGORY_META[item.category];
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl border"
                      style={{
                        background: 'var(--surface-raised)',
                        borderColor: 'var(--line)',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-extrabold shrink-0"
                          style={{ background: cat.bg, color: cat.color }}
                        >
                          {formatTimeDisplay(item.time, lang)}
                        </span>
                        <div className="min-w-0">
                          <div
                            className="text-sm font-bold truncate"
                            style={{
                              textDecoration: item.done ? 'line-through' : 'none',
                              color: item.done ? 'var(--muted)' : 'var(--ink)',
                            }}
                          >
                            {item.title}
                          </div>
                          <div className="text-[11px] flex items-center gap-2" style={{ color: 'var(--muted)' }}>
                            <Clock className="w-3 h-3" />
                            {formatDuration(item.durationMin, lang)}
                          </div>
                        </div>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0"
                        style={{
                          background: item.done ? 'var(--emerald-bg)' : cat.bg,
                          color: item.done ? 'var(--emerald)' : cat.color,
                        }}
                      >
                        {item.done
                          ? t.timeline.verifiedBadge
                          : lang === 'vi'
                            ? cat.labelVi
                            : cat.labelEn}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
};
