const test = require('node:test');
const assert = require('node:assert/strict');
const links = require('../services/catalogLinkRequests');

const ME = '919000000001';
const OTHER = '919000000002';

test('the full flow hands the phone number to the requesting browser, once', () => {
    const r = links.create(1);
    assert.match(r.code, /^[A-HJKMNP-Z2-9]{6}$/);
    assert.ok(r.pollToken.length >= 40);
    assert.deepEqual(links.collect(r.pollToken, 1), { status: 'pending' });
    assert.equal(links.claim(r.code.toLowerCase(), 1, ME), true);
    assert.deepEqual(links.collect(r.pollToken, 1), { status: 'pending' });       // sent, not yet confirmed
    assert.equal(links.approve(r.code, 1, ME), true);
    assert.deepEqual(links.collect(r.pollToken, 1), { status: 'approved', phone: ME });
    assert.deepEqual(links.collect(r.pollToken, 1), { status: 'expired' });       // single use
});

test('the code alone never collects anything', () => {
    const r = links.create(1);
    links.claim(r.code, 1, ME);
    links.approve(r.code, 1, ME);
    assert.deepEqual(links.collect(r.code, 1), { status: 'expired' });
    assert.deepEqual(links.collect('', 1), { status: 'expired' });
    assert.deepEqual(links.collect(undefined, 1), { status: 'expired' });
});

test('only the first number to send a code can use it, and approval needs a claim', () => {
    const r = links.create(1);
    assert.equal(links.approve(r.code, 1, ME), false);
    assert.equal(links.claim(r.code, 1, ME), true);
    assert.equal(links.claim(r.code, 1, ME), true);        // sending it twice is fine
    assert.equal(links.claim(r.code, 1, OTHER), false);
    assert.equal(links.approve(r.code, 1, OTHER), false);
    assert.equal(links.reject(r.code, 1, OTHER), false);
});

test('tapping No cancels the request', () => {
    const r = links.create(1);
    links.claim(r.code, 1, ME);
    assert.equal(links.reject(r.code, 1, ME), true);
    assert.equal(links.approve(r.code, 1, ME), false);
    assert.deepEqual(links.collect(r.pollToken, 1), { status: 'expired' });
});

test('a request belongs to one store', () => {
    const r = links.create(1);
    assert.equal(links.claim(r.code, 2, ME), false);
    links.claim(r.code, 1, ME);
    links.approve(r.code, 1, ME);
    assert.deepEqual(links.collect(r.pollToken, 2), { status: 'expired' });
});

test('everything stops after five minutes', () => {
    const realNow = Date.now;
    try {
        const r = links.create(1);
        links.claim(r.code, 1, ME);
        Date.now = () => realNow() + links.LIFETIME_MS + 1;
        assert.equal(links.approve(r.code, 1, ME), false);
        assert.deepEqual(links.collect(r.pollToken, 1), { status: 'expired' });
    } finally {
        Date.now = realNow;
    }
});

test('the number of waiting requests is capped, and expired ones free the space', () => {
    const realNow = Date.now;
    try {
        Date.now = () => realNow() + 3600e3;               // clears anything left by earlier tests
        let made = 0;
        while (links.create(1)) made++;
        assert.equal(made, 5000);
        Date.now = () => realNow() + 7200e3;
        assert.ok(links.create(1));
    } finally {
        Date.now = realNow;
    }
});
