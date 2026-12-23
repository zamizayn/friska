const { Op } = require('sequelize');
const { Customer, CustomerAddress, Order, CustomerLog, Category, Product, Branch, sequelize } = require('../models');
const { getTenantConfig } = require('../utils/tenantHelpers');
const { sendTextMessage } = require('../services/whatsappService');
const { attachNotes, saveNote, noteTenant } = require('../services/customerNotes');
const { customerScope } = require('../services/customerScope');
const { writeCustomersPdf } = require('../services/customerExportService');

// Orders of any status except cancelled, optionally limited to a date range
const nonCancelledOrderCountSubquery = (dateClause = '') => `(
    SELECT COUNT(*) FROM "Orders"
    WHERE "Orders"."customerPhone" = "Customer"."phone"
      AND "Orders".status != 'cancelled'${dateClause}
)`;

const isValidDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);

const buildDateClause = (startDate, endDate) => {
    const clauses = [];
    // The dates picked in the admin are Indian calendar days, not UTC ones
    if (startDate) clauses.push(`"Orders"."createdAt" >= '${startDate}T00:00:00.000+05:30'`);
    if (endDate) clauses.push(`"Orders"."createdAt" <= '${endDate}T23:59:59.999+05:30'`);
    return clauses.length ? ` AND ${clauses.join(' AND ')}` : '';
};

// Whole Indian calendar days since the customer's latest order that wasn't cancelled, across all
// dates (0 = ordered today, 2 = ordered two days ago); NULL when they have never ordered
const daysSinceLastOrderSubquery = `(
    SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date - (MAX("Orders"."createdAt") AT TIME ZONE 'Asia/Kolkata')::date
    FROM "Orders"
    WHERE "Orders"."customerPhone" = "Customer"."phone"
      AND "Orders".status != 'cancelled'
)`;

const totalSpendSubquery = (dateClause = '') => `(
    SELECT COALESCE(SUM("Orders"."total"), 0) FROM "Orders"
    WHERE "Orders"."customerPhone" = "Customer"."phone"
      AND "Orders".status = 'delivered'${dateClause}
)`;

// Most customers one export returns
const EXPORT_MAX_ROWS = 50000;

/** The customers matching the request's branch, search, filter and dates, with their totals and notes. */
const findCustomers = async (req, { limit, offset }) => {
    // Only the Customers page asks for customers with no branch. Others, such as the offer broadcast, must
    // not reach more people because of it
    const conditions = [await customerScope(req, {
        includeNoBranch: req.query.includeNoBranch === 'true',
        forOrder: req.query.forOrder === 'true'
    })];

    if (req.query.phone) {
        conditions.push({ phone: { [Op.iLike]: `%${req.query.phone}%` } });
    } else if (req.query.search) {
        conditions.push({
            [Op.or]: [
                { phone: { [Op.iLike]: `%${req.query.search}%` } },
                { name: { [Op.iLike]: `%${req.query.search}%` } }
            ]
        });
    }

    const orderFilter = req.query.orderFilter || 'all';

    const startDate = isValidDate(req.query.startDate) ? req.query.startDate : null;
    const endDate = isValidDate(req.query.endDate) ? req.query.endDate : null;
    const dateClause = buildDateClause(startDate, endDate);

    // "No Orders" and "Customers with Orders" are opposites: orders that weren't cancelled,
    // within the dates if given
    if (orderFilter === 'none') {
        conditions.push(sequelize.literal(nonCancelledOrderCountSubquery(dateClause) + ' = 0'));
    } else if (orderFilter === 'withOrders' || dateClause) {
        conditions.push(sequelize.literal(nonCancelledOrderCountSubquery(dateClause) + ' > 0'));
    }

    let order;
    if (orderFilter === 'most') {
        order = [[sequelize.literal('"orderCount"'), 'DESC']];
    } else if (orderFilter === 'least') {
        order = [[sequelize.literal('"orderCount"'), 'ASC']];
    } else if (orderFilter === 'spend') {
        order = [[sequelize.literal('"totalSpend"'), 'DESC']];
    } else if (orderFilter === 'spendLeast') {
        order = [[sequelize.literal('"totalSpend"'), 'ASC']];
    } else if (orderFilter === 'serial') {
        order = [['serialNumber', 'ASC NULLS LAST']];
    } else if (orderFilter === 'serialDesc') {
        order = [['serialNumber', 'DESC NULLS LAST']];
    } else {
        order = [['lastInteraction', 'DESC']];
    }

    const { count, rows } = await Customer.findAndCountAll({
        where: { [Op.and]: conditions },
        attributes: {
            include: [
                // Counted the same way "No Orders" and "Customers with Orders" filter, so a customer
                // shown with 0 orders is always one "No Orders" lists, and vice versa
                [sequelize.literal(nonCancelledOrderCountSubquery(dateClause)), 'orderCount'],
                [sequelize.literal(totalSpendSubquery(dateClause)), 'totalSpend'],
                [sequelize.literal(daysSinceLastOrderSubquery), 'daysSinceLastOrder']
            ]
        },
        limit,
        offset,
        order
    });

    const data = await attachNotes(rows.map(r => r.get({ plain: true })), req.user, {
        phoneOf: r => r.phone, branchIdOf: r => r.branchId
    });

    return { data, count };
};

