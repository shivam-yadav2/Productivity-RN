import React from 'react';
import { View, Text, Pressable, useColorScheme } from 'react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { savingsChallengeRepository } from '../../database/repositories/savingsChallengeRepo';
import { challengeStats, suggestNextNumber, challengeStreak, milestoneCrossed } from '../../services/savingsChallengeService';
import { formatCurrency } from '../../utils/currency';
import { snackbar } from '../../services/snackbar';
import { AnimatedBar } from '../ui/AnimatedBar';
import { Button, buttonTextColor } from '../ui/Button';
import { audioService } from '../../services/audioService';
import { Scissors, Sliders, Plus, Trophy, Flame } from 'lucide-react-native';
import { accent, ink } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['savingsChallenges', 'settings'];

interface SavingsChallengeCardProps {
  onOpenChallengeManager: () => void;
}

/** Tier-2 dashboard surface — flat blue color-block (blue is the one accent the other
 *  Budgets cards don't use: Budget=orange, Goals=purple, Debts=pink). */
export const SavingsChallengeCard: React.FC<SavingsChallengeCardProps> = ({
  onOpenChallengeManager,
}) => {
  const db = useDatabaseTables(TABLES);
  const challenge = savingsChallengeRepository.getActive();
  const isDark = useColorScheme() === 'dark';

  const cardBg = isDark ? accent.blue.deep : accent.blue.bg;
  const cardBorder = accent.blue.base + '40';
  const accentText = isDark ? accent.blue.bg : accent.blue.deep;
  const primaryText = isDark ? '#FFFFFF' : ink[900];
  const mutedText = isDark ? '#FFFFFFB3' : accent.blue.deep + 'B3';
  const currency = db.settings.currency || 'INR';

  if (!challenge) {
    return (
      <View
        className="p-4 rounded-3xl flex-row items-center justify-between border"
        style={{ backgroundColor: cardBg, borderColor: cardBorder }}
      >
        <View className="flex-row items-center gap-3 flex-1 min-w-0 pr-2">
          <View className="w-8 h-8 rounded-md items-center justify-center bg-white/40 dark:bg-black/15">
            <Scissors size={16} color={accentText} />
          </View>
          <View className="flex-1 min-w-0">
            <Text className="text-xs font-semibold" style={{ color: primaryText }}>
              Savings Challenge
            </Text>
            <Text numberOfLines={1} className="text-[11px]" style={{ color: mutedText }}>
              Cut a number a day, save that much
            </Text>
          </View>
        </View>
        <Button size="sm" variant="secondary" onPress={onOpenChallengeManager}>
          <Plus size={14} color={accentText} />
          <Text className={buttonTextColor.secondary}>Start</Text>
        </Button>
      </View>
    );
  }

  const stats = challengeStats(challenge);
  const suggestion = suggestNextNumber(challenge);
  const streak = challengeStreak(challenge);
  const done = stats.remainingCount === 0;

  const handleCutToday = () => {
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
    <View
      className="p-5 rounded-3xl flex-col gap-3 border"
      style={{ backgroundColor: cardBg, borderColor: cardBorder }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2 flex-1 min-w-0 pr-2">
          <Scissors size={16} color={accentText} />
          <Text
            numberOfLines={1}
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: accentText }}
          >
            {challenge.name}
          </Text>
        </View>
        <Pressable onPress={onOpenChallengeManager} className="flex-row items-center gap-1 shrink-0">
          <Sliders size={14} color={accentText} />
          <Text className="text-xs font-medium" style={{ color: accentText }}>
            Open
          </Text>
        </Pressable>
      </View>

      {/* Saved so far vs the full pot */}
      <View className="flex-row items-end justify-between">
        <Text className="text-2xl font-jakarta-extrabold" style={{ color: primaryText }}>
          {formatCurrency(stats.savedMinor, currency)}
        </Text>
        <Text className="font-mono text-[11px] mb-1" style={{ color: mutedText }}>
          of {formatCurrency(stats.grandTotalMinor, currency)}
        </Text>
      </View>

      <AnimatedBar
        percent={stats.percent}
        trackClassName="h-1.5 bg-white/40 dark:bg-white/10 rounded-full"
        fillColor={accent.blue.base}
      />

      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Text className="text-[11px] font-medium" style={{ color: mutedText }}>
            {stats.cutCount} / {stats.totalCount} cut
          </Text>
          {streak > 0 && (
            <View className="flex-row items-center gap-0.5">
              <Flame size={11} color={accent.orange.base} />
              <Text className="text-[11px] font-bold" style={{ color: primaryText }}>
                {streak}
              </Text>
            </View>
          )}
        </View>
        <Text className="text-[11px] font-medium" style={{ color: mutedText }}>
          {formatCurrency(stats.remainingMinor, currency)} to go
        </Text>
      </View>

      {/* Today's pick, with a one-tap cut */}
      {done ? (
        <View className="flex-row items-center gap-2 mt-1">
          <Trophy size={16} color={accentText} />
          <Text className="text-xs font-semibold" style={{ color: primaryText }}>
            Every number cut — challenge complete!
          </Text>
        </View>
      ) : suggestion ? (
        <View className="flex-row items-center justify-between gap-2 mt-1">
          <View className="flex-1 min-w-0 pr-1">
            <Text className="text-[11px]" style={{ color: mutedText }}>
              Today's pick
            </Text>
            <Text numberOfLines={1} className="text-sm font-bold" style={{ color: primaryText }}>
              Cut #{suggestion.number} · {formatCurrency(suggestion.amountMinor, currency)}
            </Text>
          </View>
          <Button size="sm" variant="primary" onPress={handleCutToday} className="shrink-0">
            <Scissors size={14} color={isDark ? ink[900] : '#FFFFFF'} />
            <Text className={buttonTextColor.primary}>Cut #{suggestion.number}</Text>
          </Button>
        </View>
      ) : null}
    </View>
  );
};
