import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { thumbnailUrl } from '../src/utils/image.js';

function asyncHook(fn) {
  const effects = [];
  const states = [];
  const source = readFileSync(new URL('../src/components/ui.jsx', import.meta.url), 'utf8')
    .split('export function useAsync')[1].split('export function Spinner')[0];
  const useAsync = new Function('useCallback', 'useEffect', 'useRef', 'useState',
    'return function useAsync' + source)((fn) => fn, (effect) => effects.push(effect),
    (value) => ({ current: value }), (value) => {
      states.push(value);
      return [value, (next) => { value = typeof next === 'function' ? next(value) : next; states.push(value); }];
    });
  return { result: useAsync(fn), mount: effects[0], states };
}

test('StrictMode mount, cleanup, mount sends only one request', async () => {
  let calls = 0;
  const hook = asyncHook(async () => { calls++; return 'ready'; });
  hook.mount()();
  hook.mount();
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  assert.deepEqual(hook.states.at(-1), { data: 'ready', loading: false, error: null });
});

test('unmount before dispatch sends no request; reload still retries errors', async () => {
  let calls = 0;
  const hook = asyncHook(async () => { if (++calls === 1) throw new Error('offline'); return 'ready'; });
  hook.mount()();
  await new Promise(setImmediate);
  assert.equal(calls, 0);
  hook.mount();
  await new Promise(setImmediate);
  assert.equal(hook.states.at(-1).error.message, 'offline');
  await hook.result.reload();
  assert.equal(calls, 2);
  assert.equal(hook.states.at(-1).data, 'ready');
});

test('unmounted request cannot overwrite current data', async () => {
  let finish;
  const hook = asyncHook(() => new Promise((resolve) => { finish = resolve; }));
  const cleanup = hook.mount();
  await Promise.resolve();
  cleanup();
  finish('stale');
  await new Promise(setImmediate);
  assert.equal(hook.states.at(-1).data, null);
});

test('thumbnail resizes Cloudinary images and preserves version and asset path', () => {
  const src = 'https://res.cloudinary.com/laven/image/upload/v123/products/a.jpg';
  assert.equal(thumbnailUrl(src), 'https://res.cloudinary.com/laven/image/upload/c_limit,w_160,f_auto,q_auto/v123/products/a.jpg');
  for (const url of ['blob:local', 'data:image/png;base64,test', '/photo.jpg',
    'https://example.com/image/upload/a.jpg',
    'https://res.cloudinary.com/laven/image/upload/s--signature--/v123/a.jpg']) {
    assert.equal(thumbnailUrl(url), url);
  }
});
