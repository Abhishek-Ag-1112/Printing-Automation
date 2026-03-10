const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
    getOrders,
    updateOrderStatus,
    printOrder,
    getDashboardStats,
    getAvailablePrinters,
    deleteOrder,
    addAdmin,
    getAdmins,
    removeAdmin,
    getPricingConfig,
    updatePricingConfig,
} = require('../controllers/adminController');

// All admin routes are protected
router.use(protect);

// Dashboard stats
router.get('/stats', getDashboardStats);

// Available printers
router.get('/printers', getAvailablePrinters);

// Orders CRUD
router.get('/orders', getOrders);
router.put('/orders/:orderId/status', updateOrderStatus);
router.post('/orders/:orderId/print', printOrder);
router.delete('/orders/:orderId', deleteOrder);

// Admin management
router.get('/admins', getAdmins);
router.post('/admins', addAdmin);
router.delete('/admins/:adminId', removeAdmin);

// Pricing config
router.get('/pricing', getPricingConfig);
router.put('/pricing', updatePricingConfig);

module.exports = router;

