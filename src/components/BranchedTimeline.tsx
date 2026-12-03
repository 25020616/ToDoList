import React, { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Coffee,
  Dumbbell,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CategoryId, Lang, PriorityLevel, TaskItem, TimelineViewMode } from '../types';
import { CATEGORY_META, getStrings, PRIORITY_META } from '../i18n';
import {
  formatDuration,
  formatTimeDisplay,
  getCurrentTimeMinutes,
  getPeriodKey,
  getTodayKey,
  normalizeTime,
  timeToMinutes,
} from '../utils/dateUtils';
import { parseQuickTaskInput } from '../utils/quickParser';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';
import { TaskBranchCard } from './TaskBranchCard';

interface BranchedTimelineProps {
  selectedDate: string;
  tasks: TaskItem[];
  customSlots: string[];
  viewMode: TimelineViewMode;
  lang: Lang;
  activeFocusTaskId?: string;
  onAddTask: (payload: {
    date: string;
    time: string;
    title: string;
    category?: CategoryId;
    priority?: PriorityLevel;
    durationMin?: number;
    recurringDaily?: boolean;
  }) => void;
  onToggleDone: (task: TaskItem) => void;
  onDeleteTask: (task: TaskItem) => void;
  onMoveTaskToSlot: (taskId: string, time: string) => void;
  onUpdateDuration: (taskId: string, durationMin: number) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onAddEmptySlot: (time: string) => void;
  onRenameSlotTime: (oldTime: string, newTime: string) => void;
  onRemoveEmptySlot: (time: string) => void;
  onStartFocus: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onToggleAlarm: (task: TaskItem) => void;
  onOpenTemplateMenu: () => void;
}

function getCategoryIcon(cat: CategoryId) {
  switch (cat) {
    case 'deepwork':
      return Briefcase;
    case 'study':
      return BookOpen;
    case 'health':
      return Dumbbell;
    case 'errands':
      return ShoppingBag;
    default:
      return Coffee;
  }
}

