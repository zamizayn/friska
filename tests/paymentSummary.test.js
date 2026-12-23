const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizePayments } = require('../services/paymentSummary');

test('orders are split by payment method, and only paid ones count as received', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'paid', orders: '3', amount: 690 },
        { paymentMethod: 'Cash on Delivery', paymentStatus: 'pending', orders: '2', amount: 400 },
        { paymentMethod: 'Online Payment', paymentStatus: 'paid', orders: '4', amount: 1000.5 },
        { paymentMethod: 'Online Payment', paymentStatus: null, orders: '1', amount: 210 }
    ]), { codOrders: 5, onlinePaymentOrders: 5, codReceived: 690, onlinePaymentReceived: 1000.5 });
});

test('the mobile app\'s Prepaid is online, and an order with no method is cash on delivery', () => {
    assert.deepEqual(summarizePayments([
        { paymentMethod: 'Prepaid', paymentStatus: 'paid', orders: 1, amount: 100 },
        { paymentMethod: null, paymentStatus: 'paid', orders: 1, amount: 50 }
    ]), { codOrders: 1, onlinePaymentOrders: 1, codReceived: 50, onlinePaymentReceived: 100 });
});

test('no orders gives zeros', () => {
    assert.deepEqual(summarizePayments([]), { codOrders: 0, onlinePaymentOrders: 0, codReceived: 0, onlinePaymentReceived: 0 });
});
