import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/ChatWidget.jsx', import.meta.url), 'utf8');
const body = source.split('async function loadHistoryNearTop(body) {')[1].split('\n  useLayoutEffect')[0];
function handler(onLoadOlder) {
  return new Function('onLoadOlder', 'loadingHistory', 'return async function loadHistoryNearTop(body) {' + body)(onLoadOlder, { current: false });
}

test('loads history only within 100px of the top and stops when no loader is supplied', async () => {
  let calls = 0;
  const load = handler(async () => { calls++; });
  await load({ scrollTop: 101 });
  assert.equal(calls, 0);
  await load({ scrollTop: 100 });
  assert.equal(calls, 1);
  await handler(undefined)({ scrollTop: 0 });
});

test('rapid scroll events share one pending load and allow the next page afterwards', async () => {
  let finish;
  let calls = 0;
  const load = handler(() => { calls++; return new Promise((resolve) => { finish = resolve; }); });
  const pending = load({ scrollTop: 20 });
  await load({ scrollTop: 10 });
  await load({ scrollTop: 0 });
  assert.equal(calls, 1);
  finish();
  await pending;
  const next = load({ scrollTop: 0 });
  assert.equal(calls, 2);
  finish();
  await next;
});
