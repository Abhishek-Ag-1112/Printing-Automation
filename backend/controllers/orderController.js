const supabase = require('../config/supabase');
const { getPageCount, calculatePrice } = require('../utils/pdfUtils');
const { uploadToSupabase, deleteFromSupabase } = require('../utils/storageService');
const fs = require('fs');

// @desc    Upload PDF and create order
// @route   POST /api/orders
exports.createOrder = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please upload a PDF file'
            });
        }

        const {
            studentName,
            studentEmail,
            studentPhone,
            printType,
            sided,
            copies,
            pageRange,
            binding,
            urgent
        } = req.body;

        if (!studentName || !studentEmail || !studentPhone) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({
                success: false,
                message: 'Please provide name, email, and phone number'
            });
        }

        // Get page count from PDF
        const totalPages = await getPageCount(req.file.path);

        // Fetch admin-configured pricing (falls back to defaults if table/row missing)
        let pricingConfig = null;
        try {
            const { data: cfg } = await supabase
                .from('pricing_config')
                .select('*')
                .eq('id', 1)
                .single();
            if (cfg) pricingConfig = cfg;
        } catch (_) { /* use defaults */ }

        // Calculate price using DB config or defaults
        const priceDetails = calculatePrice({
            totalPages,
            pageRange: pageRange || 'all',
            printType: printType || 'bw',
            sided: sided || 'single',
            copies: parseInt(copies) || 1,
            binding: binding === 'true' || binding === true,
            urgent: urgent === 'true' || urgent === true
        }, pricingConfig);

        // Upload file to Supabase Storage
        const storagePath = await uploadToSupabase(req.file.path, req.file.filename);

        // Clean up temp file
        if (fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        // Generate order ID
        const date = new Date();
        const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
        const random = Math.floor(1000 + Math.random() * 9000);
        const orderId = `SP-${dateStr}-${random}`;

        // Get today's token number
        const { data: tokenData } = await supabase.rpc('get_next_token_number');
        const tokenNumber = tokenData || 1;

        // Estimate ready time
        const isUrgent = urgent === 'true' || urgent === true;
        const baseMinutes = isUrgent ? 5 : 10;
        const pageMinutes = Math.ceil(priceDetails.pagesToPrint / 10) * 2;
        const estimatedMinutes = baseMinutes + pageMinutes;
        const estimatedReadyTime = new Date(Date.now() + estimatedMinutes * 60 * 1000).toISOString();

        // Insert order into Supabase
        const { data: order, error } = await supabase
            .from('orders')
            .insert({
                order_id: orderId,
                token_number: tokenNumber,
                student_name: studentName,
                student_email: studentEmail,
                student_phone: studentPhone,
                file_name: req.file.filename,
                original_file_name: req.file.originalname,
                file_path: storagePath,
                file_size: req.file.size,
                total_pages: totalPages,
                print_type: printType || 'bw',
                sided: sided || 'single',
                copies: parseInt(copies) || 1,
                page_range: pageRange || 'all',
                binding: binding === 'true' || binding === true,
                urgent: isUrgent,
                price_per_page: priceDetails.pricePerPage,
                total_price: priceDetails.totalPrice,
                estimated_ready_time: estimatedReadyTime,
                status: 'pending'
            })
            .select()
            .single();

        if (error) {
            await deleteFromSupabase(storagePath);
            throw error;
        }

        res.status(201).json({
            success: true,
            data: {
                order,
                priceDetails
            }
        });
    } catch (error) {
        // Clean up temp file on error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        next(error);
    }
};

// @desc    Calculate price (preview before order)
// @route   POST /api/orders/calculate-price
exports.calculateOrderPrice = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please upload a PDF file'
            });
        }

        const { printType, sided, copies, pageRange, binding, urgent } = req.body;

        const totalPages = await getPageCount(req.file.path);

        const priceDetails = calculatePrice({
            totalPages,
            pageRange: pageRange || 'all',
            printType: printType || 'bw',
            sided: sided || 'single',
            copies: parseInt(copies) || 1,
            binding: binding === 'true' || binding === true,
            urgent: urgent === 'true' || urgent === true
        });

        // Delete the temp file after price calculation
        fs.unlinkSync(req.file.path);

        res.json({
            success: true,
            data: {
                totalPages,
                ...priceDetails
            }
        });
    } catch (error) {
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        next(error);
    }
};

// @desc    Get order by ID
// @route   GET /api/orders/:orderId
exports.getOrder = async (req, res, next) => {
    try {
        const { data: order, error } = await supabase
            .from('orders')
            .select('*')
            .eq('order_id', req.params.orderId)
            .single();

        if (error || !order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        res.json({
            success: true,
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Track order status
// @route   GET /api/orders/track/:orderId
exports.trackOrder = async (req, res, next) => {
    try {
        const { data: order, error } = await supabase
            .from('orders')
            .select('order_id, token_number, status, estimated_ready_time, student_name, print_type, sided, copies, urgent, created_at')
            .eq('order_id', req.params.orderId)
            .single();

        if (error || !order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found. Please check your Order ID.'
            });
        }

        res.json({
            success: true,
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get orders by email
// @route   GET /api/orders/my-orders/:email
exports.getMyOrders = async (req, res, next) => {
    try {
        const { data: orders, error } = await supabase
            .from('orders')
            .select('*, file_path:file_path')
            .eq('student_email', req.params.email)
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Remove file_path from response for security
        const sanitized = (orders || []).map(({ file_path, file_name, ...rest }) => rest);

        res.json({
            success: true,
            count: sanitized.length,
            data: sanitized
        });
    } catch (error) {
        next(error);
    }
};
