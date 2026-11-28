const test = require('node:test');
const assert = require('node:assert/strict');
const { pickBranchForLocation, buildBranchRows, parseBranchRef } = require('../utils/branchPicker');

// At latitude 12.9, 0.01 degrees of longitude is about 1.08 km
const b = (id, km, radius, over = {}) => ({ id, name: `Branch ${id}`, latitude: 12.9, longitude: 77.6 + km / 108, deliveryRadius: radius, ...over });
const HERE = [12.9, 77.6];

test('picks the nearest branch that covers the address, not just the nearest', () => {
    const r = pickBranchForLocation([b(1, 2, 1), b(2, 5, 10)], ...HERE);
    assert.equal(r.branch.id, 2);
    assert.equal(r.covered, true);
});

test('among covering branches the nearest wins; no radius means it delivers anywhere', () => {
    assert.equal(pickBranchForLocation([b(1, 6, 10), b(2, 3, 10)], ...HERE).branch.id, 2);
    assert.equal(pickBranchForLocation([b(1, 2, 1), b(2, 40, null)], ...HERE).branch.id, 2);
});

test('when none covers, returns the nearest and says so', () => {
    const r = pickBranchForLocation([b(1, 8, 1), b(2, 4, 1)], ...HERE);
    assert.equal(r.branch.id, 2);
    assert.equal(r.covered, false);
});

test('branches without coordinates are ignored; nothing measurable gives null', () => {
    const noCoords = b(1, 1, 10, { latitude: null });
    assert.equal(pickBranchForLocation([noCoords, b(2, 3, 10)], ...HERE).branch.id, 2);
    assert.equal(pickBranchForLocation([noCoords], ...HERE), null);
    assert.equal(pickBranchForLocation([], ...HERE), null);
    assert.equal(pickBranchForLocation([b(1, 1, 10)], null, null), null);
});

test('string coordinates and radius (database types) work', () => {
    const r = pickBranchForLocation([{ id: 1, latitude: '12.90000000', longitude: '77.60000000', deliveryRadius: '5' }], '12.9', '77.61');
    assert.equal(r.covered, true);
});

const many = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Branch ${i + 1}`, address: 'A' }));

test('up to 10 branches are listed without paging', () => {
    assert.equal(buildBranchRows(many(10)).length, 10);
    assert.ok(buildBranchRows(many(10)).every(r => r.id.startsWith('branch_')));
});

test('more than 10 branches are paged, every branch is reachable and no page exceeds 10 rows', () => {
    const branches = many(23);
    const seen = new Set();
    let page = 1;
    for (let i = 0; i < 3; i++) {
        const rows = buildBranchRows(branches, page);
        assert.ok(rows.length <= 10);
        rows.filter(r => r.id.startsWith('branch_')).forEach(r => seen.add(r.id));
        page = Number(rows[rows.length - 1].id.replace('branches_page_', ''));
    }
    assert.equal(seen.size, 23);
    assert.equal(page, 1);                                       // last page links back to the first
    assert.equal(buildBranchRows(branches, 99)[0].id, 'branch_19');   // out-of-range pages are clamped
});

test('row text fits WhatsApp limits and survives missing fields', () => {
    const [row] = buildBranchRows([{ id: 1, name: 'N'.repeat(40), address: 'A'.repeat(100) }]);
    assert.equal(row.title.length, 24);
    assert.equal(row.description.length, 72);
    const [bare] = buildBranchRows([{ id: 7, name: null, address: null }]);
    assert.deepEqual(bare, { id: 'branch_7', title: 'Branch 7', description: 'Select branch' });
});

test('reads the branch reference from a catalog order, in either case', () => {
    assert.equal(parseBranchRef('total ₹250\n\n🏪 kozhikode [b12]'), 12);
    assert.equal(parseBranchRef('🏪 Main [B3]'), 3);
    assert.equal(parseBranchRef('• curry cut x1 - ₹250'), null);
    assert.equal(parseBranchRef(undefined), null);
});
