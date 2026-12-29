import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { WidgetPalette } from './widgetTheme';

interface SavingsChallengeWidgetProps {
  /** null when there is no active challenge yet. */
  hasChallenge: boolean;
  name: string;
  savedText: string;
  totalText: string;
  remainingText: string;
  percent: number; // 0-100
  cutCount: number;
  totalCount: number;
  done: boolean;
  /** Today's suggested number + amount, or null when complete / none. */
  pickNumber: number | null;
  pickAmountText: string;
  palette: WidgetPalette;
  /** Widget size in dp, so type/bar scale instead of clipping on resize. */
  width: number;
  height: number;
}

/**
 * Home-screen widget for the 365-day savings challenge: progress at a glance plus the
 * number to cut today. Tapping opens the challenge in the app. Everything scales off the
 * dp bounds the launcher hands in, so it reads cleanly from a small 3x2 up to a full 5x4.
 */
export function SavingsChallengeWidget({
  hasChallenge,
  name,
  savedText,
  totalText,
  remainingText,
  percent,
  cutCount,
  totalCount,
  done,
  pickNumber,
  pickAmountText,
  palette,
  width,
  height,
}: SavingsChallengeWidgetProps) {
  const pad = height < 110 ? 12 : 16;
  const compact = height < 120 || width < 190;
  const roomy = height >= 190 && width >= 260;

  // Progress bar is drawn in dp (RemoteViews percentage widths are unreliable): the track
  // spans the content width, the fill is that width scaled by the percent.
  const contentWidth = Math.max(40, width - pad * 2);
  const barHeight = compact ? 8 : 12;
  const fillWidth = Math.max(0, Math.min(contentWidth, Math.round((contentWidth * percent) / 100)));

  const amountSize = compact ? 20 : roomy ? 34 : 27;

  if (!hasChallenge) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'personalapp://savings' }}
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: palette.bg as any,
          borderRadius: 24,
          padding: pad,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <TextWidget
          text="Savings Challenge"
          style={{ fontSize: 14, fontWeight: '800', color: palette.text as any, marginBottom: 4 }}
        />
        <TextWidget
          text="Tap to start cutting a number a day"
          maxLines={2}
          truncate="END"
          style={{ fontSize: 12, fontWeight: '500', color: palette.muted as any, textAlign: 'center' }}
        />
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'personalapp://savings' }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: palette.bg as any,
        borderRadius: 24,
        padding: pad,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Header */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text={name}
          maxLines={1}
          truncate="END"
          style={{ fontSize: compact ? 11 : 13, fontWeight: '800', color: palette.text as any }}
        />
        <TextWidget
          text={`${cutCount}/${totalCount}`}
          style={{ fontSize: compact ? 10 : 12, fontWeight: '700', color: palette.faint as any }}
        />
      </FlexWidget>

      {/* Saved amount */}
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
        <TextWidget
          text={savedText}
          maxLines={1}
          truncate="END"
          style={{ fontSize: amountSize, fontWeight: '800', color: palette.text as any }}
        />
        {!compact && (
          <TextWidget
            text={`of ${totalText} · ${remainingText} to go`}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 11, fontWeight: '500', color: palette.muted as any, marginTop: 2 }}
          />
        )}
      </FlexWidget>

      {/* Progress bar (drawn in dp) */}
      <FlexWidget
        style={{
          width: contentWidth,
          height: barHeight,
          borderRadius: barHeight / 2,
          backgroundColor: palette.track as any,
          flexDirection: 'row',
        }}
      >
        <FlexWidget
          style={{
            width: fillWidth,
            height: barHeight,
            borderRadius: barHeight / 2,
            backgroundColor: palette.accentFill as any,
          }}
        />
      </FlexWidget>

      {/* Today's pick / done */}
      {done ? (
        <FlexWidget
          style={{
            width: 'match_parent',
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: compact ? 7 : 10,
            backgroundColor: palette.accentBg as any,
            flexDirection: 'row',
            justifyContent: 'center',
          }}
        >
          <TextWidget
            text="🏆 Challenge complete!"
            maxLines={1}
            truncate="END"
            style={{ fontSize: compact ? 12 : 14, fontWeight: '700', color: palette.accentText as any }}
          />
        </FlexWidget>
      ) : pickNumber != null ? (
        <FlexWidget
          style={{
            width: 'match_parent',
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: compact ? 7 : 10,
            backgroundColor: palette.accentBg as any,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <TextWidget
            text={compact ? 'Today' : "Today's pick"}
            style={{ fontSize: compact ? 11 : 12, fontWeight: '600', color: palette.accentText as any }}
          />
          <TextWidget
            text={`Cut #${pickNumber} · ${pickAmountText}`}
            maxLines={1}
            truncate="END"
            style={{ fontSize: compact ? 12 : 14, fontWeight: '800', color: palette.accentText as any }}
          />
        </FlexWidget>
      ) : (
        <FlexWidget style={{ width: 'match_parent' }} />
      )}
    </FlexWidget>
  );
}
