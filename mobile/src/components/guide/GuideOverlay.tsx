import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  LayoutAnimation,
  Platform,
  UIManager,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChevronDown,
  X,
  Search,
  Lightbulb,
  LucideIcon,
  Home,
  Wallet,
  CheckSquare,
  AlarmClock,
  FolderLock,
  Shield,
  LayoutGrid,
  BookOpen,
} from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { ink, accent, inkMuted } from '../../utils/theme';
import { filterGuide, GuideSection, GuideEntry, AccentName, GUIDE_ENTRY_COUNT } from '../../content/guideContent';
import { cn } from '../../utils/cn';

/** Icons live here rather than in the content file, which stays free of native imports
 *  so it can be unit-tested. A section without an entry here falls back to a book. */
const SECTION_ICONS: Record<string, LucideIcon> = {
  basics: Home,
  money: Wallet,
  productivity: CheckSquare,
  reminders: AlarmClock,
  documents: FolderLock,
  widgets: LayoutGrid,
  privacy: Shield,
};

// Same flag the inline Select needs — Android ignores LayoutAnimation without it.
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface GuideOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * The manual, inside the app.
 *
 * It is a full screen rather than a tab: it is something you come to once, or when you
 * are stuck, and a sixth icon in the bottom bar would cost every other screen room
 * permanently for that. Entries are collapsed by default because the whole guide at once
 * is a wall — the titles are the table of contents, and search expands what it finds so a
 * specific question never needs browsing.
 */
export const GuideOverlay: React.FC<GuideOverlayProps> = ({ isOpen, onClose }) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  const sections = useMemo(() => filterGuide(query), [query]);
  const isSearching = query.trim().length > 0;
  const matchCount = useMemo(
    () => sections.reduce((n, s) => n + s.entries.length, 0),
    [sections]
  );

  const toggleEntry = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  /** A tinted bubble per section. Dark mode can't use the pastel fills — they glow — so
   *  it gets the same hue at low opacity instead. */
  const bubble = (name: AccentName) => ({
    backgroundColor: isDark ? `${accent[name].base}26` : accent[name].bg,
  });
  const bubbleIcon = (name: AccentName) => (isDark ? accent[name].base : accent[name].deep);

  return (
    <Modal visible={isOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <SafeAreaView className="flex-1 bg-ink-50 dark:bg-ink-950">
        <View className="flex-row items-center justify-between px-4 py-2.5">
          <View className="flex-1 pr-3">
            <Text className="font-jakarta-extrabold text-[19px] text-ink-900 dark:text-ink-50 tracking-tight">
              How to use this app
            </Text>
            <Text className="text-[12px] text-ink-600 dark:text-ink-500 mt-0.5">
              {isSearching
                ? `${matchCount} of ${GUIDE_ENTRY_COUNT} topics match`
                : `${GUIDE_ENTRY_COUNT} topics, every feature explained`}
            </Text>
          </View>
          <Pressable
            onPress={handleClose}
            hitSlop={8}
            accessibilityLabel="Close guide"
            className="p-2 -mr-2 rounded-xl active:bg-ink-100 dark:active:bg-ink-800"
          >
            <X size={22} color={ink[500]} />
          </Pressable>
        </View>

        {/* Search */}
        <View className="px-4 pb-2">
          <View className="flex-row items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-surface dark:bg-surface-dark border border-ink-100 dark:border-ink-800">
            <Search size={16} color={inkMuted(isDark)} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search — budget, alarm, backup…"
              placeholderTextColor={inkMuted(isDark)}
              returnKeyType="search"
              className="flex-1 text-sm text-ink-900 dark:text-ink-100 p-0"
            />
            {isSearching && (
              <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                <X size={15} color={inkMuted(isDark)} />
              </Pressable>
            )}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 48, gap: 20 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* The first-run path, above the reference material — someone opening this on day
              one needs an order to do things in, not an index. Hidden while searching. */}
          {!isSearching && <FirstFiveMinutes isDark={isDark} />}

          {sections.length === 0 ? (
            <View className="items-center py-14 gap-2">
              <Text className="text-sm font-semibold text-ink-900 dark:text-ink-100">
                Nothing matches “{query.trim()}”
              </Text>
              <Text className="text-xs text-ink-600 dark:text-ink-500 text-center px-8">
                Try a plainer word — “alarm”, “budget”, “split”, “backup”, “widget”.
              </Text>
            </View>
          ) : (
            sections.map((section) => (
              <SectionBlock
                key={section.id}
                section={section}
                isDark={isDark}
                bubbleStyle={bubble(section.accent)}
                iconColor={bubbleIcon(section.accent)}
                // While searching, everything shown is already a match: collapsing it would
                // hide the answer behind one more tap.
                isEntryOpen={(key) => isSearching || openIds.has(key)}
                onToggleEntry={toggleEntry}
                disableToggle={isSearching}
              />
            ))
          )}

          <Text className="text-[11px] text-ink-600 dark:text-ink-600 text-center px-6 pt-2">
            Everything in this app runs on your phone. No account, no server, no sync —
            which is also why a backup is the only copy you will ever have.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const FIRST_STEPS = [
  'Add your accounts in Settings, with what is actually in each one right now.',
  'Record a day of spending — the capture bar on Home is the quickest way.',
  'Set a budget for the two categories that get away from you.',
  'Add your rent, salary and subscriptions as scheduled payments.',
  'Set a PIN, then export a backup. Nothing is stored anywhere but here.',
];

const FirstFiveMinutes: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <View
    className="rounded-3xl p-4 gap-3"
    style={{ backgroundColor: isDark ? `${accent.purple.base}22` : accent.purple.bg }}
  >
    <Text
      className="font-jakarta-extrabold text-[15px] tracking-tight"
      style={{ color: isDark ? '#F5F3F0' : accent.purple.deep }}
    >
      Your first five minutes
    </Text>
    {FIRST_STEPS.map((step, i) => (
      <View key={i} className="flex-row gap-3">
        <View
          className="w-[22px] h-[22px] rounded-full items-center justify-center mt-[1px]"
          style={{ backgroundColor: isDark ? accent.purple.base : '#FFFFFF' }}
        >
          <Text
            className="text-[11px] font-bold"
            style={{ color: isDark ? ink[950] : accent.purple.deep }}
          >
            {i + 1}
          </Text>
        </View>
        <Text
          className="flex-1 text-[13px] leading-[19px]"
          style={{ color: isDark ? '#E4E1EC' : accent.purple.deep }}
        >
          {step}
        </Text>
      </View>
    ))}
  </View>
);

