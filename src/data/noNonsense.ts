/** No-nonsense mode: full screen and Do Not Disturb while the app is open. Android builds only. */
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

type NativeNoNonsense = {
  isAllowed(): boolean;
  setEnabled(on: boolean): Promise<void>;
  openAccessSettings(): Promise<void>;
};

// Missing in Expo Go, on iOS and on the web.
const native = requireOptionalNativeModule<NativeNoNonsense>('NoNonsense');

export const supported = native !== null;

export function setNoNonsense(on: boolean): void {
  native?.setEnabled(on).catch(() => {});
}

export function openAccessSettings(): void {
  native?.openAccessSettings().catch(() => {});
}

/** Whether Android lets this app use Do Not Disturb; checked again on every return to the app. */
export function useDndAllowed(): boolean {
  const [allowed, setAllowed] = useState(() => native?.isAllowed() ?? false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') setAllowed(native?.isAllowed() ?? false);
    });
    return () => sub.remove();
  }, []);
  return allowed;
}
