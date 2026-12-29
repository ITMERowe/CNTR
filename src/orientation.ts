import { Capacitor, registerPlugin } from '@capacitor/core';

// android/.../ScreenPlugin.java decides what a tablet is. The web build can't turn the screen.
const Screen = registerPlugin<{ portrait(options: { on: boolean }): Promise<void> }>('Screen');

/** Upright while a gacha is open; `false` hands rotation back to the device. */
export function portrait(on: boolean) {
  if (Capacitor.isNativePlatform()) Screen.portrait({ on }).catch(() => {});
}
