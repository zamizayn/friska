const test = require('node:test');
const assert = require('node:assert/strict');
const { parseNewAddress, parseAddressRef } = require('../utils/savedAddress');
const { parseVisualCatalogItems } = require('../utils/catalogOrder');
const { findSameAddress } = require('../utils/addressBook');

const order = (text = 'Rose Villa 12, near Town Hall', point = '9.931200,76.267300') => [
    '*New Order from Visual Catalog* 🛍️', '', '📦 *Items:*', '• Curry Cut x1 - ₹250', '', '*Total Amount: ₹250*',
    '', '🏪 Kochi [B2]', `📍 Deliver to: ${text} [N]`, `🗺️ https://maps.google.com/?q=${point} [N]`
].join('\n');

test('reads a new address, keeping the capitals', () => {
    assert.deepEqual(parseNewAddress(order()), { details: 'Rose Villa 12, near Town Hall', latitude: 9.9312, longitude: 76.2673 });
});

test('negative coordinates and extra spaces are handled', () => {
    assert.deepEqual(parseNewAddress(order('  Flat   4  ', '-33.9,-151.2')), { details: 'Flat 4', latitude: -33.9, longitude: -151.2 });
});

test('incomplete or impossible addresses are ignored', () => {
    assert.equal(parseNewAddress(order('', '9.9,76.2')), null);
    assert.equal(parseNewAddress(order('Flat 4', '123.0,76.2')), null);
    assert.equal(parseNewAddress(order('Flat 4', '9.9,276.2')), null);
    assert.equal(parseNewAddress(order('Flat 4', 'abc,def')), null);
    assert.equal(parseNewAddress('📍 Deliver to: Flat 4 [N]'), null);           // no map line
    assert.equal(parseNewAddress('https://maps.google.com/?q=9.9,76.2'), null);
    assert.equal(parseNewAddress(undefined), null);
});

test('a link inside the typed details cannot replace the real location', () => {
    const r = parseNewAddress(order('see maps.google.com/?q=1.0,1.0', '9.9,76.2'));
    assert.deepEqual([r.latitude, r.longitude], [9.9, 76.2]);
    assert.equal(parseNewAddress('📍 Deliver to: maps.google.com/?q=1.0,1.0 [N]'), null);
});

test('address lines are never read as items, even when they look like one', () => {
    const items = parseVisualCatalogItems(order('Block x2 - 14, Flat x3 - B'));
    assert.deepEqual(items.map(i => i.name), ['Curry Cut']);
});

test('the new-address marker is not mistaken for a saved-address reference', () => {
    assert.equal(parseAddressRef(order()), null);
});

test('typed addresses match only with the same details at the same place', () => {
    const saved = [{ id: 1, formattedAddress: 'Flat 2A', address: 'x', latitude: 9.9312, longitude: 76.2673 }];
    const here = { latitude: 9.93121, longitude: 76.26731, address: 'https://maps.google.com/?q=9.93121,76.26731' };
    assert.equal(findSameAddress(saved, { ...here, details: ' flat 2a ' }).id, 1);
    assert.equal(findSameAddress(saved, { ...here, details: 'Flat 2B' }), null);                    // other flat, same building
    assert.equal(findSameAddress(saved, { ...here, latitude: 9.95, details: 'Flat 2A' }), null);    // same words, elsewhere
    assert.equal(findSameAddress(saved, here).id, 1);                                               // a plain location share still matches
});