interface SectionBlockProps {
  section: GuideSection;
  isDark: boolean;
  bubbleStyle: { backgroundColor: string };
  iconColor: string;
  isEntryOpen: (key: string) => boolean;
  onToggleEntry: (key: string) => void;
  disableToggle: boolean;
}

const SectionBlock: React.FC<SectionBlockProps> = ({
  section,
  isDark,
  bubbleStyle,
  iconColor,
  isEntryOpen,
  onToggleEntry,
  disableToggle,
}) => {
  const Icon = SECTION_ICONS[section.id] ?? BookOpen;
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center gap-3">
        <View className="w-9 h-9 rounded-2xl items-center justify-center" style={bubbleStyle}>
          <Icon size={17} color={iconColor} />
        </View>
        <View className="flex-1">
          <Text className="font-jakarta-extrabold text-[15px] text-ink-900 dark:text-ink-50 tracking-tight">
            {section.title}
          </Text>
          <Text className="text-[11.5px] text-ink-600 dark:text-ink-500">{section.blurb}</Text>
        </View>
      </View>

      <View className="rounded-3xl bg-surface dark:bg-surface-dark border border-ink-100/80 dark:border-ink-800/80 overflow-hidden">
        {section.entries.map((entry, i) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            isDark={isDark}
            accentName={section.accent}
            isOpen={isEntryOpen(`${section.id}/${entry.id}`)}
            onToggle={() => onToggleEntry(`${section.id}/${entry.id}`)}
            disableToggle={disableToggle}
            isLast={i === section.entries.length - 1}
          />
        ))}
      </View>
    </View>
  );
};

interface EntryRowProps {
  entry: GuideEntry;
  isDark: boolean;
  accentName: AccentName;
  isOpen: boolean;
  onToggle: () => void;
  disableToggle: boolean;
  isLast: boolean;
}

const EntryRow: React.FC<EntryRowProps> = ({
  entry,
  isDark,
  accentName,
  isOpen,
  onToggle,
  disableToggle,
  isLast,
}) => (
  <View className={cn(!isLast && 'border-b border-ink-100 dark:border-ink-800/60')}>
    <Pressable
      onPress={onToggle}
      disabled={disableToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      className="flex-row items-center gap-3 px-4 py-3.5 active:bg-ink-50 dark:active:bg-ink-800/40"
    >
      <View className="flex-1">
        <Text className="text-[13.5px] font-semibold text-ink-900 dark:text-ink-100">
          {entry.title}
        </Text>
        {!isOpen && (
          <Text numberOfLines={1} className="text-[11.5px] text-ink-600 dark:text-ink-500 mt-0.5">
            {entry.what}
          </Text>
        )}
      </View>
      {!disableToggle && (
        <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
          <ChevronDown size={16} color={ink[500]} />
        </View>
      )}
    </Pressable>

    {isOpen && (
      <View className="px-4 pb-4 gap-3">
        <Text className="text-[12.5px] leading-[18px] text-ink-600 dark:text-ink-400">
          {entry.what}
        </Text>

        <View className="gap-2">
          {entry.steps.map((step, i) => (
            <View key={i} className="flex-row gap-2.5">
              <Text
                className="text-[11px] font-bold w-4 text-right mt-[2px]"
                style={{ color: isDark ? accent[accentName].base : accent[accentName].deep }}
              >
                {i + 1}
              </Text>
              <Text className="flex-1 text-[13px] leading-[19px] text-ink-800 dark:text-ink-200">
                {step}
              </Text>
            </View>
          ))}
        </View>

        {entry.tip && (
          <View className="flex-row gap-2.5 rounded-2xl px-3 py-2.5 bg-ink-50 dark:bg-ink-800/50">
            <Lightbulb size={14} color={isDark ? accent.orange.base : accent.orange.deep} />
            <Text className="flex-1 text-[12px] leading-[17px] text-ink-600 dark:text-ink-300">
              {entry.tip}
            </Text>
          </View>
        )}
      </View>
    )}
  </View>
);
