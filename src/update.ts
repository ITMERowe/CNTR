// The update notice: the only thing in CNTR that uses the network. It reads the newest release's version number
// from GitHub, at most once a day, when Settings is opened in the installed app. Nothing of the seller's is sent.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { loadSettings, saveSettings } from './storage';
import { isNewer } from './version';

/** Also listed in index.html's connect-src; tests/config.test.ts keeps the two the same. */
export const LATEST_RELEASE_URL = 'https://api.github.com/repos/ITMERowe/CNTR/releases/latest';
const GITHUB_URL = 'https://github.com/ITMERowe/CNTR/releases/latest';
const DAY = 24 * 60 * 60 * 1000;
/** A cache, not data: not in backups, and losing it only means asking again. */
const CACHE_KEY = 'cntrUpdate';

const InstallSource = registerPlugin<{ get(): Promise<{ installer: string }> }>('InstallSource');

function cached(): { at: number; version: string } | null {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    return typeof value?.at === 'number' && typeof value.version === 'string' ? value : null;
  } catch {
    return null;
  }
}

async function latestVersion(): Promise<string> {
  const last = cached();
  // A time in the future (the phone's clock was moved back) asks again.
  if (last && Date.now() - last.at >= 0 && Date.now() - last.at < DAY) return last.version;
  try {
    const reply = await fetch(LATEST_RELEASE_URL, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const version: unknown = reply.ok ? (await reply.json()).tag_name : null;
    // A refused answer (rate limit, sign-in wall) waits a day too.
    if (typeof version !== 'string') {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), version: last?.version ?? '' }));
      return last?.version ?? '';
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), version }));
    return version;
  } catch {
    return last?.version ?? ''; // offline: say nothing new, try again next time
  }
}

export function initUpdateNotice(current: string) {
  const toggle = document.getElementById('updateCheckToggle') as HTMLInputElement;
  const card = document.getElementById('updateCard')!;
  const link = document.getElementById('updateLink') as HTMLAnchorElement;
  const refresh = async () => {
    if (!Capacitor.isNativePlatform() || !loadSettings().updateCheck) return void (card.hidden = true);
    const version = await latestVersion();
    if (!loadSettings().updateCheck || !isNewer(version, current)) return void (card.hidden = true);
    const { installer } = await InstallSource.get().catch(() => ({ installer: '' }));
    // Play updates its own installs, and can be behind the GitHub release.
    if (installer === 'com.android.vending') return void (card.hidden = true);
    link.href = GITHUB_URL;
    document.getElementById('updateVersion')!.textContent = version.replace(/^v/, '');
    card.hidden = false;
  };
  toggle.checked = loadSettings().updateCheck;
  toggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), updateCheck: toggle.checked });
    void refresh();
  });
  document.addEventListener('screenchange', () => {
    if (document.querySelector('.screen.active')?.id === 'settingsScreen') void refresh();
  });
}
