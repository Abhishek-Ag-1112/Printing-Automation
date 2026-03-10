const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadScreenshot } = require('../middleware/upload');
const {
    submitPayment,
    verifyPayment,
    getUpiInfo
} = require('../controllers/paymentController');

// Get UPI info (public)
router.get('/upi-info', getUpiInfo);

// Student submits payment proof — accepts optional screenshot image
router.post('/submit', uploadScreenshot.single('screenshot'), submitPayment);

// Admin verifies/rejects payment (protected)
router.put('/verify/:orderId', protect, verifyPayment);

module.exports = router;
