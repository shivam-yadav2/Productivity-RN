import React, { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { spring, timing, useReducedMotion } from '../../utils/motion';
import { inkText, surface } from '../../utils/theme';
import { audioService } from '../../services/audioService';

type IconType = React.ComponentType<{ size?: number; color?: string }>;

interface TabBarButtonProps {
  label: string;
  icon: IconType;
  active: boolean;
  isDark: boolean;
  onPress: () => void;
}

const HEIGHT = 52;

/**
 * A floating-pill nav item: icon over a short label, with a soft highlight springing in
 * behind the active one. The label is there because the HIG asks for tab labels — an
 * icon alone left people guessing what "Documents" or the checkbox tab held. The pill
 * itself (see App.tsx) is always dark in either app theme, so the highlight only ever
 * needs to contrast against that one background.
 */
export const TabBarButton: React.FC<TabBarButtonProps> = ({ label, icon: Icon, active, isDark, onPress }) => {
  const reduced = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    progress.value = reduced
      ? active
        ? 1
        : 0
      : active
        ? withSpring(1, spring.pop)
        : withTiming(0, timing.base);
  }, [active, reduced, progress]);

  const highlightStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.8 + progress.value * 0.2 }],
  }));

  const activeColor = inkText(isDark);
  const idleColor = '#A9A6B0';

  return (
    <Pressable
      // Fired on touch-down rather than bundled into onPress, so the tick is felt the
      // instant a finger lands — not after `onPress` also runs the tab switch + whatever
      // that newly-shown screen's first mount costs, which is what made this feel delayed.
      onPressIn={() => {
        if (active) return;
        audioService.triggerHaptic('light');
      }}
      onPress={onPress}
      style={{ flex: 1, height: HEIGHT, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 2,
            right: 2,
            borderRadius: 18,
            backgroundColor: isDark ? surface.dark : surface.light,
          },
          highlightStyle,
        ]}
      />
      <Icon size={19} color={active ? activeColor : idleColor} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        // The bar has a fixed height; past this the label would push the icon out of it.
        maxFontSizeMultiplier={1.2}
        style={{
          marginTop: 3,
          fontSize: 11,
          fontWeight: active ? '700' : '600',
          color: active ? activeColor : idleColor,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
};
