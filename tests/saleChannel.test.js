const test = require('node:test');
const assert = require('node:assert/strict');
const { applySaleChannel } = require('../utils/saleChannel');

test('a new offline product needs only a price per kg', () => {
    const data = { name: 'Biriyani Cut', isOffline: 'true', price: '', mrp: '', stock: '50', pricePerKg: 210 };
    assert.equal(applySaleChannel(data), null);
    assert.deepEqual(data, { name: 'Biriyani Cut', isOffline: true, price: 0, stock: 0, pricePerKg: 210 });
    assert.match(applySaleChannel({ isOffline: 'true', pricePerKg: null }), /price per kg/);
});

test('making a product offline keeps its saved price, MRP and stock', () => {
    const data = { isOffline: 'true', price: 230, mrp: 270, stock: 8 };
    assert.equal(applySaleChannel(data, { isOffline: false, price: 230, pricePerKg: 210 }), null);
    assert.deepEqual(data, { isOffline: true });
});

test('an offline product cannot lose its price per kg, even when isOffline is not sent', () => {
    assert.match(applySaleChannel({ pricePerKg: null }, { isOffline: true, pricePerKg: 210 }), /price per kg/);
    assert.equal(applySaleChannel({ name: 'x' }, { isOffline: true, pricePerKg: 210 }), null);
});

test('going back online needs a price', () => {
    assert.match(applySaleChannel({ isOffline: 'false' }, { isOffline: true, price: 0 }), /price/);
    assert.equal(applySaleChannel({ isOffline: 'false', price: 230 }, { isOffline: true, price: 0 }), null);
});

test('online products are left as they were sent', () => {
    const data = { price: 230, mrp: 270, stock: 8 };
    assert.equal(applySaleChannel(data), null);
    assert.deepEqual(data, { price: 230, mrp: 270, stock: 8 });
});
