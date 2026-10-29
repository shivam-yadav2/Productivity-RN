import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, useColorScheme } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { getMonthCashFlow, DayFlow } from '../../services/insightsService';
import { formatCurrency } from '../../utils/currency';
import { getMonthYearKey, shiftMonthKey, formatMonthYearShort } from '../../utils/date';
import { ink, accent } from '../../utils/theme';
import { cn } from '../../utils/cn';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'recurringTransactions', 'settings'];

const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * A month grid where each day is tinted by its net cash flow — green in, red out — so
 * "when am I tight this month" is a glance instead of arithmetic. Scheduled bills that
 * haven't been posted yet are marked on future days, which is the part a ledger can't
 * show you.
 */
export const CashFlowCalendar: React.FC = () => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const [monthKey, setMonthKey] = useState(() => getMonthYearKey());
  const [selected, setSelected] = useState<DayFlow | null>(null);

  const currency = db.settings.currency || 'INR';

  const days = useMemo(
    () => getMonthCashFlow(monthKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthKey, db.transactions, db.recurringTransactions]
  );

  // Strongest absolute flow in the month sets the scale, so a quiet month still shows
  // contrast rather than every cell looking empty.
  const peak = useMemo(
    () => Math.max(1, ...days.map((d) => Math.abs(d.netMinor))),
    [days]
  );

  // Monday-first grid: pad the first row so the 1st lands under the right weekday.
  const leadingBlanks = useMemo(() => {
    const first = days[0];
    if (!first) return 0;
    return (first.weekday + 6) % 7;
  }, [days]);

  const cellStyle = (day: DayFlow) => {
    if (day.netMinor === 0) {
      return { backgroundColor: isDark ? ink[800] : ink[100] };
    }
    const intensity = Math.min(1, Math.abs(day.netMinor) / peak);
    // Alpha rather than separate shades: one hex per direction, scaled by magnitude.
    const alpha = Math.round((0.25 + intensity * 0.6) * 255)
      .toString(16)
      .padStart(2, '0');
    const base = day.netMinor > 0 ? '#10b981' : '#f43f5e';
    return { backgroundColor: `${base}${alpha}` };
  };

  const isCurrentMonth = monthKey === getMonthYearKey();

  return (
    <View className="flex-col gap-3 p-4 rounded-3xl bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800">
      <View className="flex-row items-center justify-between">
        <Pressable
          onPress={() => setMonthKey((k) => shiftMonthKey(k, -1))}
          className="p-1.5 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
          accessibilityLabel="Previous month"
        >
          <ChevronLeft size={16} color={ink[500]} />
        </Pressable>
        <Text className="text-xs font-bold uppercase tracking-wider text-ink-700 dark:text-ink-300">
          {formatMonthYearShort(monthKey)} cash flow
        </Text>
        <Pressable
          onPress={() => setMonthKey((k) => shiftMonthKey(k, 1))}
          disabled={isCurrentMonth}
          className={cn(
            'p-1.5 rounded-lg active:bg-ink-100 dark:active:bg-ink-800',
            isCurrentMonth && 'opacity-30'
          )}
          accessibilityLabel="Next month"
        >
          <ChevronRight size={16} color={ink[500]} />
        </Pressable>
      </View>

      <View className="flex-row">
        {WEEKDAY_LABELS.map((label, i) => (
          <Text
            key={i}
            className="flex-1 text-center text-[11px] font-bold text-ink-600 dark:text-ink-400"
          >
            {label}
          </Text>
        ))}
      </View>

      <View className="flex-row flex-wrap">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <View key={`blank-${i}`} style={{ width: `${100 / 7}%` }} className="p-0.5" />
        ))}

        {days.map((day) => (
          <View key={day.date} style={{ width: `${100 / 7}%` }} className="p-0.5">
            <Pressable
              onPress={() => setSelected(selected?.date === day.date ? null : day)}
              className={cn(
                'aspect-square rounded-lg items-center justify-center',
                day.isToday && 'border-2',
                selected?.date === day.date && 'border-2'
              )}
              style={[
                cellStyle(day),
                (day.isToday || selected?.date === day.date) && {
                  borderColor: isDark ? ink[100] : ink[900],
                },
              ]}
            >
              <Text
                className={cn(
                  'text-[11px] font-bold',
                  day.isFuture ? 'text-ink-600 dark:text-ink-400' : 'text-ink-900 dark:text-ink-100'
                )}
              >
                {day.dayOfMonth}
              </Text>
              {day.upcomingBillMinor > 0 && (
                <View
                  className="w-1 h-1 rounded-full mt-0.5"
                  style={{ backgroundColor: accent.orange.base }}
                />
              )}
            </Pressable>
          </View>
        ))}
      </View>

      {selected ? (
        <View className="flex-row items-center justify-between pt-1">
          <Text className="text-[11px] font-semibold text-ink-700 dark:text-ink-300">
            {selected.date}
          </Text>
          <View className="flex-row items-center gap-3">
            {selected.inMinor > 0 && (
              <Text className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                +{formatCurrency(selected.inMinor, currency, { showDecimals: false })}
              </Text>
            )}
            {selected.outMinor > 0 && (
              <Text className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                −{formatCurrency(selected.outMinor, currency, { showDecimals: false })}
              </Text>
            )}
            {selected.upcomingBillMinor > 0 && (
              <Text className="text-[11px] font-bold" style={{ color: accent.orange.base }}>
                bill {formatCurrency(selected.upcomingBillMinor, currency, { showDecimals: false })}
              </Text>
            )}
            {selected.inMinor === 0 && selected.outMinor === 0 && selected.upcomingBillMinor === 0 && (
              <Text className="text-[11px] text-ink-600 dark:text-ink-400">Nothing</Text>
            )}
          </View>
        </View>
      ) : (
        <Text className="text-[11px] text-ink-600 dark:text-ink-400">
          Tap a day for detail. Orange dot marks a scheduled bill.
        </Text>
      )}
    </View>
  );
};
