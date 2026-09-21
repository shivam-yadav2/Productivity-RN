import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Delete } from 'lucide-react-native';
import { audioService } from '../../services/audioService';
import { ink } from '../../utils/theme';

interface AmountKeypadProps {
  value: string;
  onChange: (next: string) => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'] as const;

/**
 * An in-app numeric keypad for entering an amount.
 *
 * Deliberately not a `TextInput` with `keyboardType="decimal-pad"`. The system keyboard
 * dismisses itself the moment anything that isn't a text field is tapped — a category
 * chip, an account row — which resized the sheet and made the whole form jump on every
 * field change. Owning the keypad means the panel below the form never changes height, so
 * moving between amount, category and account is completely still.
 */
export const AmountKeypad: React.FC<AmountKeypadProps> = ({ value, onChange }) => {
  const press = (key: (typeof KEYS)[number]) => {
    audioService.playSoftClick();

    if (key === 'del') {
      onChange(value.slice(0, -1));
      return;
    }

    if (key === '.') {
      // One decimal point only, and never as the first character.
      if (value.includes('.')) return;
      onChange(value.length === 0 ? '0.' : value + '.');
      return;
    }

    // Cap at two decimal places — the amount is stored in minor units, so a third digit
    // would be silently rounded away and the displayed number would stop matching.
    const [, decimals] = value.split('.');
    if (decimals !== undefined && decimals.length >= 2) return;

    // Avoid a leading run of zeros ("007").
    if (value === '0') {
      onChange(key);
      return;
    }

    onChange(value + key);
  };

  return (
    <View className="flex-row flex-wrap">
      {KEYS.map((key) => (
        <Pressable
          key={key}
          onPress={() => press(key)}
          android_disableSound
          style={{ width: `${100 / 3}%` }}
          className="h-16 items-center justify-center active:bg-ink-200/60 dark:active:bg-ink-700/50 rounded-2xl"
          accessibilityLabel={key === 'del' ? 'Delete' : key}
        >
          {key === 'del' ? (
            <Delete size={22} color={ink[500]} />
          ) : (
            <Text className="text-2xl font-semibold text-ink-900 dark:text-ink-100">{key}</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
};
