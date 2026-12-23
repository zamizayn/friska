const { Op } = require('sequelize');
const { sequelize } = require('../models');

/**
 * Customers with no branch that belong to this business. People who message on WhatsApp but never choose a
 * branch are saved without one, and so were customers added by a manual order before December 2026. Their
 * record doesn't say which business they came to, so it is worked out from their activity and orders.
 * Someone with neither is included only when no other business has WhatsApp connected, because they could be that business's customer.
 */
const noBranchCustomersOf = (rawTenantId) => {
    const tenantId = Number(rawTenantId);
    if (!Number.isInteger(tenantId)) return sequelize.literal('false');
    return sequelize.literal(`(
        "Customer"."branchId" IS NULL AND (
            "Customer"."phone" IN (
                SELECT "customerPhone" FROM "CustomerLogs" WHERE "tenantId" = ${tenantId} AND "customerPhone" IS NOT NULL
            )
            OR "Customer"."phone" IN (
                SELECT o."customerPhone" FROM "Orders" o JOIN "Branches" b ON b.id = o."branchId"
                WHERE b."tenantId" = ${tenantId} AND o."customerPhone" IS NOT NULL
            )
            OR (
                NOT EXISTS (SELECT 1 FROM "Tenants" WHERE id <> ${tenantId} AND COALESCE("phoneNumberId", '') <> '')
                AND "Customer"."phone" NOT IN (
                    SELECT "customerPhone" FROM "CustomerLogs" WHERE "tenantId" <> ${tenantId} AND "customerPhone" IS NOT NULL
                )
                AND "Customer"."phone" NOT IN (
                    SELECT o."customerPhone" FROM "Orders" o JOIN "Branches" b ON b.id = o."branchId"
                    WHERE b."tenantId" <> ${tenantId} AND o."customerPhone" IS NOT NULL
                )
            )
        )
    )`);
};

/**
 * The customers a login may see. Customers with no branch are for the business's own login only: with
 * `includeNoBranch`, it gets them too unless it is looking at one branch. A branch login gets only its own
 * branch's customers, except with `forOrder`: staff must still be able to find customers with no branch by
 * phone when making a manual order or counter sale.
 */
const customerScope = async (req, { includeNoBranch = false, forOrder = false } = {}) => {
    if (req.user.role === 'branch' && !forOrder) return { branchId: req.user.branchId };
    const scope = await req.getScope();
    if (!includeNoBranch || req.user.role !== 'tenant' || req.query.branchId) return scope;
    return { [Op.or]: [scope, noBranchCustomersOf(req.user.tenantId)] };
};

module.exports = { customerScope };
