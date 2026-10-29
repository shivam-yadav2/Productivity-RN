import React, { useState } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import { Check, Plus, X, ListChecks } from 'lucide-react-native';
import { SavingsGoal } from '../../types';
import { goalRepository } from '../../database/repositories/goalRepo';
import { audioService } from '../../services/audioService';
import { ink } from '../../utils/theme';
import { cn } from '../../utils/cn';

interface GoalStepsProps {
  goal: SavingsGoal;
}

/**
 * The work toward a goal, not just the money.
 *
 * A wishlist that only tracks a balance gives you nothing to do between paydays; these
 * are the concrete actions — research, sell the old one, wait for a sale.
 */
export const GoalSteps: React.FC<GoalStepsProps> = ({ goal }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const steps = goal.steps || [];
  const doneCount = steps.filter((s) => s.done).length;

  const handleAdd = () => {
    if (!draft.trim()) return;
    goalRepository.addStep(goal.id, draft);
    setDraft('');
    setIsAdding(false);
    audioService.triggerHaptic('light');
  };

  return (
    <View className="flex-col gap-1.5 pt-2 border-t border-ink-200/70 dark:border-ink-800">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <ListChecks size={12} color={ink[500]} />
          <Text className="text-[11px] font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500">
            Steps{steps.length > 0 ? ` ${doneCount}/${steps.length}` : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => setIsAdding((v) => !v)}
          hitSlop={6}
          className="p-1 rounded-lg active:bg-ink-200/60 dark:active:bg-ink-700"
        >
          <Plus size={13} color={ink[500]} />
        </Pressable>
      </View>

      {isAdding && (
        <View className="flex-row items-center gap-2">
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={handleAdd}
            placeholder="e.g. Compare prices"
            placeholderTextColor={ink[500]}
            autoFocus
            returnKeyType="done"
            className="flex-1 px-3 py-2 rounded-xl text-xs bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-700 text-ink-900 dark:text-ink-100"
          />
          <Pressable
            onPress={handleAdd}
            className="p-2 rounded-xl bg-ink-900 dark:bg-ink-100 active:opacity-90"
          >
            <Check size={14} color={ink[50]} />
          </Pressable>
        </View>
      )}

      {steps.length === 0 && !isAdding ? (
        <Text className="text-[11px] text-ink-600 dark:text-ink-400">
          Add what needs doing, not just what needs saving.
        </Text>
      ) : (
        steps.map((step) => (
          <View key={step.id} className="flex-row items-center gap-2">
            <Pressable
              onPress={() => {
                goalRepository.toggleStep(goal.id, step.id);
                audioService.triggerHaptic('light');
              }}
              hitSlop={4}
              className={cn(
                'w-5 h-5 rounded-md items-center justify-center border',
                step.done
                  ? 'bg-emerald-500 border-emerald-500'
                  : 'border-ink-300 dark:border-ink-600'
              )}
            >
              {step.done && <Check size={11} color="#ffffff" strokeWidth={3} />}
            </Pressable>

            <Text
              numberOfLines={1}
              className={cn(
                'flex-1 text-xs',
                step.done
                  ? 'text-ink-600 dark:text-ink-400 line-through'
                  : 'text-ink-800 dark:text-ink-200'
              )}
            >
              {step.title}
            </Text>

            <Pressable
              onPress={() => goalRepository.removeStep(goal.id, step.id)}
              hitSlop={4}
              accessibilityLabel="Remove step"
              className="p-1 rounded-lg active:bg-ink-200/60 dark:active:bg-ink-700"
            >
              <X size={12} color={ink[500]} />
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
};
