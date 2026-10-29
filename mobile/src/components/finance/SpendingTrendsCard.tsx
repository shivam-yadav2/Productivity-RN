import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { getSpendingTrends } from '../../services/insightsService';
import { formatCurrency } from '../../utils/currency';
import { formatDateDisplay } from '../../utils/date';
import { ink } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'categories', 'settings'];

/** Patterns in the ledger the user would otherwise have to notice themselves. */
export const SpendingTrendsCard: React.FC = () => {
  const db = useDatabaseTables(TABLES);
  const currency = db.settings.currency || 'INR';

  const trends = useMemo(
    () => getSpendingTrends(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.transactions, db.categories]
  );

  const hasData = trends.weekdayAvgMinor > 0 || trends.weekendAvgMinor > 0;

  const Delta: React.FC<{ percent: number | null }> = ({ percent }) => {
    if (percent === null) {
      return <Minus size={12} color={ink[500]} />;
    }
    const up = percent > 0;
    const Icon = up ? TrendingUp : TrendingDown;
    const color = up ? '#f43f5e' : '#10b981';
    return (
      <View className="flex-row items-center gap-1">
        <Icon size={12} color={color} />
        <Text className="text-[11px] font-bold" style={{ color }}>
          {Math.abs(percent)}%
        </Text>
      </View>
    );
  };

  return (
    <View className="flex-col gap-3 p-5 rounded-3xl bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800">
      <Text className="text-xs font-bold uppercase tracking-wider text-ink-600 dark:text-ink-400">
        Patterns
      </Text>

      {!hasData ? (
        <Text className="text-xs text-ink-600 dark:text-ink-500">
          Record a few expenses this month and patterns will show up here.
        </Text>
      ) : (
        <>
          <View className="flex-row gap-2">
            <View className="flex-1 p-3 rounded-2xl bg-ink-50 dark:bg-ink-800/60">
              <Text className="text-[11px] uppercase tracking-wider font-bold text-ink-600 dark:text-ink-500">
                Weekday avg
              </Text>
              <Text className="text-sm font-bold text-ink-900 dark:text-ink-100 mt-0.5">
                {formatCurrency(trends.weekdayAvgMinor, currency, { showDecimals: false })}
              </Text>
            </View>
            <View className="flex-1 p-3 rounded-2xl bg-ink-50 dark:bg-ink-800/60">
              <Text className="text-[11px] uppercase tracking-wider font-bold text-ink-600 dark:text-ink-500">
                Weekend avg
              </Text>
              <View className="flex-row items-center gap-1.5 mt-0.5">
                <Text className="text-sm font-bold text-ink-900 dark:text-ink-100">
                  {formatCurrency(trends.weekendAvgMinor, currency, { showDecimals: false })}
                </Text>
                <Delta percent={trends.weekendDeltaPercent} />
              </View>
            </View>
          </View>

          {trends.weekendDeltaPercent !== null && trends.weekendDeltaPercent !== 0 && (
            <Text className="text-[11px] text-ink-600 dark:text-ink-500">
              You spend {Math.abs(trends.weekendDeltaPercent)}%{' '}
              {trends.weekendDeltaPercent > 0 ? 'more' : 'less'} on a weekend day than a weekday.
            </Text>
          )}

          {trends.busiestDay && (
            <Text className="text-[11px] text-ink-600 dark:text-ink-500">
              Biggest day so far:{' '}
              <Text className="font-bold text-ink-700 dark:text-ink-300">
                {formatDateDisplay(trends.busiestDay.date)}
              </Text>{' '}
              at {formatCurrency(trends.busiestDay.amountMinor, currency, { showDecimals: false })}.
            </Text>
          )}

          {trends.categoryShifts.length > 0 && (
            <View className="flex-col gap-2 pt-1">
              <Text className="text-[11px] uppercase tracking-wider font-bold text-ink-600 dark:text-ink-500">
                vs last month
              </Text>
              {trends.categoryShifts.map((c) => (
                <View key={c.name} className="flex-row items-center justify-between">
                  <Text numberOfLines={1} className="text-xs text-ink-800 dark:text-ink-200 flex-1 pr-2">
                    {c.name}
                  </Text>
                  <View className="flex-row items-center gap-2 shrink-0">
                    <Text className="font-mono text-[11px] text-ink-600 dark:text-ink-500">
                      {formatCurrency(c.thisMonthMinor, currency, { showDecimals: false })}
                    </Text>
                    <Delta percent={c.deltaPercent} />
                  </View>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
};
