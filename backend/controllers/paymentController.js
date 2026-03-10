const fs = require('fs');
const path = require('path');
const supabase = require('../config/supabase');
const { uploadFileToSupabase, getSignedUrl } = require('../utils/storageService');

// @desc    Student submits payment proof (transaction ID and/or screenshot)
// @route   POST /api/payment/submit
exports.submitPayment = async (req, res, next) => {
    try {
        const { orderId, transactionId } = req.body;
        const screenshotFile = req.file; // optional - from multer

        // Require at least one of transaction ID or screenshot
        if (!orderId) {
            return res.status(400).json({ success: false, message: 'Order ID is required' });
        }
        if (!transactionId && !screenshotFile) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a Transaction ID or upload a payment screenshot'
            });
        }

        // Check if order exists
        const { data: order, error: fetchErr } = await supabase
            .from('orders')
            .select('*')
            .eq('order_id', orderId)
            .single();

        if (fetchErr || !order) {
            if (screenshotFile && fs.existsSync(screenshotFile.path)) fs.unlinkSync(screenshotFile.path);
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (order.payment_status === 'paid') {
            if (screenshotFile && fs.existsSync(screenshotFile.path)) fs.unlinkSync(screenshotFile.path);
            return res.status(400).json({ success: false, message: 'Order is already paid' });
        }

        // Upload screenshot to Supabase if provided
        let screenshotUrl = null;
        if (screenshotFile) {
            try {
                const date = new Date().toISOString().slice(0, 10);
                const ext = path.extname(screenshotFile.originalname) || '.jpg';
                const storagePath = `screenshots/${date}/${orderId}-${Date.now()}${ext}`;

                await uploadFileToSupabase(screenshotFile.path, storagePath, screenshotFile.mimetype);

                // Get a long-lived signed URL (7 days) so admin can view it
                screenshotUrl = await getSignedUrl(storagePath, 60 * 60 * 24 * 7);
            } catch (uploadError) {
                console.error('Screenshot upload failed:', uploadError.message);
                // Don't block submission if screenshot upload fails
            } finally {
                if (fs.existsSync(screenshotFile.path)) fs.unlinkSync(screenshotFile.path);
            }
        }

        // Update order
        const updatePayload = {
            payment_status: 'submitted',
            status: 'payment_submitted',
        };
        if (transactionId) updatePayload.transaction_id = transactionId.trim();
        if (screenshotUrl) updatePayload.payment_screenshot_url = screenshotUrl;

        const { data: updatedOrder, error: updateErr } = await supabase
            .from('orders')
            .update(updatePayload)
            .eq('order_id', orderId)
            .select()
            .single();

        if (updateErr) throw updateErr;

        res.json({
            success: true,
            message: 'Payment submitted! Admin will verify and process your order.',
            data: {
                orderId: updatedOrder.order_id,
                tokenNumber: updatedOrder.token_number,
                status: updatedOrder.status,
            }
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Admin: Approve or reject a manual payment
// @route   PUT /api/payment/verify/:orderId
exports.verifyPayment = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { approved } = req.body; // true = approve, false = reject

        // First verify the order actually exists
        const { data: existing, error: fetchErr } = await supabase
            .from('orders')
            .select('order_id, status')
            .eq('order_id', orderId)
            .single();

        if (fetchErr || !existing) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        const updateData = approved
            ? { payment_status: 'paid', status: 'paid' }
            : { payment_status: 'failed', status: 'cancelled' };

        const { data: order, error: updateErr } = await supabase
            .from('orders')
            .update(updateData)
            .eq('order_id', orderId)
            .select()
            .single();

        if (updateErr) {
            console.error('Payment verify update error:', updateErr);
            return res.status(500).json({ success: false, message: 'Failed to update order: ' + updateErr.message });
        }

        res.json({
            success: true,
            message: approved ? 'Payment verified & approved' : 'Payment rejected — order cancelled',
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get UPI payment info (for QR display on frontend)
// @route   GET /api/payment/upi-info
exports.getUpiInfo = async (req, res) => {
    res.json({
        success: true,
        data: {
            upiId: process.env.UPI_ID || 'smartprint@upi',
            merchantName: process.env.UPI_MERCHANT_NAME || 'SmartPrint',
        }
    });
};
