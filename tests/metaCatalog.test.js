const test = require('node:test');
const assert = require('node:assert/strict');
const { isSendable, sendableRetailerIds, pickSendable } = require('../utils/metaCatalog');

test('only approved, published catalog items can be sent', () => {
    assert.ok(isSendable({ retailer_id: 'a', review_status: 'approved', visibility: 'published' }));
    assert.ok(isSendable({ retailer_id: 'a' }), 'catalogs without review leave the fields out');
    for (const review_status of ['pending', 'rejected', 'outdated', '']) {
        assert.equal(isSendable({ retailer_id: 'a', review_status, visibility: 'published' }), false, review_status);
    }
    assert.equal(isSendable({ retailer_id: 'a', review_status: 'approved', visibility: 'staging' }), false);
    assert.equal(isSendable(null), false);
});

test('picks the first approved products in order, up to the limit, skipping duplicates and unknown ids', () => {
    const products = [
        { id: 1, retailerId: 'r1' }, { id: 2, retailerId: 'pending' }, { id: 3, retailerId: null },
        { id: 4, retailerId: 'r1' }, { id: 5, retailerId: 'r2' }, { id: 6, retailerId: 'not_in_meta' },
        { id: 7, retailerId: 'r3' }, { id: 8, retailerId: 'r4' },
    ];
    const ids = sendableRetailerIds([
        { retailer_id: 'r1', review_status: 'approved', visibility: 'published' },
        { retailer_id: 'pending', review_status: 'pending', visibility: 'published' },
        { retailer_id: 'r2', review_status: 'approved', visibility: 'published' },
        { retailer_id: 'r3', review_status: 'approved', visibility: 'published' },
        { retailer_id: 'r4', review_status: 'approved', visibility: 'published' },
    ]);
    assert.deepEqual(pickSendable(products, ids, 3).map(p => p.id), [1, 5, 7]);
    assert.deepEqual(pickSendable(products, new Set(), 5), []);
});
