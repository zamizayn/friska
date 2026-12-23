const test = require('node:test');
const assert = require('node:assert/strict');
const { weighedAmount } = require('../utils/weightSale');

// The page's own rules, which are an ES module
const load = () => import('../wstore_admin/src/counterSale.js');

test('typing the amount gives the weight, and typing the weight gives the amount', async () => {
    const { weighEntry } = await load();
    assert.deepEqual(weighEntry('amount', '300', 210), { grams: 1429, amount: 300 });
    assert.deepEqual(weighEntry('weight', '1.34', 210), { grams: 1340, amount: 281 });
    for (const text of ['', '0', '.', 'abc', '-1']) {
        assert.equal(weighEntry('weight', text, 210), null);
        assert.equal(weighEntry('amount', text, 210), null);
    }
    assert.equal(weighEntry('weight', '1.2345', 210), null);
});

test('any whole amount is billed exactly as typed, up to ₹1,000 per kg', async () => {
    const { gramsForAmount } = await load();
    for (const price of [40, 199.5, 210, 333, 780, 999]) {
        for (let amount = 1; amount <= 2000; amount++) {
            assert.equal(weighedAmount(gramsForAmount(amount, price), price), amount, `₹${amount} at ₹${price}/kg`);
        }
    }
});

test('Offline shows what sells by weight, Online what sells by the piece, Both everything', async () => {
    const { SHOW_FILTERS } = await load();
    const products = [
        { name: 'offline', isOffline: true, pricePerKg: 210 },
        { name: 'both', isOffline: false, pricePerKg: 200 },
        { name: 'online', isOffline: false, pricePerKg: null }
    ];
    const shown = Object.fromEntries(SHOW_FILTERS.map(([id, , match]) => [id, products.filter(match).map(p => p.name)]));
    assert.deepEqual(shown, { both: ['offline', 'both', 'online'], offline: ['offline', 'both'], online: ['both', 'online'] });
});

test('phone numbers get the country code WhatsApp needs', async () => {
    const { cleanPhone } = await load();
    assert.equal(cleanPhone('98000 00001'), '919800000001');
    assert.equal(cleanPhone('09800000001'), '919800000001');
    assert.equal(cleanPhone('+91 9800000001'), '919800000001');
    assert.equal(cleanPhone('98000'), null);
});
