const { Op, fn, col } = require('sequelize');

// How a customer chose to pay online: 'Online Payment' in WhatsApp and the web admin, 'Prepaid' in
// the mobile admin app. Everything else is cash on delivery, including old orders with no method
// saved, which the Orders page also shows as COD.
const ONLINE_METHODS = ['Online Payment', 'Prepaid'];

/**
 * Where a paid order's money went: 'cash' or 'account', as chosen when it was marked paid. Orders
 * marked paid without that choice (older ones, and from the mobile app) go by how the customer
 * chose to pay.
 */
const receivedIn = ({ collectedVia, paymentMethod }) => {
    if (collectedVia === 'cash' || collectedVia === 'account') return collectedVia;
    return ONLINE_METHODS.includes(paymentMethod) ? 'account' : 'cash';
};

/**
 * Totals for `rows`, which are { paymentMethod, paymentStatus, collectedVia, orders, amount }
 * groups. Order counts are by payment method and cover every order; received amounts are by where
 * the money went and cover only paid orders.
 */
const summarizePayments = (rows) => {
    const summary = { codOrders: 0, onlinePaymentOrders: 0, cashReceived: 0, accountReceived: 0 };
    for (const row of rows) {
        summary[ONLINE_METHODS.includes(row.paymentMethod) ? 'onlinePaymentOrders' : 'codOrders'] += Number(row.orders) || 0;
        if (row.paymentStatus === 'paid') summary[`${receivedIn(row)}Received`] += Number(row.amount) || 0;
    }
    return summary;
};

/**
 * Payment totals of the orders matching `where`. Cancelled orders only count when `where` filters by
 * status. The Orders page and its PDF both use this, so their figures match for the same filters.
 */
const getPaymentSummary = async (Order, where) => summarizePayments(await Order.findAll({
    where: { ...where, status: where.status || { [Op.ne]: 'cancelled' } },
    attributes: ['paymentMethod', 'paymentStatus', 'collectedVia', [fn('COUNT', col('id')), 'orders'], [fn('SUM', col('total')), 'amount']],
    group: ['paymentMethod', 'paymentStatus', 'collectedVia'],
    raw: true
}));

module.exports = { summarizePayments, getPaymentSummary };
