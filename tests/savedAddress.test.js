const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAddressRef, addressCoords, toCatalogAddress } = require('../utils/savedAddress');

test('reads the address reference from a catalog order', () => {
    assert.equal(parseAddressRef('📍 deliver to: mg road [a42]'), 42);
    assert.equal(parseAddressRef('📍 Deliver to: MG Road [A7]'), 7);
    assert.equal(parseAddressRef('🏪 kochi [b2]'), null);
    assert.equal(parseAddressRef(null), null);
});

test('coordinates come from the columns, else from a stored map link', () => {
    assert.deepEqual(addressCoords({ latitude: '9.93120000', longitude: '76.26730000' }), { latitude: 9.9312, longitude: 76.2673 });
    assert.deepEqual(addressCoords({ address: 'https://maps.google.com/?q=11.25,75.78' }), { latitude: 11.25, longitude: 75.78 });
    assert.equal(addressCoords({ address: '12 MG Road' }), null);
});

test('catalog entries show readable text, hide raw links, and skip addresses with no location', () => {
    const base = { id: 1, latitude: 9.9, longitude: 76.2 };
    assert.equal(toCatalogAddress({ ...base, formattedAddress: '12 MG Road,\nKochi', address: 'x' }).text, '12 MG Road, Kochi');
    assert.equal(toCatalogAddress({ ...base, address: 'https://maps.google.com/?q=9.9,76.2' }).text, null);
    assert.equal(toCatalogAddress({ ...base, address: 'Flat 4, Beach Road' }).text, 'Flat 4, Beach Road');
    assert.equal(toCatalogAddress({ id: 2, address: 'typed only' }), null);
    assert.ok(!('customerPhone' in toCatalogAddress({ ...base, customerPhone: '91', address: 'a' })));
});
