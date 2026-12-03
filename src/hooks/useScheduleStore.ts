import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CategoryId,
  HabitItem,
  PriorityLevel,
  ScheduleSnapshot,
  TaskItem,
} from '../types';
import { createInitialSnapshot, DAY_TEMPLATES } from '../data/seedData';
import { addDays, getTodayKey, normalizeTime, uid } from '../utils/dateUtils';

const STORAGE_KEY = 'giahuy_todolist_state_v1';

function loadSnapshot(): ScheduleSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSnapshot();
    const parsed = JSON.parse(raw) as Partial<ScheduleSnapshot>;
    if (!Array.isArray(parsed.tasks)) return createInitialSnapshot();
    return {
      tasks: parsed.tasks,
      habits: Array.isArray(parsed.habits) ? parsed.habits : createInitialSnapshot().habits,
      customSlotsByDate: parsed.customSlotsByDate ?? {},
      dayNotes: parsed.dayNotes ?? {},
    };
  } catch {
    return createInitialSnapshot();
  }
}

export interface AddTaskPayload {
  date: string;
  time: string;
  title: string;
  notes?: string;
  category?: CategoryId;
  priority?: PriorityLevel;
  durationMin?: number;
  recurringDaily?: boolean;
  alarmEnabled?: boolean;
  subtasks?: string[];
}

