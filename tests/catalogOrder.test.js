const test = require('node:test');
const assert = require('node:assert/strict');
const { parseVisualCatalogItems } = require('../utils/catalogOrder');

const names = (message) => parseVisualCatalogItems(message).map(i => [i.name, i.quantity]);

test('an "x" inside a product name no longer cuts the name short', () => {
    assert.deepEqual(names('• Mix Cut x1 - ₹100'), [['Mix Cut', 1]]);
    assert.deepEqual(names('• Chicken Chilli Special Cut 1 Box (2kg) x2 - ₹910'), [['Chicken Chilli Special Cut 1 Box (2kg)', 2]]);
    assert.deepEqual(names('• Xtra Spicy Wings x3 - ₹300'), [['Xtra Spicy Wings', 3]]);
    assert.deepEqual(names('• Family Box x2 - pack of six x1 - ₹500'), [['Family Box x2 - pack of six', 1]]);
});

test('the lowercased message the bot receives parses the same way', () => {
    assert.deepEqual(names('• mix cut x1 - ₹100\n• curry cut  ( 1 kg ) x12 - ₹3000'), [['mix cut', 1], ['curry cut  ( 1 kg )', 12]]);
});

test('different dashes and spacing are accepted', () => {
    assert.deepEqual(names('• Curry Cut x1– ₹250\n• Liver x2 — ₹140'), [['Curry Cut', 1], ['Liver', 2]]);
});

test('reads a whole catalog order and ignores non-item lines', () => {
    const message = [
        '*New Order from Visual Catalog* 🛍️', '', '📦 *Items:*',
        '• Mix Cut x1 - ₹100', '• Eggs x2 - ₹180', '', '*Total Amount: ₹280*', '',
        '🏪 Box x2 - Branch [B3]', '📍 Deliver to: Flat x4 - Beach Road [A12]'
    ].join('\n');
    assert.deepEqual(names(message), [['Mix Cut', 1], ['Eggs', 2]]);
});

test('lines without a name or a positive quantity are skipped', () => {
    assert.deepEqual(names('• x1 - ₹100\n• Eggs x0 - ₹0\nhello'), []);
    assert.deepEqual(names(''), []);
    assert.deepEqual(names(null), []);
});

test('the estimated delivery line in a catalog order is not read as an item', () => {
    const message = '• Curry Cut x2 - ₹500\n\n*Total Amount: ₹500*\n🚚 Estimated delivery: 2 hours';
    assert.deepEqual(names(message), [['Curry Cut', 2]]);
});
