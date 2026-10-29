import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, useColorScheme } from 'react-native';
import { CornerDownLeft, Sparkles } from 'lucide-react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { quickParse, describeParse, QuickParseResult } from '../../services/quickParse';
import { transactionRepository } from '../../database/repositories/transactionRepo';
import { taskRepository } from '../../database/repositories/taskRepo';
import { noteRepository } from '../../database/repositories/noteRepo';
import { audioService } from '../../services/audioService';
import { SUPPORTED_CURRENCIES } from '../../utils/currency';
import { ink, accent } from '../../utils/theme';
import { cn } from '../../utils/cn';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['accounts', 'categories', 'settings'];

interface QuickCaptureBarProps {
  /** Shown under the field when idle, to teach the syntax without a help screen. */
  placeholder?: string;
}

/**
 * One field that turns a typed line into the right record.
 *
 * The app's stated way of working is "capture first, organise later", but every entry
 * path before this opened a form with an amount, a category and a date to fill in. This
 * is the fast path: type "coffee 120", press return, done.
 *
 * The parse is shown before it is committed — a parser that guesses silently is one you
 * stop trusting the first time it guesses wrong.
 */
export const QuickCaptureBar: React.FC<QuickCaptureBarProps> = ({
  placeholder = 'coffee 120 · call bank fri 6pm · n: idea',
}) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const [text, setText] = useState('');
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  const categories = useMemo(() => Object.values(db.categories), [db.categories]);

  const parsed: QuickParseResult | null = useMemo(
    () => (text.trim() ? quickParse(text, { categories }) : null),
    [text, categories]
  );

  const currencyCode = db.settings.currency || 'INR';
  const currencySymbol = SUPPORTED_CURRENCIES[currencyCode]?.symbol ?? '₹';

  const accentFor = (kind: QuickParseResult['kind']) => {
    switch (kind) {
      case 'expense':
        return accent.orange;
      case 'income':
        return accent.blue;
      case 'note':
        return accent.purple;
      case 'task':
      default:
        return accent.pink;
    }
  };

  const commit = () => {
    if (!parsed) return;

    try {
      switch (parsed.kind) {
        case 'expense':
        case 'income': {
          const defaultAccountId =
            db.settings.defaultAccountId ||
            Object.values(db.accounts).find((a) => a.isActive)?.id;
          if (!defaultAccountId) {
            setLastSaved('No account to record against');
            return;
          }
          transactionRepository.create({
            type: parsed.kind === 'income' ? 'INCOME' : 'EXPENSE',
            amountMinor: parsed.amountMinor ?? 0,
            accountId: defaultAccountId,
            categoryId: parsed.categoryId,
            note: parsed.title,
          });
          break;
        }
        case 'note':
          noteRepository.create({ title: parsed.title.slice(0, 60), body: parsed.title });
          break;
        case 'task':
        default:
          taskRepository.create({
            title: parsed.title,
            dueDate: parsed.dueDate,
            dueTime: parsed.dueTime,
          });
          break;
      }

      audioService.playSuccessTone();
      audioService.triggerHaptic('success');
      setLastSaved(describeParse(parsed, currencySymbol));
      setText('');
    } catch (e: any) {
      setLastSaved(e?.message || 'Could not save that');
    }
  };

  const tint = parsed ? accentFor(parsed.kind) : null;

  return (
    <View className="flex-col gap-1.5">
      <View
        className="flex-row items-center gap-2 px-3 py-2 rounded-2xl bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-700"
      >
        <Sparkles size={15} color={tint ? tint.base : ink[400]} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (lastSaved) setLastSaved(null);
          }}
          onSubmitEditing={commit}
          returnKeyType="done"
          blurOnSubmit={false}
          placeholder={placeholder}
          placeholderTextColor={ink[500]}
          className="flex-1 text-sm text-ink-900 dark:text-ink-100"
        />
        {parsed && (
          <Pressable
            onPress={commit}
            hitSlop={8}
            accessibilityLabel="Save"
            className="p-1.5 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
          >
            <CornerDownLeft size={16} color={tint ? tint.base : ink[500]} />
          </Pressable>
        )}
      </View>

      {/* Live preview of what pressing return will create, or confirmation of what it did. */}
      {parsed && tint ? (
        <View className="flex-row items-center gap-1.5 px-1">
          <View
            className="px-2 py-0.5 rounded-md"
            style={{ backgroundColor: isDark ? tint.deep : tint.bg }}
          >
            <Text
              className="text-[11px] font-bold"
              style={{ color: isDark ? '#FFFFFF' : tint.deep }}
            >
              {describeParse(parsed, currencySymbol)}
            </Text>
          </View>
          <Text className="text-[11px] text-ink-600 dark:text-ink-400 flex-1" numberOfLines={1}>
            {parsed.title}
          </Text>
        </View>
      ) : lastSaved ? (
        <Text className="text-[11px] text-ink-600 dark:text-ink-400 px-1">Saved · {lastSaved}</Text>
      ) : null}
    </View>
  );
};
