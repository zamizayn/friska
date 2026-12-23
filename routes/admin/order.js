const express = require('express');
const router = express.Router();
const orderController = require('../../controllers/orderController');

router.get('/', orderController.getAllOrders);
router.put('/bulk-status', orderController.bulkUpdateOrderStatus);
router.get('/export/pdf', orderController.exportOrdersPdf);
router.get('/summary', orderController.getOrdersSummary);
router.get('/:id', orderController.getOrderById);
router.post('/delivery-fee-quote', orderController.quoteDeliveryFee);
router.post('/', orderController.createOrder);
router.put('/:id/status', orderController.updateOrderStatus);
router.put('/:id/payment-status', orderController.updatePaymentStatus);
router.put('/:id/customer-note', orderController.updateOrderCustomerNote);

module.exports = router;
