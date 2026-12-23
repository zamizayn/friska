const test = require('node:test');
const assert = require('node:assert/strict');
const {
    kgToGrams, formatGrams, weighedAmount, quantityLabel, parsePricePerKg, parseLooseStockKg,
    priceWeighedItems, itemsSubtotal, stockReturns
} = require('../utils/weightSale');

const curry = { id: 19, branchId: 2, name: 'Curry Cut', pricePerKg: 200, looseStockGrams: 10000 };
const biriyani = { id: 18, branchId: 2, name: 'Biriyani Cut', pricePerKg: 210, looseStockGrams: 8000 };
const weigh = (product, quantity, extra) => ({ id: product.id, name: product.name, unit: 'kg', quantity, price: product.pricePerKg, ...extra });

test('scale readings are read to the gram', () => {
    assert.equal(kgToGrams('1.340'), 1340);
    assert.equal(kgToGrams(1.255), 1255);
    assert.equal(kgToGrams('.5'), 500);
    assert.equal(kgToGrams('0'), 0);
    for (const bad of ['', null, undefined, 'abc', '-1', '1.2345', '1,5', '1e3', '99999']) assert.equal(kgToGrams(bad), null, String(bad));
});

test('a weighed line is rounded to the nearest rupee', () => {
    assert.equal(weighedAmount(1255, 210), 264); // 263.55
    assert.equal(weighedAmount(1340, 200), 268);
    assert.equal(weighedAmount(500, 201), 101); // 100.5
    assert.equal(weighedAmount(1000, 199.99), 200);
});

test('quantities read as kg for weighed lines and as a count for pieces', () => {
    assert.equal(quantityLabel({ unit: 'kg', quantity: 1.34 }), '1.340 kg');
    assert.equal(quantityLabel({ quantity: 2 }), '2');
    assert.equal(quantityLabel({}), '1');
    assert.equal(formatGrams(870), '0.870 kg');
});

test('blank product settings mean by the piece only and stock not tracked', () => {
    for (const blank of ['', null, undefined, 'null', ' ']) {
        assert.deepEqual(parsePricePerKg(blank), { value: null });
        assert.deepEqual(parseLooseStockKg(blank), { value: null });
    }
    assert.deepEqual(parsePricePerKg('200.50'), { value: 200.5 });
    assert.deepEqual(parseLooseStockKg('10'), { value: 10000 });
    for (const bad of ['0', '-5', 'abc']) assert.ok(parsePricePerKg(bad).error, bad);
    assert.ok(parseLooseStockKg('-1').error);
});

test('a mixed order is priced by the server and takes loose stock only for weighed lines', () => {
    const packs = { id: 19, name: 'Curry Cut', price: 220, quantity: 2, categoryName: 'Chicken' };
    const { items, looseUsed } = priceWeighedItems(
        [packs, weigh(curry, 1.34, { lineTotal: 1 }), weigh(curry, '0.870'), weigh(biriyani, 1.255)], [curry, biriyani], 2
    );
    assert.equal(items[0], packs);
    assert.deepEqual(items.slice(1).map(i => [i.quantity, i.lineTotal]), [[1.34, 268], [0.87, 174], [1.255, 264]]);
    assert.deepEqual([...looseUsed], [[19, 2210], [18, 1255]]);
    assert.equal(itemsSubtotal(items), 1146);
});

test('several weighings of a product are checked together against its loose stock', () => {
    assert.throws(() => priceWeighedItems([weigh(biriyani, 5), weigh(biriyani, 4)], [biriyani], 2),
        { status: 409, message: 'Only 8.000 kg of offline stock is left for Biriyani Cut' });
    assert.equal(priceWeighedItems([weigh(biriyani, 8)], [biriyani], 2).looseUsed.get(18), 8000);
});

test('untracked loose stock never blocks a sale', () => {
    const { items, looseUsed } = priceWeighedItems([weigh(curry, 500)], [{ ...curry, looseStockGrams: null }], 2);
    assert.equal(looseUsed.size, 0);
    assert.equal(items[0].stockTracked, false);
});

test('weighed lines are refused when they cannot be sold as asked', () => {
    const refuse = (item, product, message) => assert.throws(() => priceWeighedItems([item], product ? [product] : [], 2), { message });
    refuse(weigh(curry, 1), { ...curry, branchId: 4 }, /not available at this branch/);
    refuse(weigh(curry, 1), null, /not available at this branch/);
    refuse(weigh(curry, 1), { ...curry, pricePerKg: null }, /not sold by weight/);
    refuse(weigh(curry, 0), curry, /Enter the weight/);
    refuse(weigh(curry, 1.23456), curry, /Enter the weight/);
    refuse(weigh(curry, 1, { price: 180 }), curry, /now ₹200 per kg/);
});

test('cancelling returns pieces to piece stock and tracked weight to loose stock', () => {
    assert.deepEqual(stockReturns([
        { id: 19, quantity: 2 },
        { id: 19, unit: 'kg', quantity: 1.34, stockTracked: true },
        { id: 18, unit: 'kg', quantity: 1.255, stockTracked: false },
        { name: 'Catalog Order', quantity: 1 }
    ]), [{ id: 19, field: 'stock', by: 2 }, { id: 19, field: 'looseStockGrams', by: 1340 }]);
    assert.deepEqual(stockReturns(null), []);
});
