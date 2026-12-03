import type { Lang, ScheduleSnapshot, TaskItem } from '../types';
import { formatFullDate, timeToMinutes } from './dateUtils';

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsStamp(dateKey: string, minutesFromMidnight: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d, Math.floor(minutesFromMidnight / 60), minutesFromMidnight % 60, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

export function downloadIcsForDate(dateKey: string, tasks: TaskItem[]) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gia Huy ToDoList//Daily Timeline//EN',
    'CALSCALE:GREGORIAN',
  ];

  const sorted = [...tasks].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  for (const task of sorted) {
    const startMin = timeToMinutes(task.time);
    const endMin = startMin + Math.max(15, task.durationMin || 30);
    const descParts = [];
    if (task.notes) descParts.push(task.notes);
    if (task.subtasks.length > 0) {
      descParts.push(
        task.subtasks.map((s) => `[${s.done ? 'x' : ' '}] ${s.title}`).join('\n')
      );
    }
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${task.id}@todolist.giahuydevtrai.online`);
    lines.push(`DTSTART:${toIcsStamp(dateKey, startMin)}`);
    lines.push(`DTEND:${toIcsStamp(dateKey, endMin)}`);
    lines.push(`SUMMARY:${escapeIcsText(task.title)}`);
    if (descParts.length) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n\n'))}`);
    }
    lines.push(`STATUS:${task.done ? 'COMPLETED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `todolist-${dateKey}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadJsonBackup(snapshot: ScheduleSnapshot) {
  const payload = {
    app: 'todolist.giahuydevtrai.online',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: snapshot,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `giahuy-todolist-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatDayMarkdown(dateKey: string, tasks: TaskItem[], lang: Lang): string {
  const sorted = [...tasks].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  const heading = `# ${formatFullDate(dateKey, lang)}`;
  const doneCount = sorted.filter((t) => t.done).length;
  const summary =
    lang === 'vi'
      ? `Tiến độ: ${doneCount}/${sorted.length} việc đã hoàn thành`
      : `Progress: ${doneCount}/${sorted.length} tasks completed`;

  const grouped = new Map<string, TaskItem[]>();
  for (const t of sorted) {
    const arr = grouped.get(t.time) || [];
    arr.push(t);
    grouped.set(t.time, arr);
  }

  const sections: string[] = [heading, summary, ''];
  for (const [time, list] of grouped.entries()) {
    sections.push(`## ${time}`);
    for (const item of list) {
      sections.push(`- [${item.done ? 'x' : ' '}] **${item.title}** (${item.durationMin}m)`);
      for (const sub of item.subtasks) {
        sections.push(`  - [${sub.done ? 'x' : ' '}] ${sub.title}`);
      }
    }
    sections.push('');
  }
  return sections.join('\n');
}
