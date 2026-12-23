// How an order is paid, as staff see it: 'cash' or 'account'. Same rule as paymentMode in
// services/paymentSummary.js on the server, which counts the summary cards.

const ONLINE_METHODS = ['Online Payment', 'Prepaid'];

export const PAYMENT_MODES = [['cash', 'Cash'], ['account', 'Account']];

/** The mode staff chose for the order, or else the one the customer's payment method means */
export const paymentMode = ({ collectedVia, paymentMethod }) => {
    if (collectedVia === 'cash' || collectedVia === 'account') return collectedVia;
    return ONLINE_METHODS.includes(paymentMethod) ? 'account' : 'cash';
};

export const paymentModeLabel = (order) => paymentMode(order) === 'account' ? 'Account' : 'Cash';
