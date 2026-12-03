import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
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
  const dt = new Date(
    y,
    m - 1,
    d,
    Math.floor(minutesFromMidnight / 60),
    minutesFromMidnight % 60,
    0
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

async function saveOrShareTextFile(filename: string, content: string, mimeType: string) {
  if (Capacitor.isNativePlatform()) {
    try {
      const written = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: filename,
        url: written.uri,
      });
      return;
    } catch {
      // Fall back to web download
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadIcsForDate(dateKey: string, tasks: TaskItem[]) {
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
    if (task.alarmEnabled !== false) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(task.title)}`);
      lines.push('TRIGGER:PT0M');
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  await saveOrShareTextFile(
    `todolist-${dateKey}.ics`,
    lines.join('\r\n'),
    'text/calendar;charset=utf-8'
  );
}

export async function downloadJsonBackup(snapshot: ScheduleSnapshot) {
  const payload = {
    app: 'todolist.giahuydevtrai.online',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: snapshot,
  };
  await saveOrShareTextFile(
    `giahuy-todolist-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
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