export function useScheduleStore() {
  const [snapshot, setSnapshot] = useState<ScheduleSnapshot>(loadSnapshot);
  const historyRef = useRef<ScheduleSnapshot[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota errors
    }
  }, [snapshot]);

  const commit = useCallback((updater: (prev: ScheduleSnapshot) => ScheduleSnapshot) => {
    setSnapshot((prev) => {
      historyRef.current = [...historyRef.current.slice(-29), prev];
      return updater(prev);
    });
  }, []);

  const undo = useCallback((): boolean => {
    const last = historyRef.current.pop();
    if (!last) return false;
    setSnapshot(last);
    return true;
  }, []);

  const addTask = useCallback(
    (payload: AddTaskPayload): TaskItem => {
      const normalizedTime = normalizeTime(payload.time);
      const task: TaskItem = {
        id: uid('task'),
        date: payload.date,
        time: normalizedTime,
        title: payload.title.trim(),
        notes: payload.notes?.trim() || undefined,
        category: payload.category ?? 'deepwork',
        priority: payload.priority ?? 'medium',
        durationMin: payload.durationMin ?? 45,
        done: false,
        recurringDaily: payload.recurringDaily ?? false,
        alarmEnabled: payload.alarmEnabled !== false,
        subtasks: (payload.subtasks ?? [])
          .filter((s) => s.trim())
          .map((s) => ({ id: uid('sub'), title: s.trim(), done: false })),
      };
      commit((prev) => ({
        ...prev,
        tasks: [...prev.tasks, task],
      }));
      return task;
    },
    [commit]
  );

  const updateTask = useCallback(
    (taskId: string, patch: Partial<TaskItem>) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                ...patch,
                time: patch.time ? normalizeTime(patch.time) : t.time,
              }
            : t
        ),
      }));
    },
    [commit]
  );

  const toggleTaskDone = useCallback(
    (taskId: string): TaskItem | undefined => {
      let updated: TaskItem | undefined;
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextDone = !t.done;
          updated = {
            ...t,
            done: nextDone,
            completedAt: nextDone ? new Date().toISOString() : undefined,
          };
          return updated;
        }),
      }));
      return updated;
    },
    [commit]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
    },
    [commit]
  );

  const moveTaskToSlot = useCallback(
    (taskId: string, targetTime: string, targetDate?: string) => {
      const norm = normalizeTime(targetTime);
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, time: norm, date: targetDate ?? t.date } : t
        ),
      }));
    },
    [commit]
  );

  const addSubtask = useCallback(
    (taskId: string, title: string) => {
      const clean = title.trim();
      if (!clean) return;
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: [...t.subtasks, { id: uid('sub'), title: clean, done: false }],
              }
            : t
        ),
      }));
    },
    [commit]
  );

  const toggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((s) =>
                  s.id === subtaskId ? { ...s, done: !s.done } : s
                ),
              }
            : t
        ),
      }));
    },
    [commit]
  );

  const deleteSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
            : t
        ),
      }));
    },
    [commit]
  );

  const addEmptySlot = useCallback(
    (date: string, rawTime: string): string => {
      const time = normalizeTime(rawTime);
      commit((prev) => {
        const existing = prev.customSlotsByDate[date] ?? [];
        if (existing.includes(time)) return prev;
        return {
          ...prev,
          customSlotsByDate: {
            ...prev.customSlotsByDate,
            [date]: [...existing, time],
          },
        };
      });
      return time;
    },
    [commit]
  );

  const renameSlotTime = useCallback(
    (date: string, oldTime: string, rawNewTime: string): string => {
      const newTime = normalizeTime(rawNewTime);
      if (newTime === oldTime) return newTime;
      commit((prev) => {
        const nextCustom = (prev.customSlotsByDate[date] ?? []).map((t) =>
          t === oldTime ? newTime : t
        );
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.date === date && t.time === oldTime ? { ...t, time: newTime } : t
          ),
          customSlotsByDate: {
            ...prev.customSlotsByDate,
            [date]: Array.from(new Set(nextCustom)),
          },
        };
      });
      return newTime;
    },
    [commit]
  );

  const removeEmptySlot = useCallback(
    (date: string, time: string) => {
      commit((prev) => ({
        ...prev,
        customSlotsByDate: {
          ...prev.customSlotsByDate,
          [date]: (prev.customSlotsByDate[date] ?? []).filter((t) => t !== time),
        },
      }));
    },
    [commit]
  );

  const toggleHabitForDate = useCallback(
    (habitId: string, date: string) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== habitId) return h;
          const exists = h.completedDates.includes(date);
          const completedDates = exists
            ? h.completedDates.filter((d) => d !== date)
            : [...h.completedDates, date];
          const streak = exists ? Math.max(0, h.streak - 1) : h.streak + 1;
          return { ...h, completedDates, streak };
        }),
      }));
    },
    [commit]
  );

  const addHabit = useCallback(
    (habit: Omit<HabitItem, 'id' | 'streak' | 'completedDates'>) => {
      commit((prev) => ({
        ...prev,
        habits: [
          ...prev.habits,
          {
            ...habit,
            id: uid('hab'),
            streak: 0,
            completedDates: [],
          },
        ],
      }));
    },
    [commit]
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
      }));
    },
    [commit]
  );

  const applyTemplate = useCallback(
    (templateId: string, date: string) => {
      const tpl = DAY_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      commit((prev) => ({
        ...prev,
        tasks: [
          ...prev.tasks,
          ...tpl.tasks.map((item) => ({
            ...item,
            id: uid('task'),
            date,
            done: false,
            subtasks: item.subtasks.map((s) => ({ ...s, id: uid('sub'), done: false })),
          })),
        ],
      }));
    },
    [commit]
  );

  const carryOverUnfinishedToToday = useCallback((): number => {
    const today = getTodayKey();
    let count = 0;
    commit((prev) => {
      const nextTasks = prev.tasks.map((t) => {
        if (!t.done && t.date < today) {
          count += 1;
          return { ...t, date: today };
        }
        return t;
      });
      return { ...prev, tasks: nextTasks };
    });
    return count;
  }, [commit]);

  const copyDayToTomorrow = useCallback(
    (date: string): number => {
      const target = addDays(date, 1);
      let count = 0;
      commit((prev) => {
        const sourceTasks = prev.tasks.filter((t) => t.date === date);
        count = sourceTasks.length;
        const cloned: TaskItem[] = sourceTasks.map((t) => ({
          ...t,
          id: uid('task'),
          date: target,
          done: false,
          completedAt: undefined,
          subtasks: t.subtasks.map((s) => ({ ...s, id: uid('sub'), done: false })),
        }));
        return { ...prev, tasks: [...prev.tasks, ...cloned] };
      });
      return count;
    },
    [commit]
  );

  const clearDay = useCallback(
    (date: string) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.date !== date),
        customSlotsByDate: { ...prev.customSlotsByDate, [date]: [] },
      }));
    },
    [commit]
  );

  const setDayNote = useCallback(
    (date: string, note: string) => {
      setSnapshot((prev) => ({
        ...prev,
        dayNotes: { ...prev.dayNotes, [date]: note },
      }));
    },
    []
  );

  const importSnapshot = useCallback(
    (incoming: ScheduleSnapshot) => {
      commit(() => incoming);
    },
    [commit]
  );

  const resetDemo = useCallback(() => {
    commit(() => createInitialSnapshot());
  }, [commit]);

  return {
    snapshot,
    undo,
    addTask,
    updateTask,
    toggleTaskDone,
    deleteTask,
    moveTaskToSlot,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    addEmptySlot,
    renameSlotTime,
    removeEmptySlot,
    toggleHabitForDate,
    addHabit,
    deleteHabit,
    applyTemplate,
    carryOverUnfinishedToToday,
    copyDayToTomorrow,
    clearDay,
    setDayNote,
    importSnapshot,
    resetDemo,
  };
}
