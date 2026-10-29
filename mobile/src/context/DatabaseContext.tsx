import React, { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { dbEngine, DatabaseTables, TableName } from '../database/db';
import { refreshAndroidWidgets } from '../widgets/refreshWidgets';
import { audioService } from '../services/audioService';

/**
 * Pinned widgets are redrawn through a native call per widget. Doing that on every write
 * meant an import or a burst of edits hammered the bridge; widgets are ambient UI where
 * a second of lag is invisible, so they get their own coarse debounce.
 */
const WIDGET_REFRESH_DEBOUNCE_MS = 1500;

/**
 * Builds the next snapshot, giving fresh references ONLY to tables that changed.
 *
 * The engine mutates each table's record map in place (`db.tasks[id] = task`), so a table
 * whose contents changed keeps its old object identity unless it is re-spread — which is
 * why anything keyed on `db.someTable` needs a new reference to notice. The inverse
 * matters just as much for speed: carrying UNCHANGED tables over by reference is what
 * lets `useDatabaseTables` skip a component whose tables were not touched.
 */
function applyDirtyTables(
  previous: DatabaseTables,
  current: DatabaseTables,
  dirty: Set<TableName>
): DatabaseTables {
  if (dirty.size === 0) return previous;

  const next = { ...previous } as DatabaseTables;
  dirty.forEach((table) => {
    if (table === 'settings') {
      next.settings = current.settings;
      return;
    }
    (next as any)[table] = { ...(current as any)[table] };
  });
  return next;
}

/** Full clone — for load and manual refresh, where everything is considered new. */
function cloneTables(tables: DatabaseTables): DatabaseTables {
  const out = {} as DatabaseTables;
  (Object.keys(tables) as TableName[]).forEach((table) => {
    (out as any)[table] =
      table === 'settings' ? tables.settings : { ...(tables as any)[table] };
  });
  return out;
}

/**
 * The snapshot store, outside React.
 *
 * It used to be React state in the provider and handed down through one context. A
 * context re-renders EVERY consumer whenever its value changes, so any write anywhere —
 * ticking one habit — re-rendered every component that read the database: all mounted
 * tabs (hidden ones too), every closed sheet, and App itself, which then re-rendered
 * everything below it. With an external store each component subscribes through
 * `useSyncExternalStore` and re-renders only when what it reads actually changed.
 */
let snapshot: DatabaseTables = dbEngine.getTables();
let ready = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => snapshot;
const getReady = () => ready;

function refresh() {
  snapshot = cloneTables(dbEngine.getTables());
  emit();
}

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const widgetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;

    const scheduleWidgetRefresh = () => {
      if (widgetTimer.current) return;
      widgetTimer.current = setTimeout(() => {
        widgetTimer.current = null;
        refreshAndroidWidgets();
      }, WIDGET_REFRESH_DEBOUNCE_MS);
    };

    dbEngine.init().then(() => {
      if (isMounted) {
        snapshot = cloneTables(dbEngine.getTables());
        ready = true;
        emit();
      }
      audioService.syncFromSettings(dbEngine.getTables().settings);
    });

    const unsubscribe = dbEngine.subscribe((dirty) => {
      if (isMounted) {
        const next = applyDirtyTables(snapshot, dbEngine.getTables(), dirty);
        if (next !== snapshot) {
          snapshot = next;
          emit();
        }
      }
      // Sound/haptic playback reads cached flags rather than the database on every tap,
      // so they only need refreshing when settings actually changed.
      if (dirty.has('settings')) {
        audioService.syncFromSettings(dbEngine.getTables().settings);
      }
      scheduleWidgetRefresh();
    });

    return () => {
      isMounted = false;
      unsubscribe();
      if (widgetTimer.current) clearTimeout(widgetTimer.current);
    };
  }, []);

  return <>{children}</>;
};

/**
 * The whole database. Re-renders on EVERY write anywhere in the app — prefer
 * `useDatabaseTables([...])` naming only the tables the component reads.
 */
export function useDatabase(): { db: DatabaseTables; isReady: boolean; refresh: () => void } {
  const db = useSyncExternalStore(subscribeStore, getSnapshot);
  const isReady = useSyncExternalStore(subscribeStore, getReady);
  return useMemo(() => ({ db, isReady, refresh }), [db, isReady]);
}

/** Whether the database has loaded. Re-renders once, when it does — never on writes. */
export function useDatabaseReady(): boolean {
  return useSyncExternalStore(subscribeStore, getReady);
}

/** One table. Re-renders only when that table's contents change. */
export function useDatabaseTable<K extends TableName>(table: K): DatabaseTables[K] {
  const getTable = useCallback(() => snapshot[table], [table]);
  return useSyncExternalStore(subscribeStore, getTable);
}

const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

/**
 * The database, re-rendering only when one of the named tables changes.
 *
 * Name EVERY table the component reads — directly (`db.tasks`) or through a repository
 * or service called while rendering (`goalRepository.getAll()` reads `savingsGoals`).
 * A missing name is not an error; it is stale data on screen until something else
 * re-renders the component. In development, reading `db.<table>` for a table not in the
 * list logs a warning to catch the direct case.
 */
export function useDatabaseTables(tables: readonly TableName[]): DatabaseTables {
  const key = tables.join(',');
  const cache = useRef<{ refs: unknown[]; db: DatabaseTables } | null>(null);

  const getSelected = useCallback(() => {
    const refs = tables.map((t) => snapshot[t]);
    const prev = cache.current;
    if (prev && prev.refs.length === refs.length && prev.refs.every((r, i) => r === refs[i])) {
      return prev.db;
    }
    const db = isDev ? guardUnsubscribedReads(snapshot, tables) : snapshot;
    cache.current = { refs, db };
    return db;
    // `tables` is compared by content through `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return useSyncExternalStore(subscribeStore, getSelected);
}

const warned = new Set<string>();

function guardUnsubscribedReads(db: DatabaseTables, tables: readonly TableName[]): DatabaseTables {
  const allowed = new Set<string>(tables);
  return new Proxy(db, {
    get(target, prop: string) {
      if (typeof prop === 'string' && prop in target && !allowed.has(prop)) {
        const id = `${tables.join(',')}→${prop}`;
        if (!warned.has(id)) {
          warned.add(id);
          // eslint-disable-next-line no-console
          console.warn(
            `useDatabaseTables([${tables.join(', ')}]) read "${prop}" without subscribing to it — it will go stale.`
          );
        }
      }
      return (target as any)[prop];
    },
  });
}
