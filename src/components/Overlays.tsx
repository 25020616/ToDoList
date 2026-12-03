import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  Check,
  Clock,
  Command,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  SunMoon,
  Timer,
  Undo2,
  X,
} from 'lucide-react';
import type {
  CategoryId,
  FocusSession,
  Lang,
  PriorityLevel,
  TaskItem,
  ToastAction,
} from '../types';
import { CATEGORY_META, getStrings, PRIORITY_META } from '../i18n';
import { formatTimeDisplay, getTodayKey, normalizeTime } from '../utils/dateUtils';
import { parseQuickTaskInput } from '../utils/quickParser';
import { KURATO_EASE, KURATO_SPRING } from './MotionPrimitives';

/* ============================================================================
   1. KURATO Floating Dark Undo Toast (frame_12.80s.png)
   ============================================================================ */
interface UndoToastProps {
  toast: ToastAction | null;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({ toast, onDismiss }) => {
  return (
    <div
      className="fixed inset-x-0 z-50 flex justify-center pointer-events-none px-4 top-[calc(env(safe-area-inset-top,0px)+108px)] md:top-auto md:bottom-24"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 20, scale: 0.94, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 14, scale: 0.94, filter: 'blur(4px)' }}
            transition={KURATO_SPRING}
            className="pointer-events-auto inline-flex items-center gap-3 px-4 py-2.5 rounded-full border shadow-2xl max-w-full"
            style={{
              background: 'var(--toast-bg)',
              color: 'var(--toast-ink)',
              borderColor: 'rgba(169, 200, 255, 0.28)',
              boxShadow: '0 14px 36px rgba(2, 6, 18, 0.55)',
            }}
          >
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
              style={{ background: 'rgba(169, 200, 255, 0.2)', color: '#a9c8ff' }}
            >
              <Check className="w-3 h-3" strokeWidth={3} />
            </span>
            <span className="text-xs sm:text-[13px] font-semibold truncate">{toast.message}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 transition-colors hover:brightness-110"
                style={{
                  background: 'rgba(255, 255, 255, 0.13)',
                  color: '#c6dcff',
                }}
              >
                <Undo2 className="w-3 h-3" />
                {toast.undoLabel ?? 'Undo'}
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="opacity-60 hover:opacity-100 p-0.5"
              aria-label="Close notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
   2. Floating Pomodoro / Focus Mini-Dock
   ============================================================================ */
interface FocusDockProps {
  session: FocusSession | null;
  lang: Lang;
  onToggleRun: () => void;
  onAddFiveMin: () => void;
  onReset: () => void;
  onCompleteTask: () => void;
  onClose: () => void;
}

export const FocusDock: React.FC<FocusDockProps> = ({
  session,
  lang,
  onToggleRun,
  onAddFiveMin,
  onReset,
  onCompleteTask,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {session && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.92 }}
          transition={KURATO_SPRING}
          className="fixed right-4 bottom-28 md:bottom-24 z-40 w-[300px] rounded-2xl border p-3.5 shadow-2xl"
          style={{
            background: 'var(--glass)',
            borderColor: 'rgba(169, 200, 255, 0.36)',
            backdropFilter: 'blur(22px)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {(() => {
            const mins = Math.floor(session.remainingSeconds / 60);
            const secs = session.remainingSeconds % 60;
            const pct =
              session.totalSeconds > 0
                ? ((session.totalSeconds - session.remainingSeconds) / session.totalSeconds) * 100
                : 0;
            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    Focus Pomodoro
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded-lg hover:bg-[var(--subtle)]"
                    style={{ color: 'var(--muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{session.taskTitle}</div>
                    <div
                      className="text-2xl font-mono font-extrabold tracking-tight leading-tight mt-0.5"
                      style={{ color: 'var(--ink)' }}
                    >
                      {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={onToggleRun}
                      className="w-9 h-9 rounded-full flex items-center justify-center"
                      style={{
                        background: 'linear-gradient(135deg, #b8d3ff, #7498f4)',
                        color: '#0b1730',
                      }}
                    >
                      {session.running ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onReset}
                      className="w-8 h-8 rounded-full border flex items-center justify-center hover:bg-[var(--subtle)]"
                      style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                      title="Reset"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--subtle)' }}>
                  <motion.div
                    className="h-full rounded-full"
                    animate={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    transition={{ duration: 0.35 }}
                    style={{ background: 'linear-gradient(90deg, #7498f4, #4ade80)' }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={onAddFiveMin}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full border hover:bg-[var(--subtle)]"
                    style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                  >
                    +5 {lang === 'vi' ? 'phút' : 'min'}
                  </button>
                  <button
                    type="button"
                    onClick={onCompleteTask}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full"
                    style={{ background: 'var(--emerald-bg)', color: 'var(--emerald)' }}
                  >
                    <Check className="w-3 h-3" strokeWidth={2.8} />
                    {lang === 'vi' ? 'Đánh dấu xong' : 'Complete task'}
                  </button>
                </div>
              </div>
            );
          })()}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================================
   3. Quick Add & Edit Task Modal (with Live Natural Language Parser Preview!)
   ============================================================================ */
interface TaskModalProps {
  open: boolean;
  editingTask: TaskItem | null;
  defaultDate: string;
  lang: Lang;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    date: string;
    time: string;
    title: string;
    notes?: string;
    category: CategoryId;
    priority: PriorityLevel;
    durationMin: number;
    recurringDaily: boolean;
    alarmEnabled: boolean;
  }) => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  editingTask,
  defaultDate,
  lang,
  onClose,
  onSave,
}) => {
  const t = getStrings(lang);
  const [rawTitle, setRawTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('11:45');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState<CategoryId>('deepwork');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [durationMin, setDurationMin] = useState(45);
  const [recurringDaily, setRecurringDaily] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setRawTitle(editingTask.title);
      setDate(editingTask.date);
      setTime(editingTask.time);
      setNotes(editingTask.notes ?? '');
      setCategory(editingTask.category);
      setPriority(editingTask.priority);
      setDurationMin(editingTask.durationMin);
      setRecurringDaily(!!editingTask.recurringDaily);
      setAlarmEnabled(editingTask.alarmEnabled !== false);
    } else {
      setRawTitle('');
      setDate(defaultDate);
      setTime('11:45');
      setNotes('');
      setCategory('deepwork');
      setPriority('medium');
      setDurationMin(45);
      setRecurringDaily(false);
      setAlarmEnabled(true);
    }
  }, [open, editingTask, defaultDate]);

  const parsedPreview = useMemo(() => {
    if (editingTask) return null;
    return parseQuickTaskInput(rawTitle);
  }, [rawTitle, editingTask]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawTitle.trim()) return;
    const parsed = editingTask ? null : parseQuickTaskInput(rawTitle);
    onSave({
      id: editingTask?.id,
      date,
      time: normalizeTime(parsed?.time ?? time),
      title: parsed?.title || rawTitle.trim(),
      notes: notes.trim() || undefined,
      category: parsed?.category ?? category,
      priority: parsed?.priority ?? priority,
      durationMin: parsed?.durationMin ?? durationMin,
      recurringDaily: parsed?.recurringDaily ?? recurringDaily,
      alarmEnabled,
    });
    onClose();
  };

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
          style={{ background: 'rgba(5, 10, 24, 0.68)', backdropFilter: 'blur(10px)' }}
        >
          <motion.form
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.24, ease: KURATO_EASE }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="bento w-full max-w-lg p-5 md:p-6 space-y-4 rounded-b-none sm:rounded-[20px] rounded-t-3xl max-h-[90dvh] overflow-y-auto thin-scroll"
            style={{
              borderColor: 'var(--line-strong)',
              boxShadow: 'var(--shadow-lg)',
              paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto -mt-1 mb-1" style={{ background: 'var(--line-strong)' }} />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                {editingTask
                  ? lang === 'vi'
                    ? 'Chỉnh sửa công việc'
                    : 'Edit task'
                  : t.quickAdd}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--subtle)]"
                style={{ color: 'var(--muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                autoFocus
                value={rawTitle}
                onChange={(e) => setRawTitle(e.target.value)}
                placeholder={t.timeline.taskTitlePlaceholder}
                className="w-full px-4 py-3 rounded-xl text-sm font-bold border outline-none focus:border-[var(--accent)]"
                style={{
                  background: 'var(--subtle)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />

              {/* Live Smart Parser Preview Chips */}
              {!editingTask &&
                parsedPreview &&
                (parsedPreview.time ||
                  parsedPreview.durationMin ||
                  parsedPreview.priority ||
                  parsedPreview.category) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span style={{ color: 'var(--muted)' }}>
                      {lang === 'vi' ? 'Tự nhận diện:' : 'Auto-parsed:'}
                    </span>
                    {parsedPreview.time && (
                      <span
                        className="px-2 py-0.5 rounded-full font-mono"
                        style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                      >
                        ⏰ {parsedPreview.time}
                      </span>
                    )}
                    {parsedPreview.durationMin && (
                      <span
                        className="px-2 py-0.5 rounded-full font-mono"
                        style={{ background: 'var(--subtle)', color: 'var(--ink)' }}
                      >
                        ⏱ {parsedPreview.durationMin}m
                      </span>
                    )}
                    {parsedPreview.priority && (
                      <span
                        className="px-2 py-0.5 rounded-full"
                        style={{
                          background: PRIORITY_META[parsedPreview.priority].bg,
                          color: PRIORITY_META[parsedPreview.priority].color,
                        }}
                      >
                        ⚡{' '}
                        {lang === 'vi'
                          ? PRIORITY_META[parsedPreview.priority].labelVi
                          : PRIORITY_META[parsedPreview.priority].labelEn}
                      </span>
                    )}
                    {parsedPreview.category && (
                      <span
                        className="px-2 py-0.5 rounded-full"
                        style={{
                          background: CATEGORY_META[parsedPreview.category].bg,
                          color: CATEGORY_META[parsedPreview.category].color,
                        }}
                      >
                        {lang === 'vi'
                          ? CATEGORY_META[parsedPreview.category].labelVi
                          : CATEGORY_META[parsedPreview.category].labelEn}
                      </span>
                    )}
                  </div>
                )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--muted)' }}>
                  {lang === 'vi' ? 'Ngày' : 'Date'}
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold border outline-none"
                  style={{
                    background: 'var(--subtle)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--muted)' }}>
                  {lang === 'vi' ? 'Mốc giờ' : 'Time'}
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold border outline-none"
                  style={{
                    background: 'var(--subtle)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--muted)' }}>
                  {lang === 'vi' ? 'Thời lượng (phút)' : 'Duration (min)'}
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Math.max(5, Number(e.target.value) || 30))}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold border outline-none"
                  style={{
                    background: 'var(--subtle)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--muted)' }}>
                {lang === 'vi' ? 'Ghi chú' : 'Notes'}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  lang === 'vi' ? 'Chi tiết cần nhớ cho mốc giờ này...' : 'Helpful details for this slot...'
                }
                className="w-full px-3.5 py-2 rounded-xl text-xs font-medium border outline-none resize-none"
                style={{
                  background: 'var(--subtle)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => {
                  const meta = CATEGORY_META[cid];
                  const active = category === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setCategory(cid)}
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

              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex gap-1.5">
                  {(['low', 'medium', 'high', 'critical'] as PriorityLevel[]).map((p) => {
                    const pm = PRIORITY_META[p];
                    const active = priority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className="px-2.5 py-1 rounded-full text-xs font-bold border"
                        style={{
                          background: active ? pm.bg : 'transparent',
                          borderColor: active ? pm.color : 'var(--line)',
                          color: active ? pm.color : 'var(--muted)',
                        }}
                      >
                        {lang === 'vi' ? pm.labelVi : pm.labelEn}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alarmEnabled}
                      onChange={(e) => setAlarmEnabled(e.target.checked)}
                      className="accent-[#7498f4]"
                    />
                    <span style={{ color: 'var(--accent)' }}>
                      {lang === 'vi' ? 'Báo thức đến giờ' : 'Alarm alert'}
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recurringDaily}
                      onChange={(e) => setRecurringDaily(e.target.checked)}
                      className="accent-[#7498f4]"
                    />
                    <span style={{ color: 'var(--muted)' }}>
                      {lang === 'vi' ? 'Lặp mỗi ngày' : 'Daily recurring'}
                    </span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
              <button type="button" onClick={onClose} className="btn btn-quiet">
                {t.timeline.cancel}
              </button>
              <button type="submit" className="btn btn-primary">
                <Plus className="w-4 h-4" />
                {editingTask ? t.timeline.save : t.timeline.createTask}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================================
   4. Command Palette (giahuydevtrai signature Ctrl+K / ⌘K overlay)
   ============================================================================ */
interface CommandPaletteProps {
  open: boolean;
  tasks: TaskItem[];
  lang: Lang;
  onClose: () => void;
  onSelectTaskDate: (dateKey: string) => void;
  onQuickCreate: (rawText: string) => void;
  onJumpToday: () => void;
  onToggleTheme: () => void;
  onExportIcs: () => void;
  onApplyDefaultTemplate: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  tasks,
  lang,
  onClose,
  onSelectTaskDate,
  onQuickCreate,
  onJumpToday,
  onToggleTheme,
  onExportIcs,
  onApplyDefaultTemplate,
}) => {
  const t = getStrings(lang);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const matchingTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks.slice(0, 6);
    return tasks
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.time.includes(q) ||
          item.date.includes(q) ||
          (item.notes ?? '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [tasks, query]);

  const quickActions = [
    {
      id: 'today',
      label: lang === 'vi' ? 'Quay về ngày hôm nay' : 'Jump to Today',
      hint: getTodayKey(),
      icon: Calendar,
      run: () => {
        onJumpToday();
        onClose();
      },
    },
    {
      id: 'theme',
      label: lang === 'vi' ? 'Chuyển giao diện Tối / Sáng' : 'Toggle Dark / Light Theme',
      hint: 'Alt+T',
      icon: SunMoon,
      run: () => {
        onToggleTheme();
        onClose();
      },
    },
    {
      id: 'template',
      label: lang === 'vi' ? 'Áp dụng mẫu "Ngày học & Code"' : 'Apply "Uni & Deep Code" template',
      hint: '6 slots',
      icon: Sparkles,
      run: () => {
        onApplyDefaultTemplate();
        onClose();
      },
    },
    {
      id: 'ics',
      label: t.insights.exportIcs,
      hint: '.ics',
      icon: Clock,
      run: () => {
        onExportIcs();
        onClose();
      },
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[11vh] px-4"
          style={{ background: 'rgba(5, 10, 24, 0.68)', backdropFilter: 'blur(10px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: KURATO_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="bento w-full max-w-xl p-4 space-y-3"
            style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-lg)' }}
          >
            <div
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border"
              style={{ background: 'var(--subtle)', borderColor: 'var(--line-strong)' }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onClose();
                  if (e.key === 'Enter' && query.trim()) {
                    onQuickCreate(query);
                    onClose();
                  }
                }}
                placeholder={t.searchPlaceholder}
                className="flex-1 bg-transparent text-sm font-semibold outline-none"
                style={{ color: 'var(--ink)' }}
              />
              <kbd className="kbd-cap">ESC</kbd>
            </div>

            {query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onQuickCreate(query);
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-left border transition-colors hover:border-[var(--accent)]"
                style={{ background: 'var(--accent-tint)', borderColor: 'rgba(169,200,255,0.3)' }}
              >
                <span className="inline-flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--accent)' }}>
                  <Plus className="w-4 h-4" />
                  {lang === 'vi' ? `Thêm nhanh: "${query.trim()}"` : `Quick schedule: "${query.trim()}"`}
                </span>
                <kbd className="kbd-cap">Enter</kbd>
              </button>
            )}

            <div className="max-h-[46vh] overflow-y-auto thin-scroll space-y-3 pr-0.5">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider px-2 mb-1.5" style={{ color: 'var(--muted)' }}>
                  {lang === 'vi' ? 'Lệnh nhanh' : 'Quick actions'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {quickActions.map((act) => {
                    const Icon = act.icon;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={act.run}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left hover:bg-[var(--subtle)] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-bold min-w-0 truncate">
                          <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                          <span className="truncate">{act.label}</span>
                        </span>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--muted)' }}>
                          {act.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider px-2 mb-1.5" style={{ color: 'var(--muted)' }}>
                  {lang === 'vi' ? 'Lịch trình khớp' : 'Matching tasks'} ({matchingTasks.length})
                </div>
                <div className="space-y-1">
                  {matchingTasks.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTaskDate(item.date);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left hover:bg-[var(--subtle)] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: CATEGORY_META[item.category].dot }}
                        />
                        <span className="text-xs font-bold truncate">{item.title}</span>
                      </div>
                      <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--muted)' }}>
                        {item.date} · {formatTimeDisplay(item.time, lang)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              className="pt-2.5 border-t flex items-center justify-between text-[11px]"
              style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Command className="w-3.5 h-3.5" />
                {lang === 'vi'
                  ? 'Mẹo: gõ "14h30 Ôn bài 60p !high #study" rồi Enter'
                  : 'Tip: type "14:30 Study 60m !high #study" and press Enter'}
              </span>
              <span className="font-mono">← / → · T · Ctrl+Z</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
