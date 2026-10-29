import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { AnimatedCurrency } from '../ui/AnimatedCurrency';
import { accent } from '../../utils/theme';

interface BalanceHeroCardProps {
  totalBalanceMinor: number;
  spentTodayMinor: number;
  currency: string;
  budgetLabel: string;
  /** Today's spending allowance, in minor units. */
  safeToSpendMinor: number;
  /** True when a budget, not the balance, is what caps the allowance. */
  safeLimitedByBudget: boolean;
  onPressAccounts: () => void;
}

/** Flat pastel-purple balance summary — replaces the previous dark gradient hero card. */
export const BalanceHeroCard: React.FC<BalanceHeroCardProps> = ({
  totalBalanceMinor,
  spentTodayMinor,
  currency,
  budgetLabel,
  safeToSpendMinor,
  safeLimitedByBudget,
  onPressAccounts,
}) => {
  return (
    <View className="rounded-[28px] bg-accentPurple-bg overflow-hidden">
      <View className="absolute -top-[30px] -right-[30px] w-[130px] h-[130px] rounded-full bg-accentPurple opacity-25" />

      <View className="p-[22px] gap-1">
        <View className="flex-row items-center justify-between">
          <Text className="text-[12.5px] font-semibold text-accentPurple-deep opacity-75">
            Total liquid balance
          </Text>
          <Pressable onPress={onPressAccounts} className="flex-row items-center gap-0.5">
            <Text className="text-[11.5px] font-semibold text-accentPurple-deep">Accounts</Text>
            <ChevronRight size={13} color={accent.purple.deep} />
          </Pressable>
        </View>

        <AnimatedCurrency
          valueMinor={totalBalanceMinor}
          currency={currency}
          className="font-jakarta-extrabold text-[34px] text-accentPurple-deep tracking-tight"
        />

        {/* The headline answer: what today's spending actually leaves room for, after
            scheduled bills and any budget are accounted for. */}
        <View className="flex-row items-baseline gap-1.5 mt-2 px-2.5 py-1.5 rounded-xl bg-white/40 self-start">
          <Text className="text-[11px] font-semibold text-accentPurple-deep opacity-70">
            Safe to spend today
          </Text>
          <AnimatedCurrency
            valueMinor={safeToSpendMinor}
            currency={currency}
            className="font-jakarta-extrabold text-sm text-accentPurple-deep"
          />
          {safeLimitedByBudget && (
            <Text className="text-[11px] font-bold text-accentPurple-deep opacity-60">BUDGET</Text>
          )}
        </View>

        <View className="flex-row gap-[18px] mt-1.5">
          <View>
            <Text className="text-[11px] font-medium text-accentPurple-deep opacity-60">Spent today</Text>
            <AnimatedCurrency
              valueMinor={spentTodayMinor}
              currency={currency}
              className="font-jakarta text-sm text-accentPurple-deep mt-0.5"
            />
          </View>
          <View>
            <Text className="text-[11px] font-medium text-accentPurple-deep opacity-60">Monthly budget</Text>
            <Text className="font-jakarta text-sm text-accentPurple-deep mt-0.5">{budgetLabel}</Text>
          </View>
        </View>
      </View>
    </View>
  );
};
