const express = require('express');
const router = express.Router();
const { verifyAdmin, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

// All auth routes require Firebase token
router.use(protect);

// Verify Firebase token and return admin profile
router.post('/verify', verifyAdmin);

// Get current admin profile
router.get('/me', getMe);

module.exports = router;
