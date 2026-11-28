const express = require('express');
const router = express.Router();
const catalogController = require('../../controllers/app/catalogController');

router.get('/:username', catalogController.getPublicCatalog);
router.get('/:username/addresses', catalogController.getMyAddresses);
router.post('/:username/link-requests', catalogController.createLinkRequest);
// POST so the private poll token stays out of URLs and access logs
router.post('/:username/link-requests/status', catalogController.checkLinkRequest);

module.exports = router;
