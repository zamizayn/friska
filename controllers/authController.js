const jwt = require('jsonwebtoken');
const { Admin, Branch, Tenant } = require('../models');
const { JWT_SECRET } = require('../middleware/auth');
const { findByCredentials, verifyPassword } = require('../utils/passwords');

const login = async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !username || typeof password !== 'string' || !password) {
        return res.status(401).json({ error: 'Invalid credentials' });
    }

    try {
        // 1. Check Superadmin
        const admin = await findByCredentials(Admin, { where: { username } }, password);
        if (admin) {
            const token = jwt.sign({ username, role: 'superadmin' }, JWT_SECRET, { expiresIn: '24h' });
            return res.json({ token, role: 'superadmin' });
        }

        // 2. Check Branch Admin
        const branch = await findByCredentials(Branch, {
            where: { username },
            include: [{ model: Tenant }]
        }, password);
        if (branch) {
            const token = jwt.sign({
                username,
                role: 'branch',
                branchId: branch.id,
                tenantId: branch.tenantId,
                branchName: branch.name
            }, JWT_SECRET, { expiresIn: '24h' });
            return res.json({ 
                token, 
                role: 'branch', 
                branchId: branch.id, 
                tenantId: branch.tenantId, 
                tenantName: branch.Tenant?.name || 'Store' 
            });
        }

        // 3. Check Tenant Admin
        const tenant = await findByCredentials(Tenant, { where: { username, isActive: true } }, password);
        if (tenant) {
            const token = jwt.sign({
                username,
                role: 'tenant',
                tenantId: tenant.id,
                tenantName: tenant.name
            }, JWT_SECRET, { expiresIn: '24h' });
            return res.json({ token, role: 'tenant', tenantId: tenant.id, tenantName: tenant.name });
        }
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }

    return res.status(401).json({ error: 'Invalid credentials' });
};

const changePassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const { username, role, tenantId, branchId } = req.user;

    try {
        if (typeof newPassword !== 'string' || !newPassword) {
            return res.status(400).json({ error: 'A new password is required' });
        }

        let user;
        if (role === 'superadmin') {
            user = await Admin.findOne({ where: { username } });
        } else if (role === 'tenant') {
            user = await Tenant.findByPk(tenantId);
        } else if (role === 'branch') {
            user = await Branch.findByPk(branchId);
        }

        if (!user || !await verifyPassword(currentPassword, user.getDataValue('password'))) {
            return res.status(400).json({ error: 'Incorrect current password' });
        }

        user.password = newPassword;
        await user.save();

        return res.json({ message: 'Password updated successfully' });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
};

module.exports = { login, changePassword };
