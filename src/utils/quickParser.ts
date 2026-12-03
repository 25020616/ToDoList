import type { CategoryId, PriorityLevel } from '../types';
import { normalizeTime } from './dateUtils';

export interface ParsedQuickTask {
  title: string;
  time?: string;
  durationMin?: number;
  priority?: PriorityLevel;
  category?: CategoryId;
  recurringDaily?: boolean;
}

/**
 * Natural quick-add parser supporting Vietnamese & English shorthand:
 * Examples:
 *  - "11h45 Ăn trưa 45p !low #personal"
 *  - "14:30 Ôn giải tích 90m !high #study"
 *  - "07:00 Chạy bộ 30m #health daily"
 *  - "20:00 Fix bug deployment !critical #work"
 */
export function parseQuickTaskInput(raw: string): ParsedQuickTask {
  let text = raw.trim();
  const result: ParsedQuickTask = { title: '' };

  // 1. Time (e.g. 11:45, 11h45, 7h30, 9h)
  const timeMatch = text.match(/(?:^|\s)(\d{1,2})(?:[:h](\d{2})|h)(?=\s|$)/i);
  if (timeMatch) {
    const hh = Number(timeMatch[1]);
    const mm = timeMatch[2] ? Number(timeMatch[2]) : 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      result.time = normalizeTime(`${hh}:${mm}`);
      text = text.replace(timeMatch[0], ' ').trim();
    }
  }

  // 2. Duration (e.g. 45m, 45p, 1h, 1.5h, 90min)
  const durMatch = text.match(/(?:^|\s)(\d+(?:\.\d+)?)(m|min|mins|p|phut|phút|h|hr|hrs|g|gio|giờ)(?=\s|$)/i);
  if (durMatch) {
    const val = parseFloat(durMatch[1]);
    const unit = durMatch[2].toLowerCase();
    if (['h', 'hr', 'hrs', 'g', 'gio', 'giờ'].includes(unit)) {
      result.durationMin = Math.max(5, Math.min(480, Math.round(val * 60)));
    } else {
      result.durationMin = Math.max(5, Math.min(480, Math.round(val)));
    }
    text = text.replace(durMatch[0], ' ').trim();
  }

  // 3. Priority (!low, !med, !medium, !high, !gap, !critical, !urgent, !!!)
  const prioMatch = text.match(/(?:^|\s)(!critical|!urgent|!gap|!gấp|!high|!cao|!med|!medium|!vua|!vừa|!low|!nhe|!nhẹ|!!!|!!)(?=\s|$)/i);
  if (prioMatch) {
    const p = prioMatch[1].toLowerCase();
    if (['!critical', '!urgent', '!gap', '!gấp', '!!!'].includes(p)) {
      result.priority = 'critical';
    } else if (['!high', '!cao', '!!'].includes(p)) {
      result.priority = 'high';
    } else if (['!med', '!medium', '!vua', '!vừa'].includes(p)) {
      result.priority = 'medium';
    } else {
      result.priority = 'low';
    }
    text = text.replace(prioMatch[0], ' ').trim();
  }

  // 4. Category (#work, #deepwork, #study, #hoc, #personal, #health, #errands)
  const catMatch = text.match(/(?:^|\s)#([a-zA-Z0-9_-]+)/);
  if (catMatch) {
    const tag = catMatch[1].toLowerCase();
    if (['work', 'deepwork', 'code', 'dev'].includes(tag)) result.category = 'deepwork';
    else if (['study', 'hoc', 'uni', 'uet', 'learn'].includes(tag)) result.category = 'study';
    else if (['health', 'gym', 'run', 'fit', 'sk'].includes(tag)) result.category = 'health';
    else if (['errands', 'shop', 'cho', 'viec'].includes(tag)) result.category = 'errands';
    else if (['personal', 'life', 'me', 'home'].includes(tag)) result.category = 'personal';
    text = text.replace(catMatch[0], ' ').trim();
  }

  // 5. Recurring keyword
  const recMatch = text.match(/(?:^|\s)(@daily|@hangngay|@everyday)(?=\s|$)/i);
  if (recMatch) {
    result.recurringDaily = true;
    text = text.replace(recMatch[0], ' ').trim();
  }

  result.title = text.replace(/\s+/g, ' ').trim();
  return result;
}
