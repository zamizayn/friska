const test = require('node:test');
const assert = require('node:assert/strict');
const { parseWebhookBatch, profileNameFor } = require('../utils/webhookBatch');

const msg = (from, id) => ({ from, id, type: 'text', text: { body: 'hi' } });

test('every message in the batch is returned, not just the first', () => {
    const body = { entry: [
        { changes: [{ value: { metadata: { phone_number_id: 'p' }, messages: [msg('1', 'a'), msg('2', 'b'), msg('3', 'c')] } }] },
        { changes: [{ value: { metadata: { phone_number_id: 'p' }, messages: [msg('4', 'd')] } }, { value: { messages: [msg('5', 'e')] } }] },
    ] };
    const { conversations } = parseWebhookBatch(body);
    assert.deepEqual(conversations.map(c => c.map(x => x.message.id)), [['a'], ['b'], ['c'], ['d'], ['e']]);
});

test('messages from one customer stay together in order', () => {
    const body = { entry: [{ changes: [{ value: { messages: [msg('1', 'a'), msg('2', 'b'), msg('1', 'c')] } }] }] };
    assert.deepEqual(parseWebhookBatch(body).conversations.map(c => c.map(x => x.message.id)), [['a', 'c'], ['b']]);
});

test('all statuses are returned and junk bodies are safe', () => {
    const body = { entry: [{ changes: [{ value: { statuses: [{ id: '1' }, { id: '2' }] } }] }] };
    assert.deepEqual(parseWebhookBatch(body).statuses.map(s => s.id), ['1', '2']);
    for (const bad of [undefined, null, {}, { entry: [{}] }, { entry: [{ changes: [{}] }] }]) {
        assert.deepEqual(parseWebhookBatch(bad), { statuses: [], conversations: [] });
    }
});

test('the profile name is matched to the sender', () => {
    const value = { contacts: [{ wa_id: '1', profile: { name: 'Asha' } }, { wa_id: '2', profile: { name: 'Ben' } }] };
    assert.equal(profileNameFor(value, '2'), 'Ben');
    assert.equal(profileNameFor(value, '9'), '');
    assert.equal(profileNameFor({ contacts: [{ wa_id: 'x', profile: { name: 'Solo' } }] }, '9'), 'Solo');
});
