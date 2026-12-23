const { Branch } = require('../models');

/** Whether an admin login may put things in this branch: its own branch, or one of its business's branches. */
const canUseBranch = async (user, branchId) => {
    if (user.role === 'superadmin') return true;
    const id = Number(branchId);
    if (!Number.isInteger(id)) return false;
    if (user.role === 'branch') return id === Number(user.branchId);
    if (user.role !== 'tenant') return false;
    return !!await Branch.findOne({ where: { id, tenantId: user.tenantId }, attributes: ['id'] });
};

module.exports = { canUseBranch };
