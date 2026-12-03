import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BellOff,
  BellRing,
  Check,
  Clock,
  GripVertical,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
  Pencil,
} from 'lucide-react';
import type { Lang, TaskItem } from '../types';
import { CATEGORY_META, getStrings, PRIORITY_META } from '../i18n';
import { formatDuration } from '../utils/dateUtils';
import { KURATO_EASE, KURATO_SPRING, PrioritySegments } from './MotionPrimitives';

interface TaskBranchCardProps {
  task: TaskItem;
  index: number;
  lang: Lang;
  isFocusActive: boolean;
  onToggleDone: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onStartFocus: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onToggleAlarm?: (task: TaskItem) => void;
  onQuickReschedule?: (taskId: string, newTime: string) => void;
  onQuickDuration?: (taskId: string, durationMin: number) => void;
  onDragStartTask?: (taskId: string) => void;
  onDragEndTask?: () => void;
}

export const TaskBranchCard: React.FC<TaskBranchCardProps> = ({
  task,
  index,
  lang,
  isFocusActive,
  onToggleDone,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onStartFocus,
  onEditTask,
  onToggleAlarm,
  onQuickReschedule,
  onQuickDuration,
  onDragStartTask,
  onDragEndTask,
}) => {
  const t = getStrings(lang);
  const cat = CATEGORY_META[task.category];
  const prio = PRIORITY_META[task.priority];

  const [addingSub, setAddingSub] = useState(false);
  const [subDraft, setSubDraft] = useState('');
  const [movingTime, setMovingTime] = useState(false);
  const [moveDraft, setMoveDraft] = useState(task.time);
  const [durDraft, setDurDraft] = useState(String(task.durationMin));

  const subDone = task.subtasks.filter((s) => s.done).length;
  const subTotal = task.subtasks.length;
  const subPct = subTotal > 0 ? Math.round((subDone / subTotal) * 100) : task.done ? 100 : 0;

  const submitSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subDraft.trim()) return;
    onAddSubtask(task.id, subDraft);
    setSubDraft('');
    setAddingSub(false);
  };

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, scale: 0.94, filter: 'blur(4px)' }}
      transition={{
        duration: 0.42,
        delay: Math.min(index * 0.06, 0.28),
        ease: KURATO_EASE,
        layout: KURATO_SPRING,
      }}
      draggable
      onDragStart={(e) => {
        const ev = e as unknown as React.DragEvent;
        if (ev.dataTransfer) {
          ev.dataTransfer.setData('text/plain', task.id);
          ev.dataTransfer.effectAllowed = 'move';
        }
        onDragStartTask?.(task.id);
      }}
      onDragEnd={() => onDragEndTask?.()}
      className="bento bento-interactive group relative p-4 select-none"
      style={{
        borderRadius: 18,
        borderColor: isFocusActive
          ? 'var(--accent)'
          : task.done
            ? 'rgba(74, 222, 128, 0.28)'
            : 'var(--line)',
        boxShadow: isFocusActive
          ? '0 0 0 2px rgba(169, 200, 255, 0.25), var(--shadow)'
          : undefined,
      }}
    >
      {/* Top Meta Row */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold"
            style={{ background: cat.bg, color: cat.color }}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: cat.dot }} />
            {lang === 'vi' ? cat.labelVi : cat.labelEn}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!onQuickReschedule && !onQuickDuration) return;
              setMoveDraft(task.time);
              setDurDraft(String(task.durationMin));
              setMovingTime((v) => !v);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors hover:text-[var(--ink)]"
            style={{ background: 'var(--subtle)', color: 'var(--muted)' }}
            title={lang === 'vi' ? 'Chạm để đổi thời lượng hoặc dời mốc giờ' : 'Tap to change duration or time slot'}
          >
            <Clock className="w-3 h-3" />
            {formatDuration(task.durationMin, lang)}
          </button>
          {onToggleAlarm && !task.done && (
            <button
              type="button"
              onClick={() => onToggleAlarm(task)}
              className="inline-flex items-center justify-center w-5 h-5 rounded-full transition-colors"
              style={{
                background: task.alarmEnabled !== false ? 'var(--accent-tint)' : 'var(--subtle)',
                color: task.alarmEnabled !== false ? 'var(--accent)' : 'var(--quiet)',
              }}
              title={
                task.alarmEnabled !== false
                  ? lang === 'vi'
                    ? 'Báo thức: Đang bật (nhấn để tắt)'
                    : 'Alarm: On (tap to mute)'
                  : lang === 'vi'
                    ? 'Báo thức: Đang tắt (nhấn để bật)'
                    : 'Alarm: Muted (tap to enable)'
              }
            >
              {task.alarmEnabled !== false ? (
                <BellRing className="w-3 h-3" />
              ) : (
                <BellOff className="w-3 h-3" />
              )}
            </button>
          )}
          {task.recurringDaily && (
            <span
              className="inline-flex items-center justify-center w-5 h-5 rounded-full"
              style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
              title={lang === 'vi' ? 'Lặp hằng ngày' : 'Daily recurring'}
            >
              <Repeat className="w-3 h-3" />
            </span>
          )}
        </div>

        {/* KURATO Morphing Status Pill (click to toggle) */}
        <div className="flex items-center gap-1 shrink-0">
          <motion.button
            type="button"
            layout
            onClick={() => onToggleDone(task)}
            whileTap={{ scale: 0.92 }}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors"
            style={{
              background: task.done ? 'var(--emerald-bg)' : 'var(--amber-bg)',
              color: task.done ? 'var(--emerald)' : 'var(--amber)',
            }}
            title={task.done ? (lang === 'vi' ? 'Nhấn để mở lại' : 'Click to reopen') : undefined}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: task.done ? 'var(--emerald)' : 'var(--amber)' }}
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={task.done ? 'done' : 'pending'}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                {task.done ? t.timeline.verifiedBadge : t.timeline.pendingBadge}
              </motion.span>
            </AnimatePresence>
          </motion.button>

          <span
            className="opacity-0 group-hover:opacity-60 transition-opacity cursor-grab active:cursor-grabbing p-0.5"
            title={t.timeline.dragHint}
          >
            <GripVertical className="w-3.5 h-3.5" style={{ color: 'var(--muted)' }} />
          </span>
        </div>
      </div>

      {/* Title & Notes */}
      <div className="mb-3">
        <div className="flex items-start justify-between gap-2">
          <h4
            className="text-[0.94rem] font-bold leading-snug tracking-[-0.015em] transition-colors"
            style={{
              color: task.done ? 'var(--muted)' : 'var(--ink)',
              textDecoration: task.done ? 'line-through' : 'none',
            }}
          >
            {task.title}
          </h4>
          <button
            type="button"
            onClick={() => onEditTask(task)}
            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity p-1 rounded-lg hover:bg-[var(--subtle)] shrink-0"
            style={{ color: 'var(--muted)' }}
            aria-label="Edit task"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>
        {task.notes && (
          <p className="text-[12px] leading-relaxed mt-1" style={{ color: 'var(--muted)' }}>
            {task.notes}
          </p>
        )}
      </div>

      {/* Priority Bar + Subtask Progress */}
      <div className="mb-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span style={{ color: prio.color }}>
            {lang === 'vi' ? prio.labelVi : prio.labelEn}
          </span>
          {subTotal > 0 && (
            <span style={{ color: 'var(--muted)' }}>
              {subDone}/{subTotal} · {subPct}%
            </span>
          )}
        </div>
        <PrioritySegments segments={prio.segments} activeColor={prio.color} />

        {/* Subtasks List */}
        {subTotal > 0 && (
          <div className="pt-1.5 space-y-1.5">
            <div
              className="h-1 w-full rounded-full overflow-hidden"
              style={{ background: 'var(--subtle)' }}
            >
              <motion.div
                className="h-full rounded-full"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: subPct / 100 }}
                transition={{ duration: 0.45, ease: KURATO_EASE }}
                style={{
                  transformOrigin: 'left center',
                  background:
                    subPct === 100
                      ? 'var(--emerald)'
                      : 'linear-gradient(90deg, var(--accent-deep), var(--accent))',
                }}
              />
            </div>

            <ul className="space-y-1 pt-0.5">
              {task.subtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center justify-between gap-2 group/sub text-[12px]"
                >
                  <button
                    type="button"
                    onClick={() => onToggleSubtask(task.id, sub.id)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1 py-0.5"
                  >
                    <motion.span
                      animate={{
                        backgroundColor: sub.done ? 'var(--emerald)' : 'transparent',
                        borderColor: sub.done ? 'var(--emerald)' : 'var(--line-strong)',
                        scale: sub.done ? [1, 1.18, 1] : 1,
                      }}
                      transition={{ duration: 0.2 }}
                      className="w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0"
                    >
                      {sub.done && <Check className="w-2.5 h-2.5 text-[#081511]" strokeWidth={3} />}
                    </motion.span>
                    <span
                      className="truncate transition-colors"
                      style={{
                        color: sub.done ? 'var(--quiet)' : 'var(--ink)',
                        textDecoration: sub.done ? 'line-through' : 'none',
                      }}
                    >
                      {sub.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSubtask(task.id, sub.id)}
                    className="opacity-0 group-hover/sub:opacity-80 hover:opacity-100 p-0.5 rounded"
                    style={{ color: 'var(--muted)' }}
                    aria-label="Remove subtask"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Mobile-Friendly 1-Tap Quick Duration & Reschedule Drawer */}
      <AnimatePresence initial={false}>
        {movingTime && (onQuickReschedule || onQuickDuration) && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: KURATO_EASE }}
            onSubmit={(e) => {
              e.preventDefault();
              if (onQuickReschedule && moveDraft && moveDraft !== task.time) {
                onQuickReschedule(task.id, moveDraft);
              }
              const parsedDur = parseInt(durDraft, 10);
              if (onQuickDuration && !Number.isNaN(parsedDur) && parsedDur >= 1) {
                const clamped = Math.max(1, Math.min(720, parsedDur));
                if (clamped !== task.durationMin) {
                  onQuickDuration(task.id, clamped);
                }
              }
              setMovingTime(false);
            }}
            className="overflow-hidden mb-3"
          >
            <div
              className="rounded-xl p-2.5 border space-y-2"
              style={{ background: 'var(--subtle)', borderColor: 'var(--accent)' }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                    {lang === 'vi' ? 'Giờ:' : 'Time:'}
                  </span>
                  <input
                    type="time"
                    value={moveDraft}
                    onChange={(e) => setMoveDraft(e.target.value)}
                    className="bg-transparent font-mono font-bold outline-none text-xs"
                    style={{ color: 'var(--ink)' }}
                  />
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                    {lang === 'vi' ? 'Thời lượng:' : 'Dur:'}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={720}
                    value={durDraft}
                    onChange={(e) => setDurDraft(e.target.value)}
                    className="w-14 px-1.5 py-0.5 rounded-lg text-center font-mono font-extrabold border outline-none"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--ink)',
                    }}
                  />
                  <span className="text-[11px] font-bold" style={{ color: 'var(--muted)' }}>
                    {lang === 'vi' ? 'p' : 'm'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex items-center gap-1">
                  {[15, 25, 45, 60, 90, 120].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurDraft(String(m))}
                      className="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold border"
                      style={{
                        background:
                          Number(durDraft) === m ? 'var(--accent-tint)' : 'transparent',
                        borderColor:
                          Number(durDraft) === m ? 'var(--accent)' : 'var(--line)',
                        color: Number(durDraft) === m ? 'var(--accent)' : 'var(--muted)',
                      }}
                    >
                      {m}{lang === 'vi' ? 'p' : 'm'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold"
                    style={{ background: 'var(--accent)', color: '#0b1730' }}
                  >
                    {t.timeline.save}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovingTime(false)}
                    className="p-1 rounded-lg"
                    style={{ color: 'var(--muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Inline Subtask Composer */}
      <AnimatePresence initial={false}>
        {addingSub && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: KURATO_EASE }}
            onSubmit={submitSubtask}
            className="overflow-hidden mb-3"
          >
            <div
              className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 border"
              style={{ background: 'var(--subtle)', borderColor: 'var(--line-strong)' }}
            >
              <input
                type="text"
                autoFocus
                value={subDraft}
                onChange={(e) => setSubDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setAddingSub(false);
                    setSubDraft('');
                  }
                }}
                placeholder={t.timeline.subtaskPlaceholder}
                className="flex-1 min-w-0 bg-transparent text-[12px] outline-none"
                style={{ color: 'var(--ink)' }}
              />
              <button
                type="submit"
                className="px-2 py-0.5 rounded-lg text-[11px] font-bold"
                style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
              >
                +
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* KURATO Signature Morphing Footer: Verify/Done collapses while Add Subtask smoothly expands */}
      <div className="flex items-center gap-1.5 pt-1">
        <motion.button
          layout
          type="button"
          onClick={() => setAddingSub((v) => !v)}
          transition={KURATO_SPRING}
          className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-full text-[11.5px] font-bold border transition-colors whitespace-nowrap"
          style={{
            background: 'var(--subtle)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>
            {task.done
              ? t.timeline.addSubtask
              : lang === 'vi'
                ? 'Việc con'
                : 'Subtask'}
          </span>
        </motion.button>

        <AnimatePresence initial={false} mode="popLayout">
          {!task.done && (
            <motion.button
              key="complete-morph-btn"
              layout
              type="button"
              initial={{ opacity: 0, scale: 0.84, width: 0 }}
              animate={{ opacity: 1, scale: 1, width: 'auto' }}
              exit={{ opacity: 0, scale: 0.78, width: 0, paddingLeft: 0, paddingRight: 0 }}
              transition={KURATO_SPRING}
              whileHover={{ scale: 1.025 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => onToggleDone(task)}
              className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded-full text-[11.5px] font-extrabold shrink-0 overflow-hidden whitespace-nowrap"
              style={{
                background: 'linear-gradient(135deg, #b8d3ff, #7498f4)',
                color: '#0b1730',
                boxShadow: '0 3px 12px rgba(116, 152, 244, 0.28)',
              }}
            >
              <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
              <span>{t.timeline.completeBtn}</span>
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          layout
          type="button"
          onClick={() => onStartFocus(task)}
          whileTap={{ scale: 0.9 }}
          className="w-8 h-8 rounded-full flex items-center justify-center border shrink-0 transition-colors"
          style={{
            background: isFocusActive ? 'var(--accent-tint)' : 'var(--subtle)',
            borderColor: isFocusActive ? 'var(--accent)' : 'var(--line)',
            color: isFocusActive ? 'var(--accent)' : 'var(--muted)',
          }}
          title={t.timeline.startFocus}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
        </motion.button>

        <motion.button
          layout
          type="button"
          onClick={() => onDelete(task)}
          whileTap={{ scale: 0.9 }}
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--rose-bg)]"
          style={{ color: 'var(--rose)' }}
          title={lang === 'vi' ? 'Xóa việc này' : 'Delete task'}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </motion.button>
      </div>
    </motion.article>
  );
};
