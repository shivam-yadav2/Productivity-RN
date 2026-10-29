import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, Keyboard, LayoutAnimation, Platform, UIManager } from 'react-native';
import { ChevronDown, Check } from 'lucide-react-native';
import { cn } from '../../utils/cn';
import { ink } from '../../utils/theme';

export interface SelectOption {
  label: string;
  value: string;
}

interface SelectProps {
  value: string | undefined;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  className?: string;
}

// Android needs this switched on explicitly for LayoutAnimation to do anything.
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Height cap on the expanded list, so a long category list can't push the form around. */
const LIST_MAX_HEIGHT = 220;

/**
 * RN has no native `<select>`. This expands its options **inline**, directly under the
 * field.
 *
 * It used to open a nested bottom-sheet `Modal` on top of whatever form contained it.
 * That form is itself a sheet that lifts above the keyboard, so choosing a value meant:
 * tap (keyboard dismisses, parent drops) → child modal animates in → pick → child animates
 * out → parent lifts again. Four movements for one choice, which is what made changing
 * fields feel broken. Expanding in place is one movement, and nothing behind it moves.
 */
export const Select: React.FC<SelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  label,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  const toggle = () => {
    // Put the keyboard away before expanding, or it covers the options we just revealed.
    if (!open) Keyboard.dismiss();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((v) => !v);
  };

  const pick = (optionValue: string) => {
    onChange(optionValue);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(false);
  };

  return (
    <View className="w-full flex flex-col gap-1.5">
      {label && <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">{label}</Text>}

      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={`${label ? `${label}: ` : ''}${selected ? selected.label : placeholder}`}
        accessibilityState={{ expanded: open }}
        className={cn(
          'w-full flex-row items-center justify-between px-3.5 py-2.5 bg-surface dark:bg-surface-dark border border-ink-300 dark:border-ink-700/80',
          open ? 'rounded-t-xl border-b-0' : 'rounded-xl',
          className
        )}
      >
        <Text
          className={cn(
            'text-sm flex-1 pr-2',
            selected ? 'text-ink-900 dark:text-ink-100' : 'text-ink-600 dark:text-ink-400'
          )}
          numberOfLines={1}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <ChevronDown size={16} color={ink[500]} />
        </View>
      </Pressable>

      {open && (
        <View
          className="rounded-b-xl border border-t-0 border-ink-300 dark:border-ink-700/80 bg-surface dark:bg-surface-dark overflow-hidden"
          style={{ marginTop: -6 }}
        >
          <ScrollView style={{ maxHeight: LIST_MAX_HEIGHT }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {options.length === 0 ? (
              <Text className="text-xs text-ink-600 dark:text-ink-400 px-3.5 py-3">Nothing to choose from</Text>
            ) : (
              options.map((item) => {
                const isSelected = item.value === value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => pick(item.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    className={cn(
                      'flex-row items-center justify-between px-3.5 py-3 active:bg-ink-100 dark:active:bg-ink-800',
                      isSelected && 'bg-ink-50 dark:bg-ink-800/60'
                    )}
                  >
                    <Text
                      numberOfLines={1}
                      className={cn(
                        'text-sm flex-1 pr-2',
                        isSelected
                          ? 'font-semibold text-ink-900 dark:text-ink-100'
                          : 'text-ink-700 dark:text-ink-300'
                      )}
                    >
                      {item.label}
                    </Text>
                    {isSelected && <Check size={15} color={ink[500]} />}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
};
