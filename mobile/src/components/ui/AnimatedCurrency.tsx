import React, { useEffect, useRef, useState } from 'react';
import { Text, TextProps } from 'react-native';
import { formatCurrency } from '../../utils/currency';
import { useReducedMotion } from '../../utils/motion';

interface AnimatedCurrencyProps extends TextProps {
  valueMinor: number;
  currency?: string;
  options?: { showSymbol?: boolean; showDecimals?: boolean; compact?: boolean };
  /** Tween length, ms. Default 600. */
  durationMs?: number;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** Minimum time between painted steps of the count. */
const MIN_STEP_MS = 32;

/**
 * Currency text that rolls from its previous value to the new one instead of
 * snapping — the little flourish iOS gives balances and totals.
 */
export const AnimatedCurrency: React.FC<AnimatedCurrencyProps> = ({
  valueMinor,
  currency,
  options,
  durationMs = 600,
  ...textProps
}) => {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(valueMinor);
  const fromRef = useRef(valueMinor);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (reduced || durationMs <= 0) {
      setDisplay(valueMinor);
      fromRef.current = valueMinor;
      return;
    }

    const from = fromRef.current;
    const to = valueMinor;
    if (from === to) return;

    const start = Date.now();
    let lastPaint = 0;
    const tick = () => {
      const now = Date.now();
      const t = Math.min(1, (now - start) / durationMs);
      // Each step is a React render on the JS thread, and this runs right after a save —
      // exactly when the JS thread is busiest. ~30 steps a second still reads as a smooth
      // count; the final value is always painted.
      if (t === 1 || now - lastPaint >= MIN_STEP_MS) {
        lastPaint = now;
        setDisplay(from + (to - from) * easeOutCubic(t));
      }
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = valueMinor;
    };
  }, [valueMinor, durationMs, reduced]);

  return <Text {...textProps}>{formatCurrency(Math.round(display), currency, options)}</Text>;
};
