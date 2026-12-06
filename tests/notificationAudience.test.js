const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const { adminTokenWhere, notificationHistoryWhere } = require('../utils/notificationAudience');

test('branch event goes to tenant owners and that branch only', () => {
    const where = adminTokenWhere(7, 3);
    assert.equal(where.tenantId, 7);
    assert.equal(where.deliveryBoyId, null);
    assert.deepEqual(where.branchId[Op.or], [null, 3]);
});

test('branch id from a session string is accepted', () => {
    assert.deepEqual(adminTokenWhere(7, '3').branchId[Op.or], [null, 3]);
});

test('event without a branch never fans out to branch devices', () => {
    for (const b of [undefined, null, '', 0, 'abc']) {
        assert.equal(adminTokenWhere(7, b).branchId, null, String(b));
    }
});

test('branch admin history is limited to their branch', () => {
    assert.deepEqual(notificationHistoryWhere({ role: 'branch', tenantId: 7, branchId: 3 }), { tenantId: 7, branchId: 3 });
});

test('tenant owner sees every branch, superadmin sees all', () => {
    assert.deepEqual(notificationHistoryWhere({ role: 'tenant', tenantId: 7 }), { tenantId: 7 });
    assert.deepEqual(notificationHistoryWhere({ role: 'superadmin' }), {});
});
