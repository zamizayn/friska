const test = require('node:test');
const assert = require('node:assert/strict');
const { summariseProductSales, topProductsByRevenue } = require('../utils/productSales');

const packs = (id, name, quantity, price = 220) => ({ id, name, quantity, price });
const weighed = (id, name, quantity, price, lineTotal) => ({ id, name, unit: 'kg', quantity, price, lineTotal });
const store = {
    subtotalBeforeTax: 1146,
    items: [packs(19, 'Curry Cut', 2), weighed(19, 'Curry Cut', 1.34, 200, 268), weighed(19, 'Curry Cut', 0.87, 200, 174), weighed(18, 'Biriyani Cut', 1.255, 210, 264)]
};
const online = { subtotalBeforeTax: 660, items: [{ ...packs(19, 'Curry Cut', 3), isCatalog: true }] };

test('pieces and weight are never added together', () => {
    const sales = summariseProductSales([store, online]);
    assert.deepEqual(sales.get(19), { totalQuantity: 5, totalGrams: 2210, packRevenue: 1100, weightRevenue: 442 });
    assert.deepEqual(sales.get(18), { totalQuantity: 0, totalGrams: 1255, packRevenue: 0, weightRevenue: 264 });
});

test('a discount is spread over packs and weighed lines', () => {
    const sales = summariseProductSales([{ ...store, discountAmount: 46 }]);
    const total = [...sales.values()].reduce((sum, s) => sum + s.packRevenue + s.weightRevenue, 0);
    assert.equal(Math.round(total * 100) / 100, 1100);
});

test('items saved as text and lines without a product are handled', () => {
    const sales = summariseProductSales([{ items: JSON.stringify([packs(1, 'A', 1), { name: 'Catalog Order', quantity: 1, price: 0 }]) }, { items: null }]);
    assert.equal(sales.size, 1);
});

test('top products rank by revenue', () => {
    assert.deepEqual(topProductsByRevenue([store, online]), [
        { name: 'Curry Cut', count: 5, grams: 2210, revenue: 1542 },
        { name: 'Biriyani Cut', count: 0, grams: 1255, revenue: 264 }
    ]);
});
