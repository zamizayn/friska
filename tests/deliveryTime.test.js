const test = require('node:test');
const assert = require('node:assert/strict');
const {
    parseDeliveryMinutes, formatDeliveryTime, cartDeliveryMinutes, cartDeliveryLine
} = require('../utils/deliveryTime');

test('blank, null and zero clear the estimate', () => {
    for (const raw of [undefined, null, '', '  ', 'null', '0', 0]) {
        assert.deepEqual(parseDeliveryMinutes(raw), { value: null }, String(raw));
    }
});

test('whole minutes from forms are stored as numbers', () => {
    assert.deepEqual(parseDeliveryMinutes('120'), { value: 120 });
    assert.deepEqual(parseDeliveryMinutes(45), { value: 45 });
});

test('anything that is not whole minutes within 30 days is refused', () => {
    for (const raw of ['-5', '1.5', 'abc', '2h', String(30 * 24 * 60 + 1)]) {
        assert.ok(parseDeliveryMinutes(raw).error, raw);
    }
    assert.deepEqual(parseDeliveryMinutes(String(30 * 24 * 60)), { value: 43200 });
});

test('estimates read in the largest whole units', () => {
    assert.equal(formatDeliveryTime(30), '30 mins');
    assert.equal(formatDeliveryTime(1), '1 min');
    assert.equal(formatDeliveryTime(60), '1 hour');
    assert.equal(formatDeliveryTime(90), '1 hour 30 mins');
    assert.equal(formatDeliveryTime(120), '2 hours');
    assert.equal(formatDeliveryTime(1440), '1 day');
    assert.equal(formatDeliveryTime(2 * 1440), '2 days');
    assert.equal(formatDeliveryTime(1440 + 120 + 5), '1 day 2 hours');
});

test('no estimate formats as empty', () => {
    for (const m of [null, undefined, 0, -10, 'abc', 1.5]) assert.equal(formatDeliveryTime(m), '');
});

test('a cart takes as long as its slowest item, ignoring items without an estimate', () => {
    const items = [{ deliveryTimeMinutes: 120 }, { deliveryTimeMinutes: null }, { deliveryTimeMinutes: 1440 }, {}];
    assert.equal(cartDeliveryMinutes(items), 1440);
    assert.equal(cartDeliveryLine(items), '🚚 Estimated delivery: 1 day');
});

test('a cart with no estimates shows nothing', () => {
    assert.equal(cartDeliveryMinutes([{ name: 'a' }, { deliveryTimeMinutes: null }]), null);
    assert.equal(cartDeliveryLine([]), '');
    assert.equal(cartDeliveryLine(null), '');
});
