const { Op } = require('sequelize');
const { CustomerNote, Branch } = require('../models');

const MAX_NOTE = 1000;

/**
 * Which business's notes apply: always the login's own business; a superadmin (who has none) sees the
 * notes of the business that owns the branch in question. Unassigned branches share bucket 0.
 */
const noteTenant = (user, branchTenantId) =>
    (user?.role === 'superadmin' ? branchTenantId : user?.tenantId) || 0;

/** Adds `customerNote` to each plain row, looked up by its phone number and business. */
const attachNotes = async (rows, user, { phoneOf, branchIdOf, branchTenantOf }) => {
    if (rows.length === 0) return rows;

    // A superadmin needs each row's business, from its branch
    let tenantByBranch = new Map();
    if (user?.role === 'superadmin' && !branchTenantOf) {
        const ids = [...new Set(rows.map(branchIdOf).filter(Boolean))];
        const branches = ids.length ? await Branch.findAll({ where: { id: { [Op.in]: ids } }, attributes: ['id', 'tenantId'] }) : [];
        tenantByBranch = new Map(branches.map(b => [b.id, b.tenantId]));
    }
    const tenantFor = (row) => noteTenant(user, branchTenantOf ? branchTenantOf(row) : tenantByBranch.get(branchIdOf(row)));

    const notes = await CustomerNote.findAll({
        where: {
            customerPhone: { [Op.in]: [...new Set(rows.map(phoneOf).filter(Boolean))] },
            tenantId: { [Op.in]: [...new Set(rows.map(tenantFor))] }
        }
    });
    const byKey = new Map(notes.map(n => [`${n.tenantId}:${n.customerPhone}`, n.note]));
    return rows.map(row => ({ ...row, customerNote: byKey.get(`${tenantFor(row)}:${phoneOf(row)}`) || null }));
};

/** Creates, replaces or (when blank) removes a note. Returns the saved text or null. */
const saveNote = async ({ phone, tenantId, note, updatedBy }) => {
    const text = String(note ?? '').trim().slice(0, MAX_NOTE);
    const existing = await CustomerNote.findOne({ where: { customerPhone: phone, tenantId } });
    if (!text) {
        if (existing) await existing.destroy();
        return null;
    }
    if (existing) await existing.update({ note: text, updatedBy });
    else await CustomerNote.create({ customerPhone: phone, tenantId, note: text, updatedBy });
    return text;
};

module.exports = { attachNotes, saveNote, noteTenant, MAX_NOTE };