export const BranchedTimeline: React.FC<BranchedTimelineProps> = ({
  selectedDate,
  tasks,
  customSlots,
  viewMode,
  lang,
  activeFocusTaskId,
  onAddTask,
  onToggleDone,
  onDeleteTask,
  onMoveTaskToSlot,
  onUpdateDuration,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onAddEmptySlot,
  onRenameSlotTime,
  onRemoveEmptySlot,
  onStartFocus,
  onEditTask,
  onToggleAlarm,
  onOpenTemplateMenu,
}) => {
  const t = getStrings(lang);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [addingInSlot, setAddingInSlot] = useState<string | null>(null);
  const [branchDraft, setBranchDraft] = useState('');
  const [branchCategory, setBranchCategory] = useState<CategoryId>('deepwork');
  const [branchPriority, setBranchPriority] = useState<PriorityLevel>('medium');
  const [branchDuration, setBranchDuration] = useState(45);
  const [branchDurationInput, setBranchDurationInput] = useState('45');

  const [creatingSlot, setCreatingSlot] = useState(false);
  const [newSlotTime, setNewSlotTime] = useState('16:00');

  const [editingSlotTime, setEditingSlotTime] = useState<string | null>(null);
  const [editSlotValue, setEditSlotValue] = useState('');

  const [collapsedSlots, setCollapsedSlots] = useState<Record<string, boolean>>({});
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  const isToday = selectedDate === getTodayKey();
  const isPastDay = selectedDate < getTodayKey();
  const nowMinutes = getCurrentTimeMinutes();

  // Build ordered unique time slots combining task times + custom empty slots
  const slots = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const s of customSlots) {
      map.set(normalizeTime(s), []);
    }
    for (const task of tasks) {
      const k = normalizeTime(task.time);
      const arr = map.get(k) ?? [];
      arr.push(task);
      map.set(k, arr);
    }
    return Array.from(map.entries()).sort((a, b) => timeToMinutes(a[0]) - timeToMinutes(b[0]));
  }, [tasks, customSlots]);

  // Identify the "Now" slot index on today's timeline
  const nowSlotIndex = useMemo(() => {
    if (!isToday || slots.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < slots.length; i++) {
      if (timeToMinutes(slots[i][0]) <= nowMinutes) {
        idx = i;
      }
    }
    return idx;
  }, [isToday, slots, nowMinutes]);

  const handleOpenBranchAdd = (slotTime: string) => {
    setAddingInSlot(slotTime);
    setBranchDraft('');
    setBranchCategory('deepwork');
    setBranchPriority('medium');
    setBranchDuration(45);
    setBranchDurationInput('45');
  };

  const handleSubmitBranchAdd = (e: React.FormEvent, slotTime: string) => {
    e.preventDefault();
    if (!branchDraft.trim()) return;
    const parsed = parseQuickTaskInput(branchDraft);
    onAddTask({
      date: selectedDate,
      time: parsed.time ?? slotTime,
      title: parsed.title || branchDraft.trim(),
      category: parsed.category ?? branchCategory,
      priority: parsed.priority ?? branchPriority,
      durationMin: parsed.durationMin ?? branchDuration,
      recurringDaily: parsed.recurringDaily,
    });
    setBranchDraft('');
    setAddingInSlot(null);
  };

  const handleCreateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeTime(newSlotTime);
    onAddEmptySlot(norm);
    setCreatingSlot(false);
    setAddingInSlot(norm);
  };

  const panHorizontal = (dir: -1 | 1) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 360, behavior: 'smooth' });
  };

  if (slots.length === 0 && !creatingSlot) {
    return (
      <motion.div
        key={`empty-${selectedDate}`}
        initial={{ opacity: 0, y: 12, filter: 'blur(5px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.4, ease: KURATO_EASE }}
        className="timeline-stage p-10 md:p-14 text-center flex flex-col items-center justify-center min-h-[360px]"
      >
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 border"
          style={{
            background: 'var(--accent-tint)',
            borderColor: 'rgba(169, 200, 255, 0.3)',
            color: 'var(--accent)',
          }}
        >
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-extrabold tracking-tight mb-2">{t.timeline.emptyDayTitle}</h3>
        <p className="text-sm max-w-md mb-6" style={{ color: 'var(--muted)' }}>
          {t.timeline.emptyDaySub}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setNewSlotTime('11:45');
              setCreatingSlot(true);
            }}
            className="btn btn-primary"
          >
            <Plus className="w-4 h-4" />
            {t.addSlot}
          </button>
          <button type="button" onClick={onOpenTemplateMenu} className="btn btn-secondary">
            <Sparkles className="w-4 h-4" />
            {t.timeline.applyTemplate}
          </button>
        </div>
      </motion.div>
    );
  }

  // ===== LIST VIEW MODE (KURATO Timeline | List Switcher) =====
  if (viewMode === 'list') {
    return (
      <motion.div
        key={`list-${selectedDate}`}
        initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.35, ease: KURATO_EASE }}
        className="space-y-4"
      >
        {slots.map(([slotTime, slotTasks], slotIdx) => {
          const period = t.timeline[getPeriodKey(slotTime)];
          return (
            <motion.div
              key={slotTime}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: slotIdx * 0.04, duration: 0.32, ease: KURATO_EASE }}
              className="bento p-4 md:p-5"
            >
              <div className="flex items-center justify-between gap-3 mb-3.5">
                <div className="flex items-center gap-3">
                  <span
                    className="px-3 py-1 rounded-full font-mono text-sm font-extrabold border"
                    style={{
                      background: 'var(--accent-tint)',
                      borderColor: 'rgba(169, 200, 255, 0.28)',
                      color: 'var(--accent)',
                    }}
                  >
                    {formatTimeDisplay(slotTime, lang)}
                  </span>
                  <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                    {period} · {slotTasks.length} {t.timeline.slotCountSuffix}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenBranchAdd(slotTime)}
                  className="btn btn-subtle !min-h-[30px] !px-2.5 !text-xs !rounded-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.timeline.addToBranch}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {slotTasks.map((task, idx) => (
                  <TaskBranchCard
                    key={task.id}
                    task={task}
                    index={idx}
                    lang={lang}
                    isFocusActive={activeFocusTaskId === task.id}
                    onToggleDone={onToggleDone}
                    onDelete={onDeleteTask}
                    onAddSubtask={onAddSubtask}
                    onToggleSubtask={onToggleSubtask}
                    onDeleteSubtask={onDeleteSubtask}
                    onStartFocus={onStartFocus}
                    onEditTask={onEditTask}
                    onToggleAlarm={onToggleAlarm}
                    onQuickReschedule={onMoveTaskToSlot}
                    onQuickDuration={onUpdateDuration}
                  />
                ))}
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    );
  }

  // ===== SIGNATURE BRANCHED TIMELINE CANVAS (KURATO + USER SKETCH) =====
  return (
    <div className="timeline-stage overflow-hidden">
      {/* Subtle Horizontal Pan Controls */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1 text-[11px] font-semibold">
        <span className="hidden md:inline-flex items-center gap-2" style={{ color: 'var(--muted)' }}>
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
          {t.timeline.dragHint}
        </span>
        <span className="inline-flex md:hidden items-center gap-2" style={{ color: 'var(--muted)' }}>
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
          {lang === 'vi'
            ? 'Vuốt ngang chuyển mốc giờ · Chạm thời lượng để dời lịch'
            : 'Swipe across time slots · Tap duration pill to reschedule'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => panHorizontal(-1)}
            className="w-7 h-7 rounded-full border flex items-center justify-center hover:bg-[var(--subtle)] transition-colors"
            style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
            aria-label="Scroll timeline left"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => panHorizontal(1)}
            className="w-7 h-7 rounded-full border flex items-center justify-center hover:bg-[var(--subtle)] transition-colors"
            style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
            aria-label="Scroll timeline right"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Horizontal Branch Rail */}
      <div ref={scrollRef} className="timeline-scroll px-4 sm:px-5 pb-9 pt-2">
        <motion.div
          key={`canvas-${selectedDate}`}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="flex items-start min-w-max"
        >
          {slots.map(([slotTime, slotTasks], slotIdx) => {
            const slotMins = timeToMinutes(slotTime);
            const isPastOrNow = isPastDay || (isToday && slotMins <= nowMinutes);
            const isNowColumn = isToday && slotIdx === nowSlotIndex;
            const isCollapsed = !!collapsedSlots[slotTime];
            const dominantCat = slotTasks[0]?.category ?? 'deepwork';
            const SlotIcon = getCategoryIcon(dominantCat);
            const allSlotDone = slotTasks.length > 0 && slotTasks.every((item) => item.done);
            const totalSlotMins = slotTasks.reduce((acc, item) => acc + item.durationMin, 0);
            const periodLabel = t.timeline[getPeriodKey(slotTime)];
            const isDropTarget = dragOverSlot === slotTime;

            return (
              <section
                key={slotTime}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverSlot !== slotTime) setDragOverSlot(slotTime);
                }}
                onDragLeave={() => {
                  if (dragOverSlot === slotTime) setDragOverSlot(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                  if (taskId) {
                    onMoveTaskToSlot(taskId, slotTime);
                  }
                  setDragOverSlot(null);
                  setDraggingTaskId(null);
                }}
                className="relative flex flex-col shrink-0 transition-colors rounded-2xl snap-start"
                style={{
                  width: isCollapsed ? 210 : 'min(372px, calc(100vw - 44px))',
                  paddingLeft: 4,
                  paddingRight: 16,
                  background: isDropTarget ? 'var(--accent-tint)' : 'transparent',
                  outline: isDropTarget ? '1.5px dashed var(--accent)' : 'none',
                  outlineOffset: -4,
                }}
              >
                {/* ===== TOP HORIZONTAL RAIL ROW WITH SELF-DRAWING SVG ===== */}
                <div className="relative h-14 flex items-center">
                  {/* Left & Right Horizontal Connecting Line */}
                  <svg
                    className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                    preserveAspectRatio="none"
                  >
                    {/* Segment from column left edge to node center (x=22) */}
                    {slotIdx > 0 && (
                      <motion.line
                        x1="0"
                        y1="28"
                        x2="22"
                        y2="28"
                        stroke={isPastOrNow ? 'var(--rail-solid)' : 'var(--rail-dashed)'}
                        strokeWidth={isPastOrNow ? 2.2 : 1.8}
                        strokeDasharray={isPastOrNow ? undefined : '5 5'}
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{
                          duration: 0.45,
                          delay: slotIdx * 0.08,
                          ease: KURATO_EASE,
                        }}
                      />
                    )}
                    {/* Segment from node center (x=22) to column right edge */}
                    <motion.line
                      x1="22"
                      y1="28"
                      x2="100%"
                      y2="28"
                      stroke={isPastOrNow ? 'var(--rail-solid)' : 'var(--rail-dashed)'}
                      strokeWidth={isPastOrNow ? 2.2 : 1.8}
                      strokeDasharray={isPastOrNow ? undefined : '5 5'}
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{
                        duration: 0.55,
                        delay: slotIdx * 0.1,
                        ease: KURATO_EASE,
                      }}
                    />
                    {/* Vertical stem starting downward from the rail node into the trunk */}
                    <motion.line
                      x1="22"
                      y1="28"
                      x2="22"
                      y2="56"
                      stroke={allSlotDone ? 'var(--emerald)' : 'var(--rail-branch)'}
                      strokeWidth="1.9"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{
                        duration: 0.4,
                        delay: slotIdx * 0.1 + 0.15,
                        ease: KURATO_EASE,
                      }}
                    />
                  </svg>

                  {/* Circular Milestone Node on Rail (KURATO green/accent pop-in circle + count pill) */}
                  <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      ...KURATO_SPRING,
                      delay: slotIdx * 0.09 + 0.08,
                    }}
                    className="relative z-10 ml-[5px] flex items-center"
                  >
                    <div
                      className="w-[34px] h-[34px] rounded-full flex items-center justify-center border shadow-sm"
                      style={{
                        background: allSlotDone
                          ? 'var(--emerald-bg)'
                          : isNowColumn
                            ? 'linear-gradient(135deg, #b8d3ff, #7498f4)'
                            : 'var(--surface)',
                        borderColor: allSlotDone
                          ? 'var(--emerald)'
                          : isNowColumn
                            ? '#c9dfff'
                            : 'var(--line-strong)',
                        color: allSlotDone
                          ? 'var(--emerald)'
                          : isNowColumn
                            ? '#0b1730'
                            : 'var(--accent)',
                        boxShadow: isNowColumn
                          ? '0 0 0 5px rgba(116, 152, 244, 0.22)'
                          : undefined,
                      }}
                    >
                      {allSlotDone ? (
                        <Check className="w-4 h-4" strokeWidth={2.8} />
                      ) : (
                        <SlotIcon className="w-4 h-4" />
                      )}
                    </div>

                    {/* Floating task count badge (KURATO style) */}
                    {slotTasks.length > 0 && (
                      <span
                        className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center"
                        style={{
                          background: 'var(--pill-active-bg)',
                          color: 'var(--pill-active-ink)',
                          border: '1px solid var(--line-strong)',
                        }}
                      >
                        {slotTasks.length}
                      </span>
                    )}

                    {/* Timestamp Label right above/beside rail (like sketch 11h45) */}
                    <div className="ml-3 flex items-center gap-2">
                      {editingSlotTime === slotTime ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onRenameSlotTime(slotTime, editSlotValue);
                            setEditingSlotTime(null);
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="time"
                            autoFocus
                            value={editSlotValue}
                            onChange={(e) => setEditSlotValue(e.target.value)}
                            onBlur={() => {
                              if (editSlotValue) onRenameSlotTime(slotTime, editSlotValue);
                              setEditingSlotTime(null);
                            }}
                            className="px-2 py-0.5 rounded-lg text-xs font-mono font-bold border outline-none"
                            style={{
                              background: 'var(--surface)',
                              borderColor: 'var(--accent)',
                              color: 'var(--ink)',
                            }}
                          />
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSlotTime(slotTime);
                            setEditSlotValue(slotTime);
                          }}
                          className="px-2.5 py-0.5 rounded-full font-mono text-[13px] font-extrabold tracking-tight border transition-colors hover:border-[var(--accent)]"
                          style={{
                            background: 'var(--surface)',
                            borderColor: isNowColumn ? 'var(--accent)' : 'var(--line)',
                            color: 'var(--ink)',
                          }}
                          title={t.timeline.editTime}
                        >
                          {formatTimeDisplay(slotTime, lang)}
                        </button>
                      )}

                      {isNowColumn && (
                        <motion.span
                          initial={{ scale: 0.7, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: 0.35, ...KURATO_SPRING }}
                          className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                          style={{
                            background: 'var(--pill-active-bg)',
                            color: '#a9c8ff',
                            border: '1px solid rgba(169, 200, 255, 0.35)',
                          }}
                        >
                          {t.timeline.now}
                        </motion.span>
                      )}
                    </div>
                  </motion.div>
                </div>

                {/* ===== SLOT SUBHEADER + COLLAPSE PILL ===== */}
                <div className="relative pl-12 pr-1 pb-2.5 flex items-center justify-between">
                  {/* Vertical trunk line passing behind subheader */}
                  <svg className="absolute left-0 top-0 bottom-0 w-11 h-full pointer-events-none">
                    <motion.line
                      x1="22"
                      y1="0"
                      x2="22"
                      y2="100%"
                      stroke={allSlotDone ? 'var(--emerald)' : 'var(--rail-branch)'}
                      strokeWidth="1.9"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.35, delay: slotIdx * 0.08 + 0.2 }}
                    />
                  </svg>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: allSlotDone ? 'var(--emerald)' : 'var(--accent)' }}
                      />
                      <span>{periodLabel}</span>
                      {totalSlotMins > 0 && (
                        <>
                          <span>·</span>
                          <span>{formatDuration(totalSlotMins, lang)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {slotTasks.length === 0 && (
                      <button
                        type="button"
                        onClick={() => onRemoveEmptySlot(slotTime)}
                        className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--rose-bg)] transition-colors"
                        style={{ color: 'var(--rose)' }}
                        title={t.timeline.deleteSlot}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                    {/* KURATO-style vertical toggle pill */}
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedSlots((prev) => ({
                          ...prev,
                          [slotTime]: !prev[slotTime],
                        }))
                      }
                      className="w-6 h-6 rounded-full border flex items-center justify-center hover:bg-[var(--subtle)] transition-colors"
                      style={{
                        borderColor: 'var(--line)',
                        background: 'var(--surface)',
                        color: 'var(--muted)',
                      }}
                      title={isCollapsed ? t.timeline.expandSlot : t.timeline.collapseSlot}
                    >
                      {isCollapsed ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* ===== BRANCHED TO-DO CARDS WITH CURVED SVG CONNECTORS ===== */}
                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.28, ease: KURATO_EASE }}
                      className="flex flex-col"
                    >
                      {slotTasks.map((task, idx) => (
                        <div key={task.id} className="relative pl-12 pb-3.5">
                          {/* Curved SVG Branch into this Task Card + continuing vertical trunk */}
                          <svg className="absolute left-0 top-0 w-12 h-full overflow-visible pointer-events-none">
                            {/* Continuous vertical spine down to the next item / add button */}
                            <motion.line
                              x1="22"
                              y1="0"
                              x2="22"
                              y2="100%"
                              stroke={task.done ? 'var(--emerald)' : 'var(--rail-branch)'}
                              strokeWidth="1.9"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{
                                duration: 0.4,
                                delay: slotIdx * 0.08 + idx * 0.06 + 0.18,
                                ease: KURATO_EASE,
                              }}
                            />
                            {/* Smooth rounded curved branch forking into the left center of the card */}
                            <motion.path
                              d="M 22 10 V 26 Q 22 40 36 40 H 48"
                              fill="none"
                              stroke={task.done ? 'var(--emerald)' : 'var(--rail-branch)'}
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{
                                duration: 0.42,
                                delay: slotIdx * 0.08 + idx * 0.06 + 0.24,
                                ease: KURATO_EASE,
                              }}
                            />
                            {/* Glowing connector dot touching card edge */}
                            <motion.circle
                              cx="48"
                              cy="40"
                              r="3"
                              fill={task.done ? 'var(--emerald)' : 'var(--accent)'}
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{
                                delay: slotIdx * 0.08 + idx * 0.06 + 0.44,
                                ...KURATO_SPRING,
                              }}
                            />
                          </svg>

                          <TaskBranchCard
                            task={task}
                            index={slotIdx + idx}
                            lang={lang}
                            isFocusActive={activeFocusTaskId === task.id}
                            onToggleDone={onToggleDone}
                            onDelete={onDeleteTask}
                            onAddSubtask={onAddSubtask}
                            onToggleSubtask={onToggleSubtask}
                            onDeleteSubtask={onDeleteSubtask}
                            onStartFocus={onStartFocus}
                            onEditTask={onEditTask}
                            onToggleAlarm={onToggleAlarm}
                            onQuickReschedule={onMoveTaskToSlot}
                            onQuickDuration={onUpdateDuration}
                            onDragStartTask={(id) => setDraggingTaskId(id)}
                            onDragEndTask={() => {
                              setDraggingTaskId(null);
                              setDragOverSlot(null);
                            }}
                          />
                        </div>
                      ))}

                      {/* ===== TERMINAL CURVED BRANCH -> [ + ] ADD TO-DO (EXACTLY LIKE USER SKETCH!) ===== */}
                      <div className="relative pl-12 pt-0.5">
                        <svg className="absolute left-0 top-0 w-12 h-11 overflow-visible pointer-events-none">
                          <motion.path
                            d="M 22 0 V 14 Q 22 26 34 26 H 48"
                            fill="none"
                            stroke="var(--rail-branch)"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            initial={{ pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{
                              duration: 0.4,
                              delay: slotIdx * 0.08 + 0.3,
                              ease: KURATO_EASE,
                            }}
                          />
                        </svg>

                        <AnimatePresence mode="wait" initial={false}>
                          {addingInSlot === slotTime ? (
                            <motion.form
                              key="branch-composer"
                              initial={{ opacity: 0, y: 8, scale: 0.97 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 6, scale: 0.97 }}
                              transition={{ duration: 0.22, ease: KURATO_EASE }}
                              onSubmit={(e) => handleSubmitBranchAdd(e, slotTime)}
                              className="bento p-3.5 space-y-2.5"
                              style={{ borderColor: 'var(--accent)', borderRadius: 16 }}
                            >
                              <input
                                type="text"
                                autoFocus
                                onFocus={(e) => {
                                  const el = e.currentTarget;
                                  window.setTimeout(() => {
                                    el?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'center',
                                    });
                                  }, 260);
                                }}
                                value={branchDraft}
                                onChange={(e) => setBranchDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setAddingInSlot(null);
                                }}
                                placeholder={t.timeline.taskTitlePlaceholder}
                                className="w-full px-3 py-2 rounded-xl text-[13px] font-semibold outline-none border"
                                style={{
                                  background: 'var(--subtle)',
                                  borderColor: 'var(--line)',
                                  color: 'var(--ink)',
                                }}
                              />

                              {/* Compact Category & Priority Pickers */}
                              <div className="flex flex-wrap items-center gap-1">
                                {(Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => {
                                  const meta = CATEGORY_META[cid];
                                  const active = branchCategory === cid;
                                  return (
                                    <button
                                      key={cid}
                                      type="button"
                                      onClick={() => setBranchCategory(cid)}
                                      className="px-2 py-0.5 rounded-full text-[11px] font-bold transition-all"
                                      style={{
                                        background: active ? meta.bg : 'transparent',
                                        color: active ? meta.color : 'var(--muted)',
                                        border: `1px solid ${active ? meta.dot : 'var(--line)'}`,
                                      }}
                                    >
                                      {lang === 'vi' ? meta.labelVi : meta.labelEn}
                                    </button>
                                  );
                                })}
                              </div>

                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1">
                                  {(['low', 'medium', 'high', 'critical'] as PriorityLevel[]).map(
                                    (p) => {
                                      const pm = PRIORITY_META[p];
                                      const active = branchPriority === p;
                                      return (
                                        <button
                                          key={p}
                                          type="button"
                                          onClick={() => setBranchPriority(p)}
                                          className="px-2 py-0.5 rounded-full text-[10px] font-bold transition-all"
                                          style={{
                                            background: active ? pm.bg : 'transparent',
                                            color: active ? pm.color : 'var(--muted)',
                                            border: `1px solid ${active ? pm.color : 'var(--line)'}`,
                                          }}
                                        >
                                          {lang === 'vi' ? pm.labelVi : pm.labelEn}
                                        </button>
                                      );
                                    }
                                  )}
                                </div>

                                <div className="flex items-center gap-1 flex-wrap text-[11px] font-mono">
                                  <Clock className="w-3 h-3 shrink-0" style={{ color: 'var(--muted)' }} />
                                  {[25, 45, 60, 90].map((m) => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => {
                                        setBranchDuration(m);
                                        setBranchDurationInput(String(m));
                                      }}
                                      className="px-1.5 py-0.5 rounded-md font-bold transition-colors"
                                      style={{
                                        background:
                                          branchDuration === m
                                            ? 'var(--accent-tint)'
                                            : 'transparent',
                                        color:
                                          branchDuration === m
                                            ? 'var(--accent)'
                                            : 'var(--muted)',
                                      }}
                                    >
                                      {m}{lang === 'vi' ? 'p' : 'm'}
                                    </button>
                                  ))}
                                  <label
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg border"
                                    style={{
                                      background: ![25, 45, 60, 90].includes(branchDuration)
                                        ? 'var(--accent-tint)'
                                        : 'var(--subtle)',
                                      borderColor: ![25, 45, 60, 90].includes(branchDuration)
                                        ? 'var(--accent)'
                                        : 'var(--line)',
                                    }}
                                    title={lang === 'vi' ? 'Nhập số phút tùy ý' : 'Custom minutes'}
                                  >
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      min={1}
                                      max={720}
                                      value={branchDurationInput}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        setBranchDurationInput(raw);
                                        const v = parseInt(raw, 10);
                                        if (!Number.isNaN(v) && v >= 1) {
                                          setBranchDuration(Math.min(720, v));
                                        }
                                      }}
                                      onBlur={() => {
                                        const v = parseInt(branchDurationInput, 10);
                                        const clamped = Number.isNaN(v) ? 45 : Math.max(1, Math.min(720, v));
                                        setBranchDuration(clamped);
                                        setBranchDurationInput(String(clamped));
                                      }}
                                      aria-label={lang === 'vi' ? 'Số phút tùy ý' : 'Custom duration minutes'}
                                      className="w-11 bg-transparent text-center font-mono font-extrabold outline-none"
                                      style={{ color: 'var(--ink)' }}
                                    />
                                    <span className="text-[10px] font-bold" style={{ color: 'var(--muted)' }}>
                                      {lang === 'vi' ? 'phút' : 'min'}
                                    </span>
                                  </label>
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setAddingInSlot(null)}
                                  className="btn btn-quiet !min-h-[30px] !px-2.5 !text-xs"
                                >
                                  {t.timeline.cancel}
                                </button>
                                <button
                                  type="submit"
                                  className="btn btn-primary !min-h-[30px] !px-3.5 !text-xs"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  {t.timeline.createTask}
                                </button>
                              </div>
                            </motion.form>
                          ) : (
                            <motion.button
                              key="branch-add-btn"
                              type="button"
                              whileHover={{ scale: 1.02, x: 2 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleOpenBranchAdd(slotTime)}
                              className="group/add inline-flex items-center gap-2.5 h-10 px-3.5 rounded-2xl border border-dashed transition-colors hover:border-[var(--accent)]"
                              style={{
                                background: 'var(--surface)',
                                borderColor: 'var(--line-strong)',
                                color: 'var(--muted)',
                              }}
                            >
                              <span
                                className="w-6 h-6 rounded-lg flex items-center justify-center transition-colors group-hover/add:bg-[var(--accent)] group-hover/add:text-[#0b1730]"
                                style={{
                                  background: 'var(--accent-tint)',
                                  color: 'var(--accent)',
                                }}
                              >
                                <Plus className="w-4 h-4" strokeWidth={2.6} />
                              </span>
                              <span className="text-[12px] font-bold group-hover/add:text-[var(--ink)] transition-colors">
                                {t.timeline.addToBranch}
                              </span>
                            </motion.button>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            );
          })}

          {/* ===== END-OF-RAIL "+ ADD TIME SLOT" NODE (spawn new xx:xx branch!) ===== */}
          <div className="relative flex flex-col shrink-0 w-[260px] pr-4">
            <div className="relative h-14 flex items-center">
              <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
                <line
                  x1="0"
                  y1="28"
                  x2="22"
                  y2="28"
                  stroke="var(--rail-dashed)"
                  strokeWidth="1.8"
                  strokeDasharray="5 5"
                />
                <path
                  d="M 22 28 V 56"
                  fill="none"
                  stroke="var(--rail-dashed)"
                  strokeWidth="1.8"
                  strokeDasharray="4 4"
                />
              </svg>

              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => setCreatingSlot((v) => !v)}
                className="relative z-10 ml-[5px] w-[34px] h-[34px] rounded-full border border-dashed flex items-center justify-center transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--muted)',
                }}
                title={t.addSlot}
              >
                <Plus className="w-4 h-4" />
              </motion.button>

              <span
                className="ml-3 font-mono text-xs font-bold"
                style={{ color: 'var(--quiet)' }}
              >
                xx:xx
              </span>
            </div>

            <div className="relative pl-12 pt-1">
              <svg className="absolute left-0 top-0 w-12 h-12 overflow-visible pointer-events-none">
                <path
                  d="M 22 0 V 18 Q 22 30 34 30 H 48"
                  fill="none"
                  stroke="var(--rail-dashed)"
                  strokeWidth="1.8"
                  strokeDasharray="4 4"
                />
              </svg>

              <AnimatePresence mode="wait">
                {creatingSlot ? (
                  <motion.form
                    key="slot-form"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    onSubmit={handleCreateSlot}
                    className="bento p-3.5 space-y-2.5"
                    style={{ borderColor: 'var(--accent)', borderRadius: 16 }}
                  >
                    <label className="block text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                      {t.timeline.addBranchTitle}
                    </label>
                    <input
                      type="time"
                      autoFocus
                      value={newSlotTime}
                      onChange={(e) => setNewSlotTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl font-mono text-sm font-bold border outline-none"
                      style={{
                        background: 'var(--subtle)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--ink)',
                      }}
                    />
                    <div className="flex flex-wrap gap-1">
                      {['07:00', '11:45', '15:30', '19:00', '22:00'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNewSlotTime(preset)}
                          className="px-2 py-0.5 rounded-full font-mono text-[11px] font-bold border"
                          style={{
                            background:
                              newSlotTime === preset ? 'var(--accent-tint)' : 'transparent',
                            borderColor:
                              newSlotTime === preset ? 'var(--accent)' : 'var(--line)',
                            color:
                              newSlotTime === preset ? 'var(--accent)' : 'var(--muted)',
                          }}
                        >
                          {formatTimeDisplay(preset, lang)}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCreatingSlot(false)}
                        className="btn btn-quiet !min-h-[30px] !px-2.5 !text-xs"
                      >
                        {t.timeline.cancel}
                      </button>
                      <button
                        type="submit"
                        className="btn btn-primary !min-h-[30px] !px-3 !text-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t.addSlot}
                      </button>
                    </div>
                  </motion.form>
                ) : (
                  <motion.button
                    key="slot-btn"
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setCreatingSlot(true)}
                    className="w-full text-left p-3.5 rounded-2xl border border-dashed transition-colors hover:border-[var(--accent)]"
                    style={{
                      background: 'color-mix(in srgb, var(--surface) 75%, transparent)',
                      borderColor: 'var(--line-strong)',
                    }}
                  >
                    <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                      <Plus className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      {t.addSlot}
                    </div>
                    <p className="text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
                      {t.timeline.addBranchSub}
                    </p>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
