const supabase = require('../config/supabase');
const { getFilePageCount, calculatePrice, getFileType, getMimeType } = require('../utils/pdfUtils');
const { uploadToSupabase, deleteFromSupabase } = require('../utils/storageService');
const fs = require('fs');

// @desc    Upload files and create multi-file order
// @route   POST /api/orders
exports.createOrder = async (req, res, next) => {
    const uploadedPaths = []; // Track Supabase paths for rollback on error
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Please upload at least one file'
            });
        }

        const {
            studentName,
            studentEmail,
            studentPhone,
            branch,
            semester,
            binding,
            urgent,
            items: itemsJson // JSON string: [{printType, sided, copies, pageRange, binding}, ...]
        } = req.body;

        if (!studentName || !studentEmail || !studentPhone) {
            req.files.forEach(f => { if (fs.existsSync(f.path)) fs.unlinkSync(f.path); });
            return res.status(400).json({
                success: false,
                message: 'Please provide name, email, and phone number'
            });
        }

        // Parse per-file settings
        let itemSettings = [];
        try {
            itemSettings = JSON.parse(itemsJson || '[]');
        } catch (_) {
            itemSettings = [];
        }

        // Fetch admin-configured pricing
        let pricingConfig = null;
        try {
            const { data: cfg } = await supabase
                .from('pricing_config')
                .select('*')
                .eq('id', 1)
                .single();
            if (cfg) pricingConfig = cfg;
        } catch (_) { /* use defaults */ }

        const isUrgent = urgent === 'true' || urgent === true;
        const globalBinding = binding === 'true' || binding === true;

        // Process each file
        let totalPrice = 0;
        const orderItems = [];

        for (let i = 0; i < req.files.length; i++) {
            const file = req.files[i];
            const settings = itemSettings[i] || {};
            const fileType = getFileType(file.originalname);

            // Get page count
            const totalPages = await getFilePageCount(file.path, file.originalname);

            // Per-file settings (with defaults)
            const printType = settings.printType || 'bw';
            const sided = settings.sided || 'single';
            const copies = parseInt(settings.copies) || 1;
            const pageRange = settings.pageRange || 'all';
            const itemBinding = settings.binding === true || settings.binding === 'true' || globalBinding;

            // Calculate price for this item
            const priceDetails = calculatePrice({
                totalPages,
                pageRange,
                printType,
                sided,
                copies,
                binding: itemBinding,
                urgent: isUrgent
            }, pricingConfig);

            // Upload file to Supabase Storage
            const mimeType = getMimeType(file.originalname);
            const storagePath = await uploadToSupabase(file.path, file.filename, mimeType);
            uploadedPaths.push(storagePath);

            // Clean up temp file
            if (fs.existsSync(file.path)) fs.unlinkSync(file.path);

            totalPrice += priceDetails.totalPrice;

            orderItems.push({
                file,
                fileType,
                totalPages,
                printType,
                sided,
                copies,
                pageRange,
                binding: itemBinding,
                pricePerPage: priceDetails.pricePerPage,
                itemPrice: priceDetails.totalPrice,
                storagePath
            });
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
        const totalPagesAll = orderItems.reduce((sum, it) => sum + it.totalPages, 0);
        const baseMinutes = isUrgent ? 5 : 10;
        const pageMinutes = Math.ceil(totalPagesAll / 10) * 2;
        const estimatedMinutes = baseMinutes + pageMinutes;
        const estimatedReadyTime = new Date(Date.now() + estimatedMinutes * 60 * 1000).toISOString();

        // Insert parent order
        const { data: order, error: orderError } = await supabase
            .from('orders')
            .insert({
                order_id: orderId,
                token_number: tokenNumber,
                student_name: studentName,
                student_email: studentEmail,
                student_phone: studentPhone,
                branch: branch || null,
                semester: semester ? parseInt(semester) : null,
                // Keep legacy columns for backward compat (use first file)
                file_name: orderItems[0].file.filename,
                original_file_name: orderItems[0].file.originalname,
                file_path: orderItems[0].storagePath,
                file_size: orderItems[0].file.size,
                total_pages: totalPagesAll,
                print_type: orderItems[0].printType,
                sided: orderItems[0].sided,
                copies: orderItems[0].copies,
                page_range: orderItems[0].pageRange,
                binding: globalBinding,
                urgent: isUrgent,
                price_per_page: orderItems[0].pricePerPage,
                total_price: totalPrice,
                estimated_ready_time: estimatedReadyTime,
                status: 'pending'
            })
            .select()
            .single();

        if (orderError) {
            // Rollback uploaded files
            for (const sp of uploadedPaths) await deleteFromSupabase(sp);
            throw orderError;
        }

        // Insert order items
        const itemRows = orderItems.map(item => ({
            order_id: orderId,
            file_name: item.file.filename,
            original_file_name: item.file.originalname,
            file_path: item.storagePath,
            file_size: item.file.size,
            file_type: item.fileType,
            total_pages: item.totalPages,
            print_type: item.printType,
            sided: item.sided,
            copies: item.copies,
            page_range: item.pageRange,
            binding: item.binding,
            price_per_page: item.pricePerPage,
            item_price: item.itemPrice
        }));

        const { error: itemsError } = await supabase
            .from('order_items')
            .insert(itemRows);

        if (itemsError) {
            console.error('Failed to insert order items:', itemsError);
            // Order was created, items failed — log but don't fail the request
        }

        res.status(201).json({
            success: true,
            data: {
                order,
                items: itemRows,
                totalPrice
            }
        });
    } catch (error) {
        // Clean up temp files on error
        if (req.files) {
            req.files.forEach(f => {
                if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
            });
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
