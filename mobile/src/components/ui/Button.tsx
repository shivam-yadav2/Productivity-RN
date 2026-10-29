import React from 'react';
import { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { cn } from '../../utils/cn';
import { audioService } from '../../services/audioService';
import { ink, inkText } from '../../utils/theme';
import { PressableScale } from './PressableScale';

export interface ButtonProps extends Omit<PressableProps, 'onPress' | 'style'> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  /** Play the soft click on press. Off by default — a sound on every tap stops meaning anything. */
  sound?: boolean;
  className?: string;
  /** Layout style — lands on the animated wrapper, so use this (not `flex-1`) for sizing. */
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  onPress?: PressableProps['onPress'];
}

// The compact sizes stay visually compact, but their touch area is extended to roughly
// the 44pt minimum the HIG asks for, so they are not harder to hit than they look.
// (Heights are rem-based, and NativeWind's native rem is 14px: sm ≈ 28, md ≈ 35, lg ≈ 42.)
const HIT_SLOP: Record<NonNullable<ButtonProps['size']>, number> = {
  sm: 8,
  md: 5,
  lg: 2,
  icon: 5,
};

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  sound = false,
  onPress,
  disabled,
  ...props
}) => {
  const handlePress: PressableProps['onPress'] = (e) => {
    if (sound && !disabled) {
      audioService.playSoftClick();
    }
    onPress?.(e);
  };

  const baseStyles = 'flex-row items-center justify-center font-medium rounded-xl';

  const variants = {
    primary: 'bg-ink-900 dark:bg-ink-100',
    secondary: 'bg-ink-100 dark:bg-ink-800',
    outline: 'border border-ink-300 dark:border-ink-700',
    danger: 'bg-rose-600',
    ghost: '',
  };

  // Minimum heights rather than fixed ones, so a label at a large system font size grows
  // the button instead of being clipped by it.
  const sizes = {
    sm: 'px-3 py-1.5 gap-1.5 min-h-8',
    md: 'px-4 py-2 gap-2 min-h-10',
    lg: 'px-5 py-2.5 gap-2.5 min-h-12',
    icon: 'h-10 w-10 p-0',
  };

  return (
    <PressableScale
      className={cn(baseStyles, variants[variant], sizes[size], disabled && 'opacity-50', className)}
      onPress={handlePress}
      disabled={disabled}
      activeScale={0.97}
      hitSlop={HIT_SLOP[size]}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      {...props}
    >
      {children}
    </PressableScale>
  );
};

export const buttonTextColor: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'text-white dark:text-ink-900',
  secondary: 'text-ink-900 dark:text-ink-100',
  outline: 'text-ink-800 dark:text-ink-200',
  danger: 'text-white',
  ghost: 'text-ink-700 dark:text-ink-300',
};

/**
 * Icon colour for each variant — the raw-hex twin of `buttonTextColor`, since lucide icons
 * take a `color` prop rather than a className. A hard-coded white icon vanishes on the
 * primary variant in dark mode, where the fill flips to near-white.
 */
export function buttonIconColor(variant: NonNullable<ButtonProps['variant']>, isDark: boolean): string {
  switch (variant) {
    case 'primary':
      return isDark ? ink[900] : '#FFFFFF';
    case 'secondary':
      return inkText(isDark);
    case 'outline':
      return isDark ? ink[200] : ink[800];
    case 'danger':
      return '#FFFFFF';
    case 'ghost':
      return isDark ? ink[300] : ink[700];
  }
}
