import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('chat search matches name, ID, email and phone without requiring a complete profile', () => {
  const source = readFileSync(new URL('../src/pages/admin/ChatConsolePage.jsx', import.meta.url), 'utf8');
  const filter = source.slice(source.indexOf('  const search ='), source.indexOf('  const loadingMore ='));
  const find = new Function('convs', 'customerSearch', `${filter}\nreturn filteredConvs;`);
  const rows = [
    { customerId: 'USR001', customer: { fullName: 'Nguyễn An', email: 'An@Example.com', phone: '0912345678' } },
    { customerId: 'USR002', customer: null },
  ];
  for (const term of ['nguyễn', 'usr001', '  AN@EXAMPLE.COM  ', '123456']) {
    assert.deepEqual(find(rows, term), [rows[0]]);
  }
  assert.deepEqual(find(rows, 'usr002'), [rows[1]]);
  assert.deepEqual(find(rows, 'missing'), []);
  assert.deepEqual(find(rows, ''), rows);
});
