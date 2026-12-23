const { Op } = require('sequelize');
const { getPaymentSummary } = require('./paymentSummary');

/**
 * The figures on the summary cards of the Orders and Product Sales pages, for the orders matching
 * `where`. As in the PDF export, cancelled orders only count in the amounts when `where` filters by
 * status.
 */
const getOrderSummary = async (Order, where) => {
    const amountWhere = { ...where, status: where.status || { [Op.ne]: 'cancelled' } };
    const sum = async (column, extra = {}) => await Order.sum(column, { where: { ...amountWhere, ...extra } }) || 0;

    const [completed, pending, collected, collectedOnline, collectedManual, collectedCounter,
        pendingCollection, offerApplied, deliveryCharges, payments] = await Promise.all([
        Order.count({ where: { ...where, status: 'delivered' } }),
        Order.count({ where: { ...where, status: { [Op.in]: ['pending', 'shipped'] } } }),
        sum('total', { paymentStatus: 'paid' }),
        // The same amount received, split by where the order came from
        sum('total', { paymentStatus: 'paid', source: 'online' }),
        sum('total', { paymentStatus: 'paid', source: 'manual' }),
        sum('total', { paymentStatus: 'paid', source: 'counter' }),
        sum('total', { paymentStatus: { [Op.or]: [null, { [Op.ne]: 'paid' }] } }),
        sum('discountAmount'),
        sum('deliveryFee'),
        getPaymentSummary(Order, where)
    ]);

    return {
        completed, pending, collected, collectedOnline, collectedManual, collectedCounter,
        pendingCollection, offerApplied, deliveryCharges, ...payments
    };
};

module.exports = { getOrderSummary };
