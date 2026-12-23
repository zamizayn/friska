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

/**
 * The branch part of a list's filter: the branch the page asks for, within what the login may see.
 * For a tenant login, getScope already narrows to branchId when the branch is theirs.
 */
const branchScope = async (req) => {
    const where = await req.getScope();
    if (req.query.branchId && req.user.role === 'superadmin') where.branchId = req.query.branchId;
    if (req.query.branchId && req.user.role === 'branch') where.branchId = req.user.branchId;
    return where;
};

/** The name of the branch the page is showing, or null for several branches or one of another business. */
const shownBranchName = async (req) => {
    const branchId = req.user.role === 'branch' ? req.user.branchId : req.query.branchId;
    if (!branchId || !await canUseBranch(req.user, branchId)) return null;
    return (await Branch.findByPk(branchId, { attributes: ['name'] }))?.name || null;
};

module.exports = { canUseBranch, branchScope, shownBranchName };
