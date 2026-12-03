import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Flame,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CategoryId, HabitItem, Lang, TaskItem } from '../types';
import { CATEGORY_META, getStrings, PRIORITY_META } from '../i18n';
import { formatTimeDisplay } from '../utils/dateUtils';
import {
  BlurHeading,
  KURATO_EASE,
  KURATO_SPRING,
  PrioritySegments,
} from './MotionPrimitives';

interface PrioritiesHabitsViewProps {
  selectedDate: string;
  tasks: TaskItem[];
  habits: HabitItem[];
  lang: Lang;
  onToggleTaskDone: (task: TaskItem) => void;
  onDeleteTask: (task: TaskItem) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleHabit: (habit: HabitItem, dateKey: string) => void;
  onAddHabit: (habit: Omit<HabitItem, 'id' | 'streak' | 'completedDates'>) => void;
  onDeleteHabit: (habit: HabitItem) => void;
  onOpenNewTask: () => void;
}

/**
 * KURATO Allergies-inspired Priority & Habit Verification View.
 * Features the iconic alert banner, 4-bar intensity meter, and morphing Verify button
 * that collapses smoothly while its sibling action button widens to fill the row!
 */
export const PrioritiesHabitsView: React.FC<PrioritiesHabitsViewProps> = ({
  selectedDate,
  tasks,
  habits,
  lang,
  onToggleTaskDone,
  onDeleteTask,
  onAddSubtask,
  onToggleHabit,
  onAddHabit,
  onDeleteHabit,
  onOpenNewTask,
}) => {
  const t = getStrings(lang);
  const [subTab, setSubTab] = useState<'habits' | 'urgent'>('habits');
  const [addingHabit, setAddingHabit] = useState(false);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitSub, setHabitSub] = useState('');
  const [habitCat, setHabitCat] = useState<CategoryId>('deepwork');
  const [habitIntensity, setHabitIntensity] = useState<1 | 2 | 3 | 4>(3);

  const [subtaskTargetId, setSubtaskTargetId] = useState<string | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');

  const urgentTasks = useMemo(() => {
    const rank = { critical: 4, high: 3, medium: 2, low: 1 };
    return tasks
      .filter((item) => item.date === selectedDate || item.priority === 'critical' || item.priority === 'high')
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return rank[b.priority] - rank[a.priority];
      })
      .slice(0, 9);
  }, [tasks, selectedDate]);

  const criticalPending = useMemo(
    () => tasks.filter((item) => !item.done && item.priority === 'critical'),
    [tasks]
  );

  const verifiedHabitsToday = habits.filter((h) => h.completedDates.includes(selectedDate)).length;

  const submitHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    onAddHabit({
      title: habitTitle.trim(),
      subtitle: habitSub.trim() || (lang === 'vi' ? 'Thói quen hằng ngày' : 'Daily routine'),
      category: habitCat,
      intensity: habitIntensity,
      defaultTime: '09:00',
    });
    setHabitTitle('');
    setHabitSub('');
    setAddingHabit(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: KURATO_EASE }}
      className="space-y-5"
    >
      {/* Top Heading + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <BlurHeading
            text={t.priorities.title}
            className="text-2xl md:text-3xl font-extrabold tracking-tight"
          />
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            {t.priorities.subtitle} · {verifiedHabitsToday}/{habits.length}{' '}
            {t.priorities.verified.toLowerCase()}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSubTab('habits');
              setAddingHabit((v) => !v);
            }}
            className="btn btn-secondary !rounded-full"
          >
            <Plus className="w-4 h-4" />
            {t.priorities.addHabit}
          </button>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="btn btn-primary !rounded-full"
          >
            <Sparkles className="w-4 h-4" />
            {t.quickAdd}
          </button>
        </div>
      </div>

      {/* Sub-tab Bar with Sliding Underline (KURATO Allergies / Reaction log style) */}
      <div className="flex items-center gap-6 border-b" style={{ borderColor: 'var(--line)' }}>
        {(
          [
            { id: 'habits', label: t.priorities.tabHabits, count: habits.length },
            { id: 'urgent', label: t.priorities.tabUrgent, count: urgentTasks.length },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className="relative pb-3 text-sm font-bold inline-flex items-center gap-2 transition-colors"
              style={{ color: active ? 'var(--ink)' : 'var(--muted)' }}
            >
              <span>{tab.label}</span>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold"
                style={{
                  background: active ? 'var(--accent-tint)' : 'var(--subtle)',
                  color: active ? 'var(--accent)' : 'var(--muted)',
                }}
              >
                {tab.count}
              </span>
              {active && (
                <motion.span
                  layoutId="prio-subtab-underline"
                  transition={KURATO_SPRING}
                  className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full"
                  style={{ background: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Priority Alert Banner (KURATO Severe Banner) */}
      <div
        className="rounded-2xl p-4 border flex items-start gap-3.5"
        style={{
          background:
            criticalPending.length > 0 ? 'var(--rose-bg)' : 'var(--emerald-bg)',
          borderColor:
            criticalPending.length > 0
              ? 'rgba(251, 113, 133, 0.34)'
              : 'rgba(74, 222, 128, 0.28)',
        }}
      >
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{
            background: criticalPending.length > 0 ? 'var(--rose)' : 'var(--emerald)',
            color: '#0a0e18',
          }}
        >
          {criticalPending.length > 0 ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <Check className="w-4 h-4" strokeWidth={3} />
          )}
        </div>
        <div className="min-w-0">
          <div
            className="text-sm font-extrabold"
            style={{ color: criticalPending.length > 0 ? 'var(--rose)' : 'var(--emerald)' }}
          >
            {criticalPending.length > 0
              ? `${t.priorities.bannerTitle}: ${criticalPending[0].title}`
              : t.priorities.bannerTitle}
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ink)', opacity: 0.85 }}>
            {criticalPending.length > 0
              ? lang === 'vi'
                ? `Bạn còn ${criticalPending.length} đầu việc ở mức Rất gấp (${criticalPending[0].date} · ${formatTimeDisplay(criticalPending[0].time, lang)}). Hoàn thành sớm để giữ nhịp ngày!`
                : `${criticalPending.length} critical task(s) pending (${criticalPending[0].date} · ${criticalPending[0].time}). Complete early to keep momentum clean!`
              : t.priorities.bannerEmpty}
          </p>
        </div>
      </div>

      {/* Add New Habit Inline Drawer */}
      <AnimatePresence>
        {addingHabit && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: KURATO_EASE }}
            onSubmit={submitHabit}
            className="overflow-hidden"
          >
            <div className="bento p-5 space-y-3" style={{ borderColor: 'var(--accent)' }}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  autoFocus
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Tên thói quen (VD: Code 60 phút không sao nhãng)'
                      : 'Habit title (e.g. 60m distraction-free coding)'
                  }
                  className="px-3.5 py-2.5 rounded-xl text-sm font-semibold border outline-none"
                  style={{
                    background: 'var(--subtle)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
                <input
                  type="text"
                  value={habitSub}
                  onChange={(e) => setHabitSub(e.target.value)}
                  placeholder={
                    lang === 'vi' ? 'Ghi chú ngắn / khung giờ gợi ý' : 'Short subtitle / preferred time'
                  }
                  className="px-3.5 py-2.5 rounded-xl text-sm font-semibold border outline-none"
                  style={{
                    background: 'var(--subtle)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => {
                    const meta = CATEGORY_META[cid];
                    const active = habitCat === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => setHabitCat(cid)}
                        className="px-2.5 py-1 rounded-full text-xs font-bold border"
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

                <div className="flex items-center gap-1.5">
                  {([1, 2, 3, 4] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setHabitIntensity(lvl)}
                      className="px-2.5 py-1 rounded-full text-xs font-bold border"
                      style={{
                        background:
                          habitIntensity === lvl ? 'var(--accent-tint)' : 'transparent',
                        borderColor:
                          habitIntensity === lvl ? 'var(--accent)' : 'var(--line)',
                        color: habitIntensity === lvl ? 'var(--accent)' : 'var(--muted)',
                      }}
                    >
                      {t.priorities.intensityLabels[lvl - 1]}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingHabit(false)}
                    className="btn btn-quiet !min-h-[34px]"
                  >
                    {t.timeline.cancel}
                  </button>
                  <button type="submit" className="btn btn-primary !min-h-[34px]">
                    <Plus className="w-4 h-4" />
                    {t.timeline.save}
                  </button>
                </div>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Cards Grid (KURATO Allergies 3-column card layout with morphing Verify button!) */}
      {subTab === 'habits' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {habits.map((habit, idx) => {
            const cat = CATEGORY_META[habit.category];
            const verified = habit.completedDates.includes(selectedDate);
            const intensityColors = ['#7498f4', '#fbbf24', '#fb923c', '#fb7185'];
            return (
              <motion.article
                key={habit.id}
                layout
                initial={{ opacity: 0, y: 14, filter: 'blur(5px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{
                  duration: 0.4,
                  delay: idx * 0.05,
                  ease: KURATO_EASE,
                  layout: KURATO_SPRING,
                }}
                className="bento bento-interactive p-5 flex flex-col justify-between gap-4"
                style={{
                  borderColor:
                    habit.intensity === 4 && !verified
                      ? 'rgba(251, 113, 133, 0.38)'
                      : verified
                        ? 'rgba(74, 222, 128, 0.34)'
                        : 'var(--line)',
                }}
              >
                <div className="space-y-3">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                        style={{ background: cat.bg, color: cat.color }}
                      >
                        <Flame className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[0.95rem] font-extrabold leading-snug">
                          {habit.title}
                        </h3>
                        <p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                          {habit.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Morphing Verified / Unverified Pill */}
                    <motion.button
                      type="button"
                      layout
                      onClick={() => onToggleHabit(habit, selectedDate)}
                      whileTap={{ scale: 0.92 }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0"
                      style={{
                        background: verified ? 'var(--emerald-bg)' : 'var(--amber-bg)',
                        color: verified ? 'var(--emerald)' : 'var(--amber)',
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: verified ? 'var(--emerald)' : 'var(--amber)' }}
                      />
                      {verified ? t.priorities.verified : t.priorities.unverified}
                    </motion.button>
                  </div>

                  {habit.notes && (
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                      {habit.notes}
                    </p>
                  )}

                  {/* 4-Bar Intensity Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{t.priorities.intensityLabels[habit.intensity - 1]}</span>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                        {t.priorities.bumpStreak}: {habit.streak} {t.metrics.days}
                      </span>
                    </div>
                    <PrioritySegments
                      segments={habit.intensity}
                      activeColor={intensityColors[habit.intensity - 1]}
                    />
                  </div>
                </div>

                {/* KURATO Morphing Footer Row (Verify button collapses while Streak pill expands!) */}
                <div className="flex items-center gap-2 pt-1">
                  <motion.button
                    layout
                    transition={KURATO_SPRING}
                    type="button"
                    onClick={() => onToggleHabit(habit, selectedDate)}
                    className="flex-1 h-9 px-3 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors hover:border-[var(--line-strong)]"
                    style={{
                      background: 'var(--subtle)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    <Flame className="w-3.5 h-3.5" style={{ color: 'var(--amber)' }} />
                    <span>
                      {verified
                        ? `${t.priorities.bumpStreak}: ${habit.streak} ${t.metrics.days} ✓`
                        : `${t.priorities.bumpStreak}: ${habit.streak} ${t.metrics.days}`}
                    </span>
                  </motion.button>

                  <AnimatePresence initial={false} mode="popLayout">
                    {!verified && (
                      <motion.button
                        key="verify-habit"
                        layout
                        initial={{ opacity: 0, scale: 0.84, width: 0 }}
                        animate={{ opacity: 1, scale: 1, width: 'auto' }}
                        exit={{ opacity: 0, scale: 0.78, width: 0, paddingLeft: 0, paddingRight: 0 }}
                        transition={KURATO_SPRING}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.94 }}
                        type="button"
                        onClick={() => onToggleHabit(habit, selectedDate)}
                        className="h-9 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 overflow-hidden whitespace-nowrap"
                        style={{
                          background: 'linear-gradient(135deg, #b8d3ff, #7498f4)',
                          color: '#0b1730',
                          boxShadow: '0 4px 14px rgba(116, 152, 244, 0.3)',
                        }}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        {t.priorities.verifyBtn}
                      </motion.button>
                    )}
                  </AnimatePresence>

                  <motion.button
                    layout
                    type="button"
                    onClick={() => onDeleteHabit(habit)}
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--rose-bg)] shrink-0 transition-colors"
                    style={{ color: 'var(--rose)' }}
                    aria-label="Delete habit"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.article>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {urgentTasks.map((task, idx) => {
            const cat = CATEGORY_META[task.category];
            const prio = PRIORITY_META[task.priority];
            return (
              <motion.article
                key={task.id}
                layout
                initial={{ opacity: 0, y: 14, filter: 'blur(5px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{
                  duration: 0.38,
                  delay: idx * 0.045,
                  ease: KURATO_EASE,
                  layout: KURATO_SPRING,
                }}
                className="bento bento-interactive p-5 flex flex-col justify-between gap-4"
                style={{
                  borderColor:
                    task.priority === 'critical' && !task.done
                      ? 'rgba(251, 113, 133, 0.42)'
                      : task.done
                        ? 'rgba(74, 222, 128, 0.32)'
                        : 'var(--line)',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-1.5"
                        style={{ background: cat.bg, color: cat.color }}
                      >
                        {task.date} · {formatTimeDisplay(task.time, lang)}
                      </span>
                      <h3
                        className="text-[0.95rem] font-extrabold leading-snug"
                        style={{
                          textDecoration: task.done ? 'line-through' : 'none',
                          color: task.done ? 'var(--muted)' : 'var(--ink)',
                        }}
                      >
                        {task.title}
                      </h3>
                    </div>

                    <motion.button
                      type="button"
                      layout
                      onClick={() => onToggleTaskDone(task)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0"
                      style={{
                        background: task.done ? 'var(--emerald-bg)' : 'var(--amber-bg)',
                        color: task.done ? 'var(--emerald)' : 'var(--amber)',
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: task.done ? 'var(--emerald)' : 'var(--amber)' }}
                      />
                      {task.done ? t.priorities.verified : t.timeline.pendingBadge}
                    </motion.button>
                  </div>

                  {task.notes && (
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                      {task.notes}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <div className="text-xs font-bold" style={{ color: prio.color }}>
                      {lang === 'vi' ? prio.labelVi : prio.labelEn}
                    </div>
                    <PrioritySegments segments={prio.segments} activeColor={prio.color} />
                  </div>

                  {subtaskTargetId === task.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (subtaskDraft.trim()) {
                          onAddSubtask(task.id, subtaskDraft);
                          setSubtaskDraft('');
                          setSubtaskTargetId(null);
                        }
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={subtaskDraft}
                        onChange={(e) => setSubtaskDraft(e.target.value)}
                        placeholder={t.timeline.subtaskPlaceholder}
                        className="flex-1 px-2.5 py-1.5 rounded-xl text-xs border outline-none"
                        style={{
                          background: 'var(--subtle)',
                          borderColor: 'var(--accent)',
                          color: 'var(--ink)',
                        }}
                      />
                      <button
                        type="submit"
                        className="px-2.5 rounded-xl text-xs font-bold"
                        style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                      >
                        +
                      </button>
                    </form>
                  )}
                </div>

                {/* KURATO Morphing Footer */}
                <div className="flex items-center gap-2 pt-1">
                  <motion.button
                    layout
                    transition={KURATO_SPRING}
                    type="button"
                    onClick={() =>
                      setSubtaskTargetId((curr) => (curr === task.id ? null : task.id))
                    }
                    className="flex-1 h-9 px-3 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    style={{
                      background: 'var(--subtle)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.priorities.logStep}
                  </motion.button>

                  <AnimatePresence initial={false} mode="popLayout">
                    {!task.done && (
                      <motion.button
                        key="verify-task"
                        layout
                        initial={{ opacity: 0, scale: 0.84, width: 0 }}
                        animate={{ opacity: 1, scale: 1, width: 'auto' }}
                        exit={{ opacity: 0, scale: 0.78, width: 0, paddingLeft: 0, paddingRight: 0 }}
                        transition={KURATO_SPRING}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.94 }}
                        type="button"
                        onClick={() => onToggleTaskDone(task)}
                        className="h-9 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 overflow-hidden whitespace-nowrap"
                        style={{
                          background: 'linear-gradient(135deg, #b8d3ff, #7498f4)',
                          color: '#0b1730',
                        }}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        {t.priorities.verifyBtn}
                      </motion.button>
                    )}
                  </AnimatePresence>

                  <motion.button
                    layout
                    type="button"
                    onClick={() => onDeleteTask(task)}
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--rose-bg)] shrink-0"
                    style={{ color: 'var(--rose)' }}
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
