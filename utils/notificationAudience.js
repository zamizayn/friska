const { Op } = require('sequelize');

/**
 * Which admin devices (FcmTokens rows) should get a push for a tenant event.
 *
 * - Tenant owners (branchId null) always get it.
 * - Branch admins only get events for their own branch.
 * - Events without a branch go to tenant owners only, never to every branch.
 * - Rider devices (deliveryBoyId set) never get admin pushes.
 */
function adminTokenWhere(tenantId, branchId) {
    const where = { tenantId, deliveryBoyId: null };
    const id = Number(branchId);
    where.branchId = Number.isInteger(id) && id > 0
        ? { [Op.or]: [null, id] }
        : null;
    return where;
}

/**
 * Which stored notifications a logged-in admin may see in the bell list.
 * Superadmin (no tenantId) gets an empty filter and sees everything.
 */
function notificationHistoryWhere(user) {
    if (!user || !user.tenantId) return {};
    const where = { tenantId: user.tenantId };
    if (user.role === 'branch' && user.branchId) where.branchId = user.branchId;
    return where;
}

module.exports = { adminTokenWhere, notificationHistoryWhere };
