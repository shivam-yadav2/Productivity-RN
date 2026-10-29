import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { BookOpen, ChevronRight } from 'lucide-react-native';
import { SettingsView } from '../components/settings/SettingsView';
import { Card } from '../components/ui/Card';
import { useTheme } from '../context/ThemeContext';
import { accent } from '../utils/theme';
import { GUIDE_ENTRY_COUNT } from '../content/guideContent';
import { HeaderActions } from '../components/ui/HeaderActions';

interface SettingsScreenProps {
  onOpenAccountsManager: () => void;
  onOpenCategoriesManager: () => void;
  onOpenGuide: () => void;
}

const SettingsScreenImpl: React.FC<SettingsScreenProps> = ({
  onOpenAccountsManager,
  onOpenCategoriesManager,
  onOpenGuide,
}) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 56, gap: 16 }}>
      <View className="flex-row items-center justify-between pt-1">
        <View className="flex-1 pr-2">
          <Text
            accessibilityRole="header"
            className="text-xl font-bold text-ink-900 dark:text-ink-100 tracking-tight"
          >
            Settings
          </Text>
          <Text className="text-xs text-ink-600 dark:text-ink-500">Preferences, privacy and backups</Text>
        </View>
        <HeaderActions />
      </View>

      {/* Above the settings themselves: the answer to "how does this work" belongs where
          someone already goes when they are looking for something. */}
      <Card variant="interactive" onPress={onOpenGuide} className="flex-row items-center gap-3">
        <View
          className="w-10 h-10 rounded-2xl items-center justify-center"
          style={{ backgroundColor: isDark ? `${accent.purple.base}26` : accent.purple.bg }}
        >
          <BookOpen size={18} color={isDark ? accent.purple.base : accent.purple.deep} />
        </View>
        <View className="flex-1">
          <Text className="text-sm font-semibold text-ink-900 dark:text-ink-100">
            How to use this app
          </Text>
          <Text className="text-[11.5px] text-ink-600 dark:text-ink-500 mt-0.5">
            {GUIDE_ENTRY_COUNT} topics — every feature, and the steps to use it
          </Text>
        </View>
        <ChevronRight size={18} color={accent.purple.base} />
      </Card>

      <SettingsView onOpenAccountsManager={onOpenAccountsManager} onOpenCategoriesManager={onOpenCategoriesManager} />
    </ScrollView>
  );
};

// Memoised: App re-renders whenever a sheet opens or closes, and that should not
// re-render every mounted tab behind it. App passes stable callbacks, so this holds.
export const SettingsScreen = React.memo(SettingsScreenImpl);
