// Static checks on the Android and CI configuration (security review 2026-10-27, findings 5–7).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the only network address the app may reach is the newest release (the update notice)', () => {
  const url = /LATEST_RELEASE_URL = '([^']+)'/.exec(read('src/update.ts'))![1];
  assert.equal(/connect-src ([^;"]+)/.exec(read('index.html'))![1], `'self' ${url}`);
});

test('file sharing covers only the CNTR folders', () => {
  const paths = read('android/app/src/main/res/xml/file_paths.xml');
  assert.doesNotMatch(paths, /path="\."/);
  const shared = [...paths.matchAll(/<(\w+-path)[^>]*path="([^"]*)"/g)].map(([, kind, path]) => `${kind}:${path}`);
  assert.deepEqual(shared.sort(), ['cache-path:CNTR/', 'external-path:Documents/CNTR/']);
});

test('CI runs with a read-only token, pinned third-party actions and a cleaned-up keystore', () => {
  const workflow = read('.github/workflows/build-apk.yml');
  assert.match(workflow, /^permissions:\s*\n\s+contents: read/m);
  const thirdParty = [...workflow.matchAll(/uses:\s*([^\s#]+)/g)].map(([, ref]) => ref).filter((ref) => !ref.startsWith('actions/'));
  assert.ok(thirdParty.length > 0);
  for (const ref of thirdParty) assert.match(ref, /@[0-9a-f]{40}$/, `${ref} is not pinned to a commit`);
  assert.match(workflow, /trap 'rm -f "\$CNTR_KEYSTORE_FILE"' EXIT/);
});

test('every branch is signed with the release key, so any build installs over any other', () => {
  const workflow = read('.github/workflows/build-apk.yml');
  assert.match(workflow, /KEYSTORE_BASE64: \$\{\{ secrets\.CNTR_KEYSTORE_BASE64 \}\}/);
});

test('tablets (not phones) can be held upright for the gachas, Android 16 included', () => {
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true"/);
  assert.match(read('android/app/src/main/java/com/cntr/app/ScreenPlugin.java'), /smallestScreenWidthDp >= 600/);
  assert.match(read('android/app/src/main/java/com/cntr/app/MainActivity.java'), /registerPlugin\(ScreenPlugin\.class\)/);
});
