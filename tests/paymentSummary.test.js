const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizePayments } = require('../services/paymentSummary');

test('orders are counted by payment method, and only paid ones count as received', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', orders: '3', amount: 690 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'pending', orders: '2', amount: 400 },
        { paymentMethod: 'Online Payment', paymentStatus: 'paid', orders: '4', amount: 1000.5 },
        { paymentMethod: 'Online Payment', paymentStatus: null, orders: '1', amount: 210 }
    ]), { codOrders: 5, onlinePaymentOrders: 5, cashReceived: 690, accountReceived: 1000.5 });
});

test('the mobile app\'s Prepaid is online, and an order with no method is cash on delivery', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Prepaid', paymentStatus: 'paid', orders: 1, amount: 100 },
        { paymentMethod: null, paymentStatus: 'paid', orders: 1, amount: 50 }
    ]), { codOrders: 1, onlinePaymentOrders: 1, cashReceived: 50, accountReceived: 100 });
});

test('no orders gives zeros', () => {
    assert.deepEqual(summarizePayments([]), { codOrders: 0, onlinePaymentOrders: 0, cashReceived: 0, accountReceived: 0 });
});

test('received amounts follow the Cash or Account choice, not the payment method', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', collectedVia: 'account', orders: 1, amount: 230 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', collectedVia: 'cash', orders: 1, amount: 180 },
        { paymentMethod: 'Online Payment', paymentStatus: 'paid', collectedVia: 'cash', orders: 1, amount: 90 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'unpaid', collectedVia: 'account', orders: 1, amount: 500 }
    ]), { codOrders: 3, onlinePaymentOrders: 1, cashReceived: 270, accountReceived: 230 });
});