const getAllCustomers = async (req, res) => {
    try {
        // An export takes every customer the filters match, not one page of them
        const isExport = req.query.export === 'true';
        const page = isExport ? 1 : (parseInt(req.query.page) || 1);
        const limit = isExport ? EXPORT_MAX_ROWS : (parseInt(req.query.limit) || 10);

        const { data, count } = await findCustomers(req, { limit, offset: (page - 1) * limit });

        res.json({
            data,
            total: count,
            page,
            totalPages: Math.ceil(count / limit)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

/** The same customers as the CSV export, as a PDF. */
const exportCustomersPdf = async (req, res) => {
    try {
        const { data, count } = await findCustomers(req, { limit: EXPORT_MAX_ROWS, offset: 0 });
        const branchId = req.query.branchId || req.user.branchId;
        const branch = branchId ? await Branch.findByPk(branchId, { attributes: ['name', 'tenantId'] }) : null;
        // Never name a branch of another business
        const canSeeBranch = branch && (req.user.role !== 'tenant' || branch.tenantId === req.user.tenantId);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename=customers.pdf');
        await writeCustomersPdf(res, {
            customers: data,
            total: count,
            filters: { ...req.query, search: req.query.phone || req.query.search },
            branchName: canSeeBranch ? branch.name : null
        });
    } catch (e) {
        console.error('Customer PDF export failed:', e.message);
        // Once pages have been sent the only way to signal failure is to cut the download off
        if (res.headersSent) return res.destroy(e);
        res.removeHeader('Content-Disposition');
        res.status(500).json({ error: e.message });
    }
};

/** Saves (or, if blank, removes) the business's note about a customer the login can see. */
const updateCustomerNote = async (req, res) => {
    try {
        const { note } = req.body || {};
        if (note != null && typeof note !== 'string') return res.status(400).json({ error: 'note must be text' });

        const customer = await Customer.findOne({
            where: { [Op.and]: [{ phone: req.params.phone }, await customerScope(req, { includeNoBranch: true })] }
        });
        if (!customer) return res.status(404).json({ error: 'Customer not found' });

        let branchTenantId = null;
        if (req.user.role === 'superadmin' && customer.branchId) {
            branchTenantId = (await Branch.findByPk(customer.branchId, { attributes: ['tenantId'] }))?.tenantId;
        }
        const saved = await saveNote({
            phone: customer.phone,
            tenantId: noteTenant(req.user, branchTenantId),
            note,
            updatedBy: req.user.username || req.user.role
        });
        res.json({ customerNote: saved });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const getCustomerOrders = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const { count, rows } = await Order.findAndCountAll({
            where: { customerPhone: req.params.phone },
            order: [['createdAt', 'DESC']],
            limit,
            offset
        });
        res.json({
            data: rows,
            total: count,
            page,
            totalPages: Math.ceil(count / limit)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const getCustomerLogs = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        let where = await req.getScope({ customerPhone: req.params.phone });
        // Activity from before the customer chose a branch
        if (req.user.role === 'tenant' && !req.query.branchId) {
            where = { [Op.or]: [where, { customerPhone: req.params.phone, branchId: null, tenantId: req.user.tenantId }] };
        }

        const { count, rows } = await CustomerLog.findAndCountAll({
            where,
            order: [['createdAt', 'DESC']],
            limit,
            offset
        });

        const enrichedLogs = await Promise.all(rows.map(async (log) => {
            const data = log.toJSON();
            const { details, actionType } = data;

            if (actionType === 'CATEGORY_VIEWED' && details.categoryId && !details.categoryName) {
                const cat = await Category.findByPk(details.categoryId);
                if (cat) details.categoryName = cat.name;
            } else if ((actionType === 'PRODUCT_VIEWED' || actionType === 'ADDED_TO_CART') && details.productId && !details.productName) {
                const prod = await Product.findByPk(details.productId);
                if (prod) details.productName = prod.name;
            }
            return data;
        }));

        res.json({
            data: enrichedLogs,
            total: count,
            page,
            totalPages: Math.ceil(count / limit)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const getCustomerAddresses = async (req, res) => {
    try {
        const addresses = await CustomerAddress.findAll({
            where: { customerPhone: req.params.phone },
            order: [['createdAt', 'DESC']]
        });
        res.json(addresses);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const addCustomerAddress = async (req, res) => {
    try {
        const { address, formattedAddress } = req.body;
        if (!address) return res.status(400).json({ error: 'Address is required' });

        const addr = await CustomerAddress.create({
            customerPhone: req.params.phone,
            address,
            formattedAddress: formattedAddress || address
        });
        res.status(201).json(addr);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const broadcastMessage = async (req, res) => {
    const { phones, message } = req.body;
    if (!phones || !message) return res.status(400).json({ error: 'Missing phones or message' });

    let successCount = 0;
    let failCount = 0;

    for (const phone of phones) {
        try {
            const config = await getTenantConfig(req.user.tenantId);
            await sendTextMessage(phone, message, config);
            successCount++;
        } catch (e) {
            console.error(`Broadcast failed for ${phone}:`, e.message);
            failCount++;
        }
    }

    res.json({ successCount, failCount });
};

module.exports = {
    getAllCustomers,
    exportCustomersPdf,
    getCustomerOrders,
    getCustomerLogs,
    getCustomerAddresses,
    addCustomerAddress,
    updateCustomerNote,
    broadcastMessage
};
