import React, { useMemo } from 'react';
import { View, Text, Pressable, useColorScheme } from 'react-native';
import { CalendarCheck, TrendingUp, TrendingDown, ChevronRight } from 'lucide-react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { getWeeklyReview } from '../../services/insightsService';
import { formatCurrency } from '../../utils/currency';
import { formatDateDisplay } from '../../utils/date';
import { ink, accent } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'categories', 'tasks', 'habits', 'habitLogs', 'focusSessions', 'recurringTransactions', 'settings'];

interface WeeklyReviewCardProps {
  onOpenMoney: () => void;
}

/**
 * A digest of the week across money, tasks, habits and focus.
 *
 * The app records all of this already but only ever showed it a module at a time. Pulling
 * it into one card is what turns a ledger into something that tells you how the week
 * actually went.
 */
export const WeeklyReviewCard: React.FC<WeeklyReviewCardProps> = ({ onOpenMoney }) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const currency = db.settings.currency || 'INR';

  const review = useMemo(
    () => getWeeklyReview(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.transactions, db.tasks, db.habitLogs, db.habits, db.focusSessions]
  );

  const nothingHappened =
    review.spentMinor === 0 &&
    review.earnedMinor === 0 &&
    review.tasksCompleted === 0 &&
    review.focusMinutes === 0;

  if (nothingHappened) return null;

  const cardBg = isDark ? accent.blue.deep : accent.blue.bg;
  const textColor = isDark ? '#FFFFFF' : accent.blue.deep;
  const mutedColor = isDark ? '#FFFFFFB3' : `${accent.blue.deep}B3`;

  const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <View className="flex-1">
      <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
        {label}
      </Text>
      <Text className="font-jakarta text-sm mt-0.5" style={{ color: textColor }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );

  return (
    <Pressable
      onPress={onOpenMoney}
      className="p-4 rounded-3xl border"
      style={{ backgroundColor: cardBg, borderColor: `${accent.blue.base}40` }}
    >
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-row items-center gap-1.5">
          <CalendarCheck size={14} color={textColor} />
          <Text className="text-[11px] font-bold uppercase tracking-wider" style={{ color: textColor }}>
            This week
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Text className="text-[11px]" style={{ color: mutedColor }}>
            {formatDateDisplay(review.weekStart)} – {formatDateDisplay(review.weekEnd)}
          </Text>
          <ChevronRight size={12} color={mutedColor} />
        </View>
      </View>

      <View className="flex-row items-baseline gap-2">
        <Text className="font-jakarta-extrabold text-[26px]" style={{ color: textColor }}>
          {formatCurrency(review.spentMinor, currency, { showDecimals: false, compact: true })}
        </Text>
        <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
          spent
        </Text>
        {review.spendChangePercent !== null && (
          <View className="flex-row items-center gap-0.5 ml-1">
            {review.spendChangePercent > 0 ? (
              <TrendingUp size={12} color={textColor} />
            ) : (
              <TrendingDown size={12} color={textColor} />
            )}
            <Text className="text-[11px] font-bold" style={{ color: textColor }}>
              {Math.abs(review.spendChangePercent)}% vs last week
            </Text>
          </View>
        )}
      </View>

      {review.topCategory && (
        <Text className="text-[11px] mt-1" style={{ color: mutedColor }}>
          Most on {review.topCategory.name} ({review.topCategory.percentage}%)
        </Text>
      )}

      <View className="flex-row gap-3 mt-3 pt-3" style={{ borderTopWidth: 1, borderTopColor: `${accent.blue.base}33` }}>
        <Stat label="Tasks done" value={String(review.tasksCompleted)} />
        <Stat label="Habits" value={`${review.habitCompletionRate}%`} />
        <Stat
          label="Focus"
          value={review.focusMinutes >= 60
            ? `${(review.focusMinutes / 60).toFixed(1)}h`
            : `${review.focusMinutes}m`}
        />
      </View>

      {review.bestStreak && review.bestStreak.days > 0 && (
        <Text className="text-[11px] mt-2" style={{ color: mutedColor }}>
          🔥 {review.bestStreak.name} — {review.bestStreak.days} day streak
        </Text>
      )}
    </Pressable>
  );
};
