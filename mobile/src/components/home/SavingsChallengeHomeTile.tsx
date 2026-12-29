import React from 'react';
import { View, Text, Pressable, useColorScheme } from 'react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { savingsChallengeRepository } from '../../database/repositories/savingsChallengeRepo';
import {
  challengeStats,
  suggestNextNumber,
  challengeStreak,
  monthlySavedMinor,
  milestoneCrossed,
} from '../../services/savingsChallengeService';
import { formatCurrency } from '../../utils/currency';
import { snackbar } from '../../services/snackbar';
import { audioService } from '../../services/audioService';
import { AnimatedBar } from '../ui/AnimatedBar';
import { Scissors, Flame, Trophy } from 'lucide-react-native';
import { accent, ink } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['savingsChallenges', 'settings'];

interface SavingsChallengeHomeTileProps {
  onOpen: () => void;
}

/**
 * Home surface for the daily challenge action — a glanceable progress strip with a
 * one-tap "cut today". A daily action belongs where the user lands, not three segments
 * deep in Money. Renders nothing when there is no active challenge.
 */
export const SavingsChallengeHomeTile: React.FC<SavingsChallengeHomeTileProps> = ({ onOpen }) => {
  const db = useDatabaseTables(TABLES);
  const challenge = savingsChallengeRepository.getActive();
  const isDark = useColorScheme() === 'dark';

  if (!challenge) return null;

  const currency = db.settings.currency || 'INR';
  const stats = challengeStats(challenge);
  const suggestion = suggestNextNumber(challenge);
  const streak = challengeStreak(challenge);
  const thisMonth = monthlySavedMinor(challenge);
  const done = stats.remainingCount === 0;

  const cardBg = isDark ? accent.blue.deep : accent.blue.bg;
  const cardBorder = accent.blue.base + '40';
  const accentText = isDark ? accent.blue.bg : accent.blue.deep;
  const primaryText = isDark ? '#FFFFFF' : ink[900];
  const mutedText = isDark ? '#FFFFFFB3' : accent.blue.deep + 'B3';

  const handleCut = () => {
    if (!suggestion) return;
    const before = stats.percent;
    const newSaved = stats.savedMinor + suggestion.amountMinor;
    const after = stats.grandTotalMinor > 0 ? (newSaved / stats.grandTotalMinor) * 100 : 0;

    savingsChallengeRepository.cut(challenge.id, suggestion.number);
    audioService.playSuccessTone();

    const milestone = milestoneCrossed(before, after);
    if (milestone != null) {
      audioService.triggerHaptic('success');
      snackbar.show(
        milestone >= 100
          ? '🏆 Challenge complete — every number cut!'
          : `🎉 ${milestone}% there · ${formatCurrency(newSaved, currency)} saved`
      );
    } else {
      audioService.triggerHaptic('light');
    }
  };

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      className="p-4 rounded-3xl border"
      style={{ backgroundColor: cardBg, borderColor: cardBorder }}
    >
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row items-center gap-2 flex-1 min-w-0 pr-2">
          <Scissors size={15} color={accentText} />
          <Text numberOfLines={1} className="text-xs font-bold uppercase tracking-wider" style={{ color: accentText }}>
            {challenge.name}
          </Text>
        </View>
        <View className="flex-row items-center gap-2 shrink-0">
          {streak > 0 && (
            <View className="flex-row items-center gap-0.5">
              <Flame size={12} color={accent.orange.base} />
              <Text className="text-[11px] font-bold" style={{ color: primaryText }}>{streak}d</Text>
            </View>
          )}
          <Text className="text-[11px] font-medium" style={{ color: mutedText }}>
            {stats.cutCount}/{stats.totalCount}
          </Text>
        </View>
      </View>

      <View className="flex-row items-end justify-between mb-2">
        <Text className="text-xl font-jakarta-extrabold" style={{ color: primaryText }}>
          {formatCurrency(stats.savedMinor, currency)}
        </Text>
        <Text className="text-[11px] font-medium mb-0.5" style={{ color: mutedText }}>
          {thisMonth > 0 ? `+${formatCurrency(thisMonth, currency)} this month` : `of ${formatCurrency(stats.grandTotalMinor, currency)}`}
        </Text>
      </View>

      <AnimatedBar
        percent={stats.percent}
        trackClassName="h-1.5 bg-white/40 dark:bg-white/10 rounded-full"
        fillColor={accent.blue.base}
      />

      {done ? (
        <View className="flex-row items-center gap-2 mt-3">
          <Trophy size={15} color={accentText} />
          <Text className="text-xs font-semibold" style={{ color: primaryText }}>
            Challenge complete!
          </Text>
        </View>
      ) : suggestion ? (
        <View className="flex-row items-center justify-between gap-2 mt-3">
          <Text numberOfLines={1} className="text-xs font-semibold flex-1 pr-2" style={{ color: primaryText }}>
            Today: cut #{suggestion.number} · {formatCurrency(suggestion.amountMinor, currency)}
          </Text>
          <Pressable
            onPress={handleCut}
            accessibilityRole="button"
            accessibilityLabel={`Cut number ${suggestion.number}`}
            hitSlop={6}
            className="flex-row items-center gap-1 px-3 py-1.5 rounded-xl active:opacity-80"
            style={{ backgroundColor: accent.blue.base }}
          >
            <Scissors size={13} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">Cut</Text>
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
};
