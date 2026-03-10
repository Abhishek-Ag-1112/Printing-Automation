const express = require('express');
const router = express.Router();
const { upload } = require('../middleware/upload');
const {
    createOrder,
    calculateOrderPrice,
    getOrder,
    trackOrder,
    getMyOrders
} = require('../controllers/orderController');
const { getPricingConfig } = require('../controllers/adminController');

// ── Public: get current pricing (used by Upload page price preview) ──────────
router.get('/pricing', getPricingConfig);

// Create new order (with multi-file upload)
router.post('/', upload.array('files', 10), createOrder);

// Calculate price preview
router.post('/calculate-price', upload.single('pdf'), calculateOrderPrice);

// Track order by Order ID
router.get('/track/:orderId', trackOrder);

// Get order details
router.get('/:orderId', getOrder);

// Get orders by student email
router.get('/my-orders/:email', getMyOrders);

module.exports = router;
