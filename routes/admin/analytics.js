const express = require('express');
const router = express.Router();
const analyticsController = require('../../controllers/analyticsController');

router.get('/', analyticsController.getDashboardAnalytics);
router.get('/activity', analyticsController.getActivityFeed);

module.exports = router;
