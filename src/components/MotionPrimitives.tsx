import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

export const KURATO_EASE = [0.22, 1, 0.36, 1] as const;

export const KURATO_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

export const SOFT_SPRING = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 28,
  mass: 0.85,
};

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Smooth KURATO-style animated rolling counter that eases from previous value
 * to target value on initial mount and whenever switching days/filters.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  durationMs = 560,
  className,
}) => {
  const [display, setDisplay] = useState<number>(0);
  const prevRef = useRef<number>(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out matching KURATO's crisp settle
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (endVal - startVal) * eased;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface RollingDigitBoxProps {
  value: string;
  label: string;
  accent?: boolean;
}

/**
 * KURATO Visits-style dark pill countdown block with smooth vertical digit roll.
 */
export const RollingDigitBox: React.FC<RollingDigitBoxProps> = ({ value, label, accent }) => {
  return (
    <div
      className="relative overflow-hidden rounded-2xl px-4 py-3.5 border flex flex-col justify-between min-h-[82px]"
      style={{
        background: accent
          ? 'linear-gradient(145deg, rgba(35, 62, 111, 0.85), rgba(20, 34, 62, 0.95))'
          : 'var(--subtle)',
        borderColor: accent ? 'rgba(169, 200, 255, 0.34)' : 'var(--line)',
      }}
    >
      <div className="h-9 overflow-hidden relative flex items-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: 20, opacity: 0, filter: 'blur(3px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: -20, opacity: 0, filter: 'blur(3px)' }}
            transition={{ duration: 0.32, ease: KURATO_EASE }}
            className="text-3xl font-extrabold tracking-tight"
            style={{
              fontVariantNumeric: 'tabular-nums',
              color: accent ? '#eef4ff' : 'var(--ink)',
            }}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </div>
      <span
        className="text-[11px] font-semibold uppercase tracking-wider mt-1"
        style={{ color: accent ? 'rgba(205, 224, 255, 0.78)' : 'var(--muted)' }}
      >
        {label}
      </span>
    </div>
  );
};

interface BlurHeadingProps {
  text: string;
  className?: string;
}

/**
 * KURATO tab-switch heading wipe/blur reveal (words slide & unblur cleanly).
 */
export const BlurHeading: React.FC<BlurHeadingProps> = ({ text, className }) => {
  const words = text.split(' ');
  return (
    <motion.h2
      key={text}
      className={className}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.045 } },
      }}
    >
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          className="inline-block mr-[0.26em]"
          variants={{
            hidden: { opacity: 0, y: 8, filter: 'blur(5px)' },
            visible: {
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
              transition: { duration: 0.38, ease: KURATO_EASE },
            },
          }}
        >
          {word}
        </motion.span>
      ))}
    </motion.h2>
  );
};

interface PrioritySegmentsProps {
  segments: 1 | 2 | 3 | 4;
  activeColor: string;
  compact?: boolean;
}

/**
 * 4-bar segmented intensity meter inspired by KURATO's Allergy severity cards.
 */
export const PrioritySegments: React.FC<PrioritySegmentsProps> = ({
  segments,
  activeColor,
  compact = false,
}) => {
  const barColors = ['#7498f4', '#fbbf24', '#fb923c', '#fb7185'];
  return (
    <div className={`grid grid-cols-4 gap-1 ${compact ? 'w-24' : 'w-full'}`}>
      {[0, 1, 2, 3].map((idx) => {
        const active = idx < segments;
        const fill = idx === segments - 1 ? activeColor : barColors[idx];
        return (
          <div
            key={idx}
            className={`${compact ? 'h-1.5' : 'h-2'} rounded-full overflow-hidden`}
            style={{ background: 'var(--line)' }}
          >
            <motion.div
              className="h-full rounded-full"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: active ? 1 : 0 }}
              transition={{
                duration: 0.42,
                delay: idx * 0.06,
                ease: KURATO_EASE,
              }}
              style={{
                transformOrigin: 'left center',
                background: fill,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
