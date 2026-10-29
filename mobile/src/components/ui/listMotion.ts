import { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { timing } from '../../utils/motion';

/** Staggered entrance for list rows — capped so long lists don't crawl in. */
export const listItemEntering = (index = 0) =>
  FadeInDown.springify().damping(19).mass(0.8).delay(Math.min(index * 32, 220));

/** Row exit — quick fade so deletions feel responsive. */
export const listItemExiting = FadeOut.duration(timing.fast.duration);

/** Smooth reflow when rows are added, removed, filtered, or reordered. */
export const listItemLayout = LinearTransition.springify().damping(22).stiffness(180).mass(0.9);

/**
 * How many rows at the top of a list animate. Each animated row is a Reanimated layout
 * animation, and a layout transition runs on EVERY row whenever the list reflows —
 * completing one task at the top of a long list used to animate every row below it.
 * Rows past this point just appear and move instantly, which nobody notices off-screen.
 */
export const ANIMATED_ROWS = 12;

/** Entering / exiting / layout props for row `index` — none at all past ANIMATED_ROWS. */
export function rowMotion(index: number, reduced: boolean) {
  const animate = !reduced && index < ANIMATED_ROWS;
  return {
    entering: animate ? listItemEntering(index) : undefined,
    exiting: animate ? listItemExiting : undefined,
    layout: animate ? listItemLayout : undefined,
  };
}
