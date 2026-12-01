import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adminReturnTo, adminReturnLabel } from '../src/utils/adminNavigation.js';

test('return navigation keeps the selected item and filters', () => {
  for (const path of [
    '/admin/products?category=CAT001&status=off&product=PRO001&keyword=vali',
    '/admin/categories?category=CAT002&status=stopped&brand=test',
    '/admin/chat?customer=USR001&keyword=Nguy%E1%BB%85n',
    '/admin/customers?status=locked&keyword=test',
  ]) {
    const link = new URLSearchParams({ returnTo: path });
    assert.equal(adminReturnTo(link.get('returnTo'), '/admin/products'), path);
  }
  assert.equal(adminReturnLabel('/admin/chat?customer=USR001'), 'Chat với khách');
  assert.equal(adminReturnLabel('/admin/categories?category=CAT001'), 'Loại sản phẩm');
});

test('missing or invalid return locations use a known admin page', () => {
  for (const value of [undefined, '', 'https://example.com', '//example.com', '/login',
    '/admin/products/../../login', '/admin/products#other', '/admin/chat\n']) {
    assert.equal(adminReturnTo(value, '/admin/customers'), '/admin/customers');
  }
});

test('returning to an older chat loads its page before selecting another customer', () => {
  const source = readFileSync(new URL('../src/pages/admin/ChatConsolePage.jsx', import.meta.url), 'utf8');
  const selection = source.slice(source.indexOf('  const targetPending ='),
    source.indexOf('  useEffect(() => {\n    if (!search'));
  const choose = new Function('convs', 'active', 'next', 'loadingMore', 'conversationError', 'loadMore', 'useEffect',
    `${selection}\nreturn selectedId;`);
  let loads = 0;
  const run = (convs, next) => choose(convs, 'old-customer', next, false, null,
    () => { loads++; }, (effect) => effect());
  assert.equal(run([{ customerId: 'recent-customer' }], 'next-page'), undefined);
  assert.equal(loads, 1);
  assert.equal(run([{ customerId: 'recent-customer' }, { customerId: 'old-customer' }], null), 'old-customer');
  assert.equal(loads, 1);
  assert.equal(run([{ customerId: 'recent-customer' }], null), 'recent-customer');
});
