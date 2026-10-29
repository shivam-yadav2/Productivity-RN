import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { snackbar, SnackbarMessage } from '../../services/snackbar';
import { useReducedMotion } from '../../utils/motion';
import { ink } from '../../utils/theme';

/** Long enough to read and reach for "Undo"; shorter when there is nothing to tap. */
const DURATION_WITH_ACTION_MS = 5000;
const DURATION_MS = 3000;

interface SnackbarHostProps {
  /** Distance from the bottom of the screen, so it clears the floating tab bar. */
  bottomOffset: number;
}

/** Renders the app-wide snackbar (see services/snackbar.ts). Mounted once, in App.tsx. */
export const SnackbarHost: React.FC<SnackbarHostProps> = ({ bottomOffset }) => {
  const reduced = useReducedMotion();
  const [message, setMessage] = useState<SnackbarMessage | null>(null);
  const actedOn = useRef<number | null>(null);

  useEffect(() => snackbar.subscribe(setMessage), []);

  useEffect(() => {
    if (!message) return;
    // Sighted users see it slide in; screen reader users would otherwise never know.
    AccessibilityInfo.announceForAccessibility(
      message.actionLabel ? `${message.message}. ${message.actionLabel} available.` : message.message
    );
    const timer = setTimeout(
      () => snackbar.dismiss(message.id),
      message.actionLabel ? DURATION_WITH_ACTION_MS : DURATION_MS
    );
    return () => clearTimeout(timer);
  }, [message]);

  if (!message) return null;

  const handleAction = () => {
    // Guard against a double tap running the undo twice.
    if (actedOn.current === message.id) return;
    actedOn.current = message.id;
    message.onAction?.();
    snackbar.dismiss(message.id);
  };

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 16, right: 16, bottom: bottomOffset }}
    >
      <Animated.View
        key={message.id}
        entering={reduced ? undefined : FadeInDown.springify().damping(20)}
        exiting={reduced ? undefined : FadeOutDown.duration(160)}
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 48,
          paddingLeft: 16,
          paddingRight: message.actionLabel ? 4 : 16,
          borderRadius: 16,
          backgroundColor: ink[800],
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 10,
        }}
      >
        <Text style={{ flex: 1, color: ink[50], fontSize: 14, fontWeight: '500', paddingVertical: 12 }}>
          {message.message}
        </Text>
        {message.actionLabel && (
          <Pressable
            onPress={handleAction}
            accessibilityRole="button"
            accessibilityLabel={message.actionLabel}
            style={{ minHeight: 44, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: '#C4B5FD', fontSize: 14, fontWeight: '700' }}>{message.actionLabel}</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
};
