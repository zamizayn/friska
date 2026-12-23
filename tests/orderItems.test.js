const test = require('node:test');
const assert = require('node:assert/strict');
const { completePieceItems } = require('../utils/orderItems');

const wings = { id: 9, name: 'Wings', category: { name: 'Chicken' } };

test('a line from the mobile admin app gets its product id, name and category', () => {
    assert.deepEqual(completePieceItems([{ productId: 9, quantity: 2, price: 150 }], [wings]),
        [{ id: 9, name: 'Wings', categoryName: 'Chicken', quantity: 2, price: 150 }]);
});

test('lines that are already complete, weighed or for an unknown product stay as sent', () => {
    const lines = [
        { id: 9, name: 'Wings (old name)', categoryName: 'Starters', quantity: 1, price: 150 },
        { id: 9, name: 'Wings', unit: 'kg', quantity: 1.5, price: 200 },
        { productId: 404, quantity: 1, price: 10 }
    ];
    assert.deepEqual(completePieceItems(lines, [wings]), lines);
});
