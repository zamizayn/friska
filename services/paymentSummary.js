const { Op, fn, col } = require('sequelize');

// How a customer chose to pay online: 'Online Payment' in WhatsApp and the web admin, 'Prepaid' in
// the mobile admin app. Everything else ('Cash on Delivery', 'Cash' at the counter, and old orders
// with no method saved) is cash.
const ONLINE_METHODS = ['Online Payment', 'Prepaid'];

/**
 * How an order is paid, as staff see it: 'cash' or 'account'. Staff choose it when marking an order
 * paid, or with the edit button on the Orders page. Until they do, it follows how the customer chose
 * to pay. wstore_admin/src/paymentMode.js keeps a copy of this rule, so change them together.
 */
const paymentMode = ({ collectedVia, paymentMethod }) => {
    if (collectedVia === 'cash' || collectedVia === 'account') return collectedVia;
    return ONLINE_METHODS.includes(paymentMethod) ? 'account' : 'cash';
};

/**
 * Totals by payment mode for `rows`, which are { paymentMethod, paymentStatus, collectedVia, orders,
 * amount } groups. Counts cover every order; received amounts only the paid ones.
 */
const summarizePayments = (rows) => {
    const summary = { cashOrders: 0, accountOrders: 0, cashReceived: 0, accountReceived: 0 };
    for (const row of rows) {
        const mode = paymentMode(row);
        summary[`${mode}Orders`] += Number(row.orders) || 0;
        if (row.paymentStatus === 'paid') summary[`${mode}Received`] += Number(row.amount) || 0;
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

module.exports = { paymentMode, summarizePayments, getPaymentSummary };
