import React, { useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  CalendarPlus,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Download,
  Flame,
  Layers,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CategoryId, Lang, ScheduleSnapshot } from '../types';
import { CATEGORY_META, getStrings } from '../i18n';
import { DAY_TEMPLATES } from '../data/seedData';
import { addDays, formatFullDate, getTodayKey, parseDateKey } from '../utils/dateUtils';
import { AnimatedNumber, BlurHeading, KURATO_EASE } from './MotionPrimitives';

interface InsightsViewProps {
  selectedDate: string;
  snapshot: ScheduleSnapshot;
  lang: Lang;
  onApplyTemplate: (templateId: string) => void;
  onExportIcs: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onCopyMarkdown: () => void;
  onResetDemo: () => void;
  onClearDay: () => void;
  onSelectDateAndJump: (dateKey: string) => void;
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  selectedDate,
  snapshot,
  lang,
  onApplyTemplate,
  onExportIcs,
  onExportJson,
  onImportJson,
  onCopyMarkdown,
  onResetDemo,
  onClearDay,
  onSelectDateAndJump,
}) => {
  const t = getStrings(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const todayKey = getTodayKey();

  const stats = useMemo(() => {
    const all = snapshot.tasks;
    const totalDone = all.filter((x) => x.done).length;
    const totalHours = all.reduce((acc, x) => acc + x.durationMin, 0) / 60;
    const uniqueDays = new Set(all.map((x) => x.date)).size;

    const last7Keys = new Set(Array.from({ length: 7 }, (_, i) => addDays(todayKey, -i)));
    const last7Tasks = all.filter((x) => last7Keys.has(x.date));
    const rate7 =
      last7Tasks.length > 0
        ? Math.round((last7Tasks.filter((x) => x.done).length / last7Tasks.length) * 100)
        : 0;

    // Last 14 days bar chart data
    const chart14 = Array.from({ length: 14 }, (_, idx) => {
      const dateKey = addDays(todayKey, idx - 9);
      const dayTasks = all.filter((x) => x.date === dateKey);
      const done = dayTasks.filter((x) => x.done).length;
      return {
        dateKey,
        dayNum: parseDateKey(dateKey).getDate(),
        total: dayTasks.length,
        done,
        isToday: dateKey === todayKey,
      };
    });

    const byCat = (Object.keys(CATEGORY_META) as CategoryId[]).map((cid) => {
      const items = all.filter((x) => x.category === cid);
      return {
        id: cid,
        count: items.length,
        done: items.filter((x) => x.done).length,
        minutes: items.reduce((a, b) => a + b.durationMin, 0),
      };
    });

    const maxBar = Math.max(4, ...chart14.map((c) => c.total));
    return { totalDone, totalHours, uniqueDays, rate7, chart14, byCat, maxBar };
  }, [snapshot.tasks, todayKey]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: KURATO_EASE }}
      className="space-y-5"
    >
      <div>
        <BlurHeading
          text={t.insights.title}
          className="text-2xl md:text-3xl font-extrabold tracking-tight"
        />
        <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
          {t.insights.subtitle}
        </p>
      </div>

      {/* 4 Signature giahuydevtrai KPI Bento Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bento bento-hero p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center justify-between text-xs font-bold opacity-85">
            <span>{t.insights.weeklyRate}</span>
            <Flame className="w-4 h-4 text-[#a9c8ff]" />
          </div>
          <div className="text-3xl md:text-4xl font-extrabold tracking-tight">
            <AnimatedNumber value={stats.rate7} suffix="%" />
          </div>
        </div>

        <div className="bento bento-interactive p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--muted)' }}>
            <span>{t.insights.totalDone}</span>
            <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
          </div>
          <div className="text-3xl md:text-4xl font-extrabold tracking-tight">
            <AnimatedNumber value={stats.totalDone} />
          </div>
        </div>

        <div className="bento bento-interactive p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--muted)' }}>
            <span>{t.insights.focusLogged}</span>
            <Clock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          </div>
          <div className="text-3xl md:text-4xl font-extrabold tracking-tight">
            <AnimatedNumber value={stats.totalHours} decimals={1} suffix={lang === 'vi' ? 'g' : 'h'} />
          </div>
        </div>

        <div className="bento bento-interactive p-5 flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--muted)' }}>
            <span>{t.insights.activeDays}</span>
            <Layers className="w-4 h-4" style={{ color: 'var(--violet)' }} />
          </div>
          <div className="text-3xl md:text-4xl font-extrabold tracking-tight">
            <AnimatedNumber value={stats.uniqueDays} />
          </div>
        </div>
      </div>

      {/* Momentum Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="bento p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold">{t.insights.last14Days}</h3>
            <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              {lang === 'vi' ? 'Nhấn vào cột để mở ngày đó' : 'Tap any bar to open that day'}
            </span>
          </div>

          <div className="grid grid-cols-14 gap-1.5 items-end h-44 pt-4">
            {stats.chart14.map((bar, idx) => {
              const totalH = bar.total > 0 ? Math.max(14, (bar.total / stats.maxBar) * 100) : 6;
              const doneH = bar.total > 0 ? (bar.done / bar.total) * 100 : 0;
              return (
                <button
                  key={bar.dateKey}
                  type="button"
                  onClick={() => onSelectDateAndJump(bar.dateKey)}
                  className="group flex flex-col items-center justify-end h-full gap-1.5"
                  title={`${formatFullDate(bar.dateKey, lang)}: ${bar.done}/${bar.total}`}
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${totalH}%` }}
                      transition={{ duration: 0.45, delay: idx * 0.03, ease: KURATO_EASE }}
                      className="w-full max-w-[26px] rounded-t-xl rounded-b-md overflow-hidden relative flex flex-col justify-end border transition-transform group-hover:scale-y-105"
                      style={{
                        background: 'var(--subtle)',
                        borderColor: bar.isToday ? 'var(--accent)' : 'var(--line)',
                      }}
                    >
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${doneH}%` }}
                        transition={{ duration: 0.52, delay: idx * 0.03 + 0.12, ease: KURATO_EASE }}
                        className="w-full"
                        style={{
                          background: bar.isToday
                            ? 'linear-gradient(180deg, #b8d3ff, #7498f4)'
                            : 'linear-gradient(180deg, rgba(116,152,244,0.85), rgba(74,222,128,0.8))',
                        }}
                      />
                    </motion.div>
                  </div>
                  <span
                    className="text-[10px] font-mono font-bold"
                    style={{ color: bar.isToday ? 'var(--accent)' : 'var(--muted)' }}
                  >
                    {bar.dayNum}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="bento p-5 lg:col-span-5 space-y-4">
          <h3 className="text-base font-extrabold">{t.insights.byCategory}</h3>
          <div className="space-y-3">
            {stats.byCat.map((row, idx) => {
              const meta = CATEGORY_META[row.id];
              const totalAll = Math.max(1, snapshot.tasks.length);
              const pct = Math.round((row.count / totalAll) * 100);
              return (
                <div key={row.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: meta.dot }} />
                      {lang === 'vi' ? meta.labelVi : meta.labelEn}
                    </span>
                    <span className="font-mono" style={{ color: 'var(--muted)' }}>
                      {row.done}/{row.count} · {pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--subtle)' }}>
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: pct / 100 }}
                      transition={{ duration: 0.5, delay: idx * 0.06, ease: KURATO_EASE }}
                      className="h-full rounded-full"
                      style={{ transformOrigin: 'left', background: meta.dot }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* One-Tap Routine Templates + Backup / Calendar Export */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="bento p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              {t.insights.dailyTemplates}
            </h3>
            <span className="text-xs font-mono font-semibold" style={{ color: 'var(--muted)' }}>
              {selectedDate}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {DAY_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl p-4 border flex flex-col justify-between gap-3"
                style={{ background: 'var(--surface-raised)', borderColor: 'var(--line)' }}
              >
                <div>
                  <div className="text-sm font-extrabold">
                    {lang === 'vi' ? tpl.nameVi : tpl.nameEn}
                  </div>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--muted)' }}>
                    {lang === 'vi' ? tpl.descriptionVi : tpl.descriptionEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onApplyTemplate(tpl.id)}
                  className="btn btn-subtle !min-h-[32px] !text-xs w-full"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  {t.insights.applyToSelected}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Backup & ICS Calendar Sync */}
        <div className="bento p-5 lg:col-span-5 space-y-4">
          <h3 className="text-base font-extrabold">{t.insights.exportTools}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button type="button" onClick={onExportIcs} className="btn btn-primary w-full">
              <Download className="w-4 h-4" />
              {t.insights.exportIcs}
            </button>
            <button type="button" onClick={onCopyMarkdown} className="btn btn-secondary w-full">
              <ClipboardCopy className="w-4 h-4" />
              {t.insights.copyMarkdown}
            </button>
            <button type="button" onClick={onExportJson} className="btn btn-secondary w-full">
              <Download className="w-4 h-4" />
              {t.insights.exportJson}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn btn-secondary w-full"
            >
              <Upload className="w-4 h-4" />
              {t.insights.importJson}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJson(file);
                e.target.value = '';
              }}
            />
          </div>

          <div
            className="pt-3 border-t flex items-center justify-between gap-2 flex-wrap"
            style={{ borderColor: 'var(--line)' }}
          >
            <button
              type="button"
              onClick={onResetDemo}
              className="btn btn-quiet !text-xs !min-h-[32px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.insights.resetDemo}
            </button>
            <button
              type="button"
              onClick={onClearDay}
              className="btn btn-quiet !text-xs !min-h-[32px]"
              style={{ color: 'var(--rose)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.insights.clearDay}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
