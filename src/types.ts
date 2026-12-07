export type ThemeMode = 'dark' | 'light';
export type Lang = 'vi' | 'en';
export type TabId = 'timeline' | 'upnext' | 'priorities' | 'insights';
export type TimelineViewMode = 'timeline' | 'list';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';
export type CategoryId = 'deepwork' | 'study' | 'personal' | 'health' | 'errands';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskItem {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  title: string;
  notes?: string;
  category: CategoryId;
  priority: PriorityLevel;
  durationMin: number;
  done: boolean;
  completedAt?: string;
  subtasks: Subtask[];
  recurringDaily?: boolean;
  pinned?: boolean;
  alarmEnabled?: boolean;
}

export interface CustomRingtoneMeta {
  id: string;
  name: string;
  artist: string;
  artworkUrl?: string;
  source: 'spotify' | 'local';
  spotifyUrl?: string;
  startSec: number;
  endSec: number;
  totalDurationSec: number;
  iosSoundFile: string;
}

export interface NotificationSettings {
  enabled: boolean;
  alarmMode: 'chime' | 'burst';
  leadMinutes: 0 | 5 | 10 | 15;
  soundEnabled: boolean;
  ringtoneMode: 'builtin' | 'custom';
  customRingtone?: CustomRingtoneMeta;
}

export interface RingingAlarm {
  task: TaskItem;
  triggeredAt: number;
}

export interface IntervalAlarmConfig {
  enabled: boolean;
  workMinutes: number;
  breakMinutes: number;
  autoLoop: boolean;
  label: string;
  activeHoursOnly: boolean;
  activeStartHour: number;
  activeEndHour: number;
  phase: 'idle' | 'work' | 'break';
  phaseStartedAt?: number;
  phaseEndsAt?: number;
  cyclesCompleted: number;
}

export interface RingingIntervalAlarm {
  finishedPhase: 'work' | 'break';
  workMinutes: number;
  breakMinutes: number;
  label: string;
  triggeredAt: number;
}

export interface HabitItem {
  id: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  intensity: 1 | 2 | 3 | 4; // 4-bar meter like KURATO
  streak: number;
  completedDates: string[]; // YYYY-MM-DD[]
  defaultTime: string;
  notes?: string;
}

export interface DayTemplate {
  id: string;
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  descriptionEn: string;
  tasks: Array<Omit<TaskItem, 'id' | 'date' | 'done' | 'completedAt'>>;
}

export interface ToastAction {
  id: string;
  message: string;
  tone?: 'default' | 'success' | 'warning';
  undoLabel?: string;
  onUndo?: () => void;
}

export interface FocusSession {
  taskId: string;
  taskTitle: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
}

export interface ScheduleSnapshot {
  tasks: TaskItem[];
  habits: HabitItem[];
  customSlotsByDate: Record<string, string[]>;
  dayNotes: Record<string, string>;
}
