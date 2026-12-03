import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar, Check, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { Lang, TaskItem } from '../types';
import { getStrings } from '../i18n';
import {
  formatFullDate,
  formatMonthLong,
  formatMonthShort,
  formatWeekdayShort,
  getDaysInMonth,
  getTodayKey,
  parseDateKey,
  toDateKey,
} from '../utils/dateUtils';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';
import { hapticSelection } from '../utils/haptics';

interface DateScrubberBarProps {
  selectedDate: string;
  tasks: TaskItem[];
  lang: Lang;
  onSelectDate: (dateKey: string) => void;
}

/**
 * KURATO-inspired bottom floating Date / Month / Year Scrubber Bar.
 * Supports smooth pointer drag scrubbing, direct day tap, wheel scroll,
 * and instant Month/Year selector popover.
 */
export const DateScrubberBar: React.FC<DateScrubberBarProps> = ({
  selectedDate,
  tasks,
  lang,
  onSelectDate,
}) => {
  const t = getStrings(lang);
  const todayKey = getTodayKey();
  const parsed = parseDateKey(selectedDate);
  const activeYear = parsed.getFullYear();
  const activeMonth = parsed.getMonth();

  const days = useMemo(() => getDaysInMonth(activeYear, activeMonth), [activeYear, activeMonth]);
  const activeIdx = Math.max(0, days.indexOf(selectedDate));

  const trackRef = useRef<HTMLDivElement>(null);
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(activeYear);
  const [hasEntered, setHasEntered] = useState(false);

  // Sweep-in entrance matching KURATO video's scrubber sweep from left into active date
  useEffect(() => {
    const id = window.setTimeout(() => setHasEntered(true), 120);
    return () => window.clearTimeout(id);
  }, []);

  // Auto-center active day when mobile scrubber track scrolls horizontally
  useEffect(() => {
    const wrap = scrollWrapRef.current;
    const track = trackRef.current;
    if (!wrap || !track || wrap.scrollWidth <= wrap.clientWidth + 4) return;
    const targetCenter = ((activeIdx + 0.5) / Math.max(1, days.length)) * track.scrollWidth;
    const desiredLeft = Math.max(0, targetCenter - wrap.clientWidth / 2);
    wrap.scrollTo({ left: desiredLeft, behavior: dragging ? 'auto' : 'smooth' });
  }, [activeIdx, days.length, dragging]);

  useEffect(() => {
    setPickerYear(activeYear);
  }, [activeYear]);

  // Task stats per date in the current month
  const statsByDate = useMemo(() => {
    const map: Record<string, { total: number; done: number }> = {};
    for (const item of tasks) {
      const entry = map[item.date] ?? { total: 0, done: 0 };
      entry.total += 1;
      if (item.done) entry.done += 1;
      map[item.date] = entry;
    }
    return map;
  }, [tasks]);

  const selectByPointerX = (clientX: number) => {
    const track = trackRef.current;
    if (!track || days.length === 0) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(0.9999, Math.max(0, (clientX - rect.left) / rect.width));
    const idx = Math.floor(ratio * days.length);
    const nextDate = days[Math.min(days.length - 1, Math.max(0, idx))];
    if (nextDate && nextDate !== selectedDate) {
      hapticSelection();
      onSelectDate(nextDate);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // On mobile touch inside a horizontally scrollable track, let native swipe scroll smoothly
    // while tapping any day button below selects immediately with haptic feedback.
    if (e.pointerType === 'touch' && window.innerWidth < 768) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    selectByPointerX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    selectByPointerX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      setDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4) return;
    const dir = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1;
    const nextIdx = Math.min(days.length - 1, Math.max(0, activeIdx + dir));
    if (days[nextIdx] && days[nextIdx] !== selectedDate) {
      onSelectDate(days[nextIdx]);
    }
  };

  const shiftMonth = (delta: number) => {
    const target = new Date(activeYear, activeMonth + delta, Math.min(parsed.getDate(), 28));
    onSelectDate(toDateKey(target));
  };

  const jumpToMonth = (year: number, month0: number) => {
    const maxDay = new Date(year, month0 + 1, 0).getDate();
    const day = Math.min(parsed.getDate(), maxDay);
    onSelectDate(toDateKey(new Date(year, month0, day)));
    setPickerOpen(false);
  };

  // Compute pill window geometry (% of track width)
  const slotPct = 100 / Math.max(1, days.length);
  const thumbLeftPct = hasEntered ? activeIdx * slotPct : 0;

  return (
    <div className="scrubber-dock px-3 py-2.5 md:px-4">
      <div className="flex flex-col md:flex-row md:items-center gap-2.5">
        {/* LEFT: Calendar Button + Month / Year Picker Popover */}
        <div className="relative flex items-center justify-between md:justify-start gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setPickerOpen((v) => !v)}
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border shadow-sm"
              style={{
                background: 'var(--pill-active-bg)',
                borderColor: 'rgba(169, 200, 255, 0.3)',
                color: '#a9c8ff',
              }}
              aria-label="Choose month and year"
            >
              <Calendar className="w-4 h-4" />
            </motion.button>

            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="text-left px-1.5 py-1 rounded-xl hover:bg-[var(--subtle)] transition-colors"
            >
              <div className="text-[12px] font-extrabold leading-tight" style={{ color: 'var(--ink)' }}>
                {formatMonthShort(activeMonth, lang)}
              </div>
              <div className="text-[11px] font-mono font-bold leading-tight" style={{ color: 'var(--muted)' }}>
                {activeYear}
              </div>
            </button>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--subtle)] transition-colors"
                style={{ color: 'var(--muted)' }}
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--subtle)] transition-colors"
                style={{ color: 'var(--muted)' }}
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Today Shortcut */}
          {selectedDate !== todayKey && (
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className="md:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold"
              style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
            >
              <RotateCcw className="w-3 h-3" />
              {t.today}
            </button>
          )}

          {/* Month & Year Picker Popover */}
          <AnimatePresence>
            {pickerOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.2, ease: KURATO_EASE }}
                className="absolute bottom-[calc(100%+14px)] left-0 z-50 w-[276px] p-3.5 rounded-2xl border shadow-2xl"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--subtle)]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-sm font-extrabold">{pickerYear}</span>
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--subtle)]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {Array.from({ length: 12 }, (_, mIdx) => {
                    const isCurrent = pickerYear === activeYear && mIdx === activeMonth;
                    return (
                      <button
                        key={mIdx}
                        type="button"
                        onClick={() => jumpToMonth(pickerYear, mIdx)}
                        className="py-2 rounded-xl text-xs font-bold transition-colors"
                        style={{
                          background: isCurrent ? 'var(--pill-active-bg)' : 'var(--subtle)',
                          color: isCurrent ? 'var(--pill-active-ink)' : 'var(--ink)',
                        }}
                      >
                        {formatMonthLong(mIdx, lang)}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 pt-2.5 border-t flex items-center justify-between" style={{ borderColor: 'var(--line)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDate(todayKey);
                      setPickerOpen(false);
                    }}
                    className="text-xs font-bold"
                    style={{ color: 'var(--accent)' }}
                  >
                    {t.today}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    className="text-xs font-semibold"
                    style={{ color: 'var(--muted)' }}
                  >
                    {t.timeline.cancel}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* CENTER: Draggable Horizontal Day Scrubber Track (scroll-safe on mobile, full drag on desktop) */}
        <div
          ref={scrollWrapRef}
          className="flex-1 min-w-0 overflow-x-auto md:overflow-visible rounded-full"
          style={{ scrollbarWidth: 'none' }}
        >
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className="relative w-full min-w-[820px] md:min-w-0 h-12 rounded-full select-none md:touch-none cursor-grab active:cursor-grabbing flex items-center"
          style={{
            background: 'color-mix(in srgb, var(--subtle) 72%, transparent)',
            border: '1px solid var(--line)',
          }}
          role="slider"
          aria-label={t.timeline.scrubberHint}
          aria-valuemin={1}
          aria-valuemax={days.length}
          aria-valuenow={activeIdx + 1}
          aria-valuetext={formatFullDate(selectedDate, lang)}
        >
          {/* Floating Drag Preview Tooltip above the Scrubber Thumb */}
          <AnimatePresence>
            {dragging && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.92 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-none absolute -top-11 px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shadow-xl border"
                style={{
                  left: `clamp(64px, ${thumbLeftPct + slotPct / 2}%, calc(100% - 64px))`,
                  transform: 'translateX(-50%)',
                  background: 'var(--toast-bg)',
                  color: 'var(--toast-ink)',
                  borderColor: 'rgba(169, 200, 255, 0.35)',
                }}
              >
                {formatFullDate(selectedDate, lang)}
                {statsByDate[selectedDate]?.total
                  ? ` · ${statsByDate[selectedDate].total} ${t.metrics.tasks}`
                  : ''}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Animated Draggable Frosted Thumb (KURATO dark active window pill) */}
          <motion.div
            className="pointer-events-none absolute top-1 bottom-1 rounded-full z-10"
            animate={{
              left: `clamp(3px, calc(${thumbLeftPct + slotPct / 2}% - 17px), calc(100% - 37px))`,
              width: `max(34px, calc(${slotPct}% - 2px))`,
              scale: dragging ? 1.06 : 1,
            }}
            transition={
              dragging
                ? { type: 'spring', stiffness: 750, damping: 42, mass: 0.45 }
                : KURATO_SPRING
            }
            style={{
              background: 'var(--thumb-bg)',
              border: '1px solid rgba(169, 200, 255, 0.42)',
              boxShadow: '0 4px 16px rgba(2, 6, 18, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.2)',
            }}
          />

          {/* Day Cells along the Track */}
          <div className="relative z-20 grid w-full h-full" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((dateKey, idx) => {
              const isSelected = dateKey === selectedDate;
              const isTodayCell = dateKey === todayKey;
              const stat = statsByDate[dateKey];
              const hasTasks = (stat?.total ?? 0) > 0;
              const allDone = hasTasks && stat.done === stat.total;
              const dayNum = idx + 1;
              const showWeekday = days.length <= 31 && (isSelected || dayNum % 2 === 1 || isTodayCell);

              return (
                <button
                  type="button"
                  key={dateKey}
                  onClick={() => {
                    if (dateKey !== selectedDate) {
                      hapticSelection();
                      onSelectDate(dateKey);
                    }
                  }}
                  className="relative flex flex-col items-center justify-center leading-none h-full w-full"
                >
                  <span
                    className="text-[8px] font-bold uppercase tracking-tighter mb-0.5 hidden sm:block transition-colors"
                    style={{
                      color: isSelected
                        ? 'rgba(205, 224, 255, 0.82)'
                        : isTodayCell
                          ? 'var(--accent)'
                          : 'var(--quiet)',
                      opacity: showWeekday ? 1 : 0.45,
                    }}
                  >
                    {formatWeekdayShort(dateKey, lang)}
                  </span>

                  <span
                    className="text-[11px] font-extrabold font-mono transition-colors"
                    style={{
                      color: isSelected
                        ? 'var(--thumb-ink)'
                        : isTodayCell
                          ? 'var(--accent)'
                          : 'var(--muted)',
                    }}
                  >
                    {dayNum}
                  </span>

                  {/* Mini activity indicator dot / emerald check */}
                  <div className="h-2 flex items-center justify-center mt-0.5">
                    {hasTasks ? (
                      allDone ? (
                        <Check
                          className="w-2.5 h-2.5"
                          style={{ color: 'var(--emerald)' }}
                          strokeWidth={3.2}
                        />
                      ) : (
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            background: isSelected ? '#a9c8ff' : 'var(--accent-deep)',
                            boxShadow: isSelected ? '0 0 6px #a9c8ff' : undefined,
                          }}
                        />
                      )
                    ) : isTodayCell ? (
                      <span
                        className="w-1 h-1 rounded-full"
                        style={{ background: 'var(--accent)', opacity: 0.6 }}
                      />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        </div>

        {/* RIGHT: Desktop Quick "Today" Pill */}
        <div className="hidden md:flex items-center shrink-0">
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => onSelectDate(todayKey)}
            disabled={selectedDate === todayKey}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-bold border transition-all disabled:opacity-45"
            style={{
              background:
                selectedDate === todayKey ? 'var(--subtle)' : 'var(--accent-tint)',
              borderColor:
                selectedDate === todayKey ? 'var(--line)' : 'rgba(169, 200, 255, 0.34)',
              color: selectedDate === todayKey ? 'var(--muted)' : 'var(--accent)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.today}
          </motion.button>
        </div>
      </div>
    </div>
  );
};
