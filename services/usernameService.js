const { Op } = require('sequelize');
const { Admin, Tenant, Branch } = require('../models');

/**
 * Admin, tenant and branch accounts share one login form, so a username must be unique across
 * all three. `self` ({ model, id }) excludes the record being edited.
 */
const isUsernameTaken = async (username, self = {}) => {
    for (const [name, Model] of [['Admin', Admin], ['Tenant', Tenant], ['Branch', Branch]]) {
        const where = { username };
        if (self.model === name && self.id != null) where.id = { [Op.ne]: self.id };
        if (await Model.findOne({ where, attributes: ['id'] })) return true;
    }
    return false;
};

module.exports = { isUsernameTaken };
