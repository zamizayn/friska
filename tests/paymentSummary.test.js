const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizePayments } = require('../services/paymentSummary');

test('orders are counted by payment mode, and only paid ones count as received', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', orders: '3', amount: 690 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'pending', orders: '2', amount: 400 },
        { paymentMethod: 'Online Payment', paymentStatus: 'paid', orders: '4', amount: 1000.5 },
        { paymentMethod: 'Online Payment', paymentStatus: null, orders: '1', amount: 210 }
    ]), { cashOrders: 5, accountOrders: 5, cashReceived: 690, accountReceived: 1000.5 });
});

test('the mobile app\'s Prepaid is account, and cash at the counter or no method is cash', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Prepaid', paymentStatus: 'paid', orders: 1, amount: 100 },
        { paymentMethod: 'Cash', paymentStatus: 'paid', orders: 1, amount: 30 },
        { paymentMethod: null, paymentStatus: 'paid', orders: 1, amount: 50 }
    ]), { cashOrders: 2, accountOrders: 1, cashReceived: 80, accountReceived: 100 });
});

test('no orders gives zeros', () => {
    assert.deepEqual(summarizePayments([]), { cashOrders: 0, accountOrders: 0, cashReceived: 0, accountReceived: 0 });
});

test('the mode staff chose wins over the payment method, paid or not', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', collectedVia: 'account', orders: 1, amount: 230 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', collectedVia: 'cash', orders: 1, amount: 180 },
        { paymentMethod: 'Online Payment', paymentStatus: 'paid', collectedVia: 'cash', orders: 1, amount: 90 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'unpaid', collectedVia: 'account', orders: 1, amount: 500 }
    ]), { cashOrders: 2, accountOrders: 2, cashReceived: 270, accountReceived: 230 });
});
