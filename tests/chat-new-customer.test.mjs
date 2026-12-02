import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/admin/ChatConsolePage.jsx', import.meta.url), 'utf8');

test('explicit customer stays selected even without an existing conversation', () => {
  const expression = source.match(/const selectedId = (.*);/)[1];
  const select = new Function('active', 'convs', `return ${expression};`);
  assert.equal(select('NEW', [{ customerId: 'OTHER' }]), 'NEW');
  assert.equal(select('NEW', []), 'NEW');
  assert.equal(select(null, [{ customerId: 'OTHER' }]), 'OTHER');
});

test('direct subscription initializes an empty thread and receives the first message', () => {
  const merge = new Function('MESSAGE_BATCH_SIZE', `${source.slice(source.indexOf('function mergeRecent'), source.indexOf('function ConversationPage'))}; return mergeRecent;`)(10);
  const empty = merge(undefined, []);
  assert.deepEqual(empty.messages, []);
  assert.equal(empty.hasMore, false);
  const message = { id: '001', nguoiGuiId: 'STAFF', noiDung: 'Xin chào' };
  assert.deepEqual(merge(empty, [message]).messages, [message]);
});

test('missing conversation fetches the chosen profile and subscribes to its messages', async () => {
  const body = source.split('    if (!client || !missingConversation) return;')[1]
    .split('\n  }, [client, active, missingConversation]);')[0];
  const merge = new Function('MESSAGE_BATCH_SIZE', `${source.slice(source.indexOf('function mergeRecent'), source.indexOf('function ConversationPage'))}; return mergeRecent;`)(10);
  let receive, profile, stopped = false;
  const client = { subscribeMessages(id, callback) {
    assert.equal(id, 'NEW'); receive = callback; return () => { stopped = true; };
  } };
  let state = { client, threads: {} };
  const cleanup = new Function('client', 'active', 'getCustomer', 'setTargetCustomer', 'setConversationError', 'setPagination', 'mergeRecent', 'MESSAGE_BATCH_SIZE', body)(
    client, 'NEW', async (id) => { assert.equal(id, 'NEW'); return { fullName: 'Khách mới' }; },
    (value) => { profile = value; }, (error) => { throw error; },
    (update) => { state = update(state); }, merge, 10,
  );
  receive([]);
  assert.deepEqual(state.threads.NEW.messages, []);
  receive([{ id: '001', noiDung: 'Xin chào' }]);
  assert.equal(state.threads.NEW.messages[0].noiDung, 'Xin chào');
  await Promise.resolve();
  assert.equal(profile.customerId, 'NEW');
  cleanup();
  assert.equal(stopped, true);
});
