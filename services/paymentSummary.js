const { Op, fn, col } = require('sequelize');

// How a customer chose to pay online: 'Online Payment' in WhatsApp and the web admin, 'Prepaid' in
// the mobile admin app. Everything else is cash on delivery, including old orders with no method
// saved, which the Orders page also shows as COD.
const ONLINE_METHODS = ['Online Payment', 'Prepaid'];

/**
 * Splits orders by payment method. `rows` are { paymentMethod, paymentStatus, orders, amount }
 * groups. Counts cover every order in the rows; received amounts only the paid ones.
 */
const summarizePayments = (rows) => {
    const summary = { codOrders: 0, onlinePaymentOrders: 0, codReceived: 0, onlinePaymentReceived: 0 };
    for (const row of rows) {
        const method = ONLINE_METHODS.includes(row.paymentMethod) ? 'onlinePayment' : 'cod';
        summary[`${method}Orders`] += Number(row.orders) || 0;
        if (row.paymentStatus === 'paid') summary[`${method}Received`] += Number(row.amount) || 0;
    }
    return summary;
};

/**
 * Payment split of the orders matching `where`. Cancelled orders only count when `where` filters by
 * status. The Orders page and its PDF both use this, so their figures match for the same filters.
 */
const getPaymentSummary = async (Order, where) => summarizePayments(await Order.findAll({
    where: { ...where, status: where.status || { [Op.ne]: 'cancelled' } },
    attributes: ['paymentMethod', 'paymentStatus', [fn('COUNT', col('id')), 'orders'], [fn('SUM', col('total')), 'amount']],
    group: ['paymentMethod', 'paymentStatus'],
    raw: true
}));

module.exports = { summarizePayments, getPaymentSummary };
