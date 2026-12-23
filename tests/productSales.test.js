const test = require('node:test');
const assert = require('node:assert/strict');
const { summariseProductSales, viewProductSales, topProductsByRevenue } = require('../utils/productSales');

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

test('the page view follows the sale type and product filter', () => {
    const rows = [
        { id: 1, pricePerKg: null, totalQuantity: 2, totalGrams: 0, packRevenue: 300, weightRevenue: 0 },
        { id: 2, pricePerKg: 200, totalQuantity: 1, totalGrams: 500, packRevenue: 230, weightRevenue: 100 },
        { id: 3, pricePerKg: 210, totalQuantity: 0, totalGrams: 0, packRevenue: 0, weightRevenue: 0 }
    ];
    const shown = (options) => viewProductSales(rows, options).products.map(p => [p.id, p.shownRevenue, p.share]);
    assert.deepEqual(shown(), [[2, 330, 52], [1, 300, 48], [3, 0, 0]]);
    assert.deepEqual(shown({ saleType: 'packed' }), [[1, 300, 57], [2, 230, 43], [3, 0, 0]]);
    // Products never sold by weight are left out
    assert.deepEqual(shown({ saleType: 'weight' }), [[2, 100, 100], [3, 0, 0]]);
    // Picking a product keeps its share of everything
    assert.deepEqual(shown({ productId: '1' }), [[1, 300, 48]]);
    assert.equal(viewProductSales(rows, { productId: '1' }).totals.revenue, 630);
    assert.deepEqual(viewProductSales([]).products, []);
});
