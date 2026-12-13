import { Platform, Vibration } from 'react-native';

const android = Platform.OS === 'android';

/** Short tick for taps, flips and navigation. */
export function tick(ms = 8): void {
  if (android) Vibration.vibrate(ms);
}

/** Stronger confirmation when a grade is committed. */
export function commit(): void {
  if (android) Vibration.vibrate(14);
}

/** Finish-of-session pattern. */
export function success(): void {
  if (android) Vibration.vibrate([0, 18, 60, 24]);
}

/** Validation failure. */
export function warn(): void {
  if (android) Vibration.vibrate([0, 12, 80, 12]);
}
