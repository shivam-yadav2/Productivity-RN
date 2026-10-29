import React, { Profiler, ProfilerOnRenderCallback } from 'react';

/**
 * Development-only re-render counter: how often each wrapped region re-rendered, and how
 * long React spent on it. Every few seconds of activity it logs one line to the Metro
 * console, e.g.
 *
 *   [renders 5s] Today 2× 9.1ms · Money 0× · Planner 0× · Sheets 4× 3.2ms
 *
 * which is how to check that a tap re-renders only what it should — ticking a task
 * should touch Today/Planner, not Money. In release builds this is a pass-through.
 */
const isDev = typeof __DEV__ !== 'undefined' && __DEV__;
const INTERVAL_MS = 5000;

const stats = new Map<string, { count: number; ms: number }>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  const parts: string[] = [];
  let any = false;
  stats.forEach((s, id) => {
    if (s.count > 0) any = true;
    parts.push(s.count > 0 ? `${id} ${s.count}× ${s.ms.toFixed(1)}ms` : `${id} 0×`);
    s.count = 0;
    s.ms = 0;
  });
  // eslint-disable-next-line no-console
  if (any) console.log(`[renders ${INTERVAL_MS / 1000}s] ${parts.join(' · ')}`);
}

const onRender: ProfilerOnRenderCallback = (id, _phase, actualDuration) => {
  const s = stats.get(id);
  if (!s) return;
  s.count += 1;
  s.ms += actualDuration;
  if (!timer) timer = setTimeout(flush, INTERVAL_MS);
};

export const RenderCounter: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  if (!isDev) return <>{children}</>;
  if (!stats.has(id)) stats.set(id, { count: 0, ms: 0 });
  return (
    <Profiler id={id} onRender={onRender}>
      {children}
    </Profiler>
  );
};
