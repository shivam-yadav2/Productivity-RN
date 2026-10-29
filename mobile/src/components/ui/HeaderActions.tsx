import React from 'react';
import { View, Pressable } from 'react-native';
import { Search, Lock } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { useSecurity } from '../../context/SecurityContext';
import { useAppActions } from '../../context/AppActionsContext';
import { inkMuted } from '../../utils/theme';
import { cn } from '../../utils/cn';

interface HeaderIconButtonProps {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  className?: string;
}

/** A 44pt round icon button — the HIG's default control size — for screen headers. */
export const HeaderIconButton: React.FC<HeaderIconButtonProps> = ({ label, onPress, children, className }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    className={cn(
      'w-[44px] h-[44px] rounded-full items-center justify-center active:bg-ink-100 dark:active:bg-ink-800',
      className
    )}
  >
    {children}
  </Pressable>
);

/**
 * Search, and Lock when a PIN is set — the two actions that used to sit in the global top
 * bar. They live in each screen's header now, so the app no longer spends a full-width
 * bar on every screen repeating the logo.
 */
export const HeaderActions: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { resolvedTheme } = useTheme();
  const { hasPin, lockApp } = useSecurity();
  const { openSearch } = useAppActions();
  const iconColor = inkMuted(resolvedTheme === 'dark');

  return (
    <View className="flex-row items-center">
      {children}
      <HeaderIconButton label="Search everything" onPress={openSearch}>
        <Search size={20} color={iconColor} />
      </HeaderIconButton>
      {hasPin && (
        <HeaderIconButton label="Lock app" onPress={lockApp}>
          <Lock size={19} color={iconColor} />
        </HeaderIconButton>
      )}
    </View>
  );
};
