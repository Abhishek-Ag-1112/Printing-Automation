const supabase = require('../config/supabase');
const { printPDF, getPrinters } = require('../utils/printerService');
const { downloadFromSupabase, deleteFromSupabase } = require('../utils/storageService');
const fs = require('fs');

// @desc    Get all orders (with filters)
// @route   GET /api/admin/orders
exports.getOrders = async (req, res, next) => {
    try {
        const { status, urgent, page = 1, limit = 20, sort = 'created_at' } = req.query;
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const offset = (pageNum - 1) * limitNum;

        let query = supabase.from('orders').select('order_id, token_number, student_name, student_email, student_phone, branch, semester, original_file_name, total_pages, print_type, sided, copies, binding, urgent, total_price, status, created_at, payment_status, transaction_id, payment_screenshot_url', { count: 'exact' });

        // Filter by status
        if (status && status !== 'all') {
            query = query.eq('status', status);
        } else {
            // By default show paid and beyond
            query = query.in('status', ['paid', 'printing', 'ready', 'completed']);
        }

        // Filter by urgent
        if (urgent === 'true') {
            query = query.eq('urgent', true);
        }

        // Sorting
        if (sort === 'urgent') {
            query = query.order('urgent', { ascending: false }).order('created_at', { ascending: false });
        } else {
            query = query.order('created_at', { ascending: false });
        }

        // Pagination
        query = query.range(offset, offset + limitNum - 1);

        const { data: orders, error, count } = await query;

        if (error) throw error;

        res.json({
            success: true,
            count: orders?.length || 0,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limitNum),
            currentPage: pageNum,
            data: orders || []
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Update order status
// @route   PUT /api/admin/orders/:orderId/status
exports.updateOrderStatus = async (req, res, next) => {
    try {
        const { status } = req.body;
        const validStatuses = ['paid', 'printing', 'ready', 'completed', 'cancelled'];

        if (!validStatuses.includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid status' });
        }

        const updateData = { status };
        if (status === 'completed') {
            updateData.completed_at = new Date().toISOString();
        }

        const { data: order, error } = await supabase
            .from('orders')
            .update(updateData)
            .eq('order_id', req.params.orderId)
            .select()
            .single();

        if (error || !order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        res.json({ success: true, data: order });
    } catch (error) {
        next(error);
    }
};

// @desc    Send order to printer
// @route   POST /api/admin/orders/:orderId/print
exports.printOrder = async (req, res, next) => {
    try {
        const { data: order, error } = await supabase
            .from('orders')
            .select('order_id, file_path, copies, sided, page_range, payment_status')
            .eq('order_id', req.params.orderId)
            .single();

        if (error || !order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (order.payment_status !== 'paid') {
            return res.status(400).json({ success: false, message: 'Order is not paid yet' });
        }

        // Download file from Supabase Storage to temp location
        const tempPath = await downloadFromSupabase(order.file_path);

        try {
            // Send to printer
            const result = await printPDF(tempPath, {
                copies: order.copies,
                sided: order.sided,
                pageRange: order.page_range,
                printer: req.body.printer || null
            });

            // Update status to printing
            await supabase
                .from('orders')
                .update({ status: 'printing' })
                .eq('order_id', req.params.orderId);

            res.json({
                success: true,
                message: 'Document sent to printer',
                data: {
                    orderId: order.order_id,
                    status: 'printing',
                    printResult: result
                }
            });
        } finally {
            // Clean up temp file
            if (fs.existsSync(tempPath)) {
                fs.unlinkSync(tempPath);
            }
        }
    } catch (error) {
        next(error);
    }
};

// @desc    Get dashboard stats
// @route   GET /api/admin/stats
exports.getDashboardStats = async (req, res, next) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayISO = today.toISOString();

        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowISO = tomorrow.toISOString();

        // Today's orders — all non-cancelled orders created today
        const { data: todayOrders } = await supabase
            .from('orders')
            .select('total_price, payment_status, status')
            .gte('created_at', todayISO)
            .lt('created_at', tomorrowISO)
            .not('status', 'in', '("cancelled")');   // exclude only cancelled

        const totalOrdersToday = todayOrders?.length || 0;
        // Count revenue only from verified (paid) orders
        const dailyRevenue = (todayOrders || [])
            .filter(o => o.payment_status === 'paid')
            .reduce((sum, o) => sum + (o.total_price || 0), 0);

        // Status counts
        const { count: pendingCount } = await supabase
            .from('orders').select('*', { count: 'exact', head: true }).eq('status', 'paid');
        const { count: printingCount } = await supabase
            .from('orders').select('*', { count: 'exact', head: true }).eq('status', 'printing');
        const { count: readyCount } = await supabase
            .from('orders').select('*', { count: 'exact', head: true }).eq('status', 'ready');
        const { count: completedToday } = await supabase
            .from('orders').select('*', { count: 'exact', head: true })
            .eq('status', 'completed')
            .gte('completed_at', todayISO)
            .lt('completed_at', tomorrowISO);
        const { count: urgentCount } = await supabase
            .from('orders').select('*', { count: 'exact', head: true })
            .in('status', ['paid', 'printing']).eq('urgent', true);

        // All time stats
        const { count: totalOrders } = await supabase
            .from('orders').select('*', { count: 'exact', head: true }).eq('payment_status', 'paid');

        const { data: allPaid } = await supabase
            .from('orders')
            .select('total_price')
            .eq('payment_status', 'paid');
        const totalRevenue = (allPaid || []).reduce((sum, o) => sum + o.total_price, 0);

        // Last 7 days revenue
        const sevenDaysAgo = new Date(today);
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const { data: weekOrders } = await supabase
            .from('orders')
            .select('total_price, created_at')
            .eq('payment_status', 'paid')
            .gte('created_at', sevenDaysAgo.toISOString());

        // Group by date
        const weeklyMap = {};
        (weekOrders || []).forEach(o => {
            const day = o.created_at.slice(0, 10);
            if (!weeklyMap[day]) weeklyMap[day] = { _id: day, revenue: 0, orders: 0 };
            weeklyMap[day].revenue += o.total_price;
            weeklyMap[day].orders += 1;
        });
        const weeklyRevenue = Object.values(weeklyMap).sort((a, b) => a._id.localeCompare(b._id));

        res.json({
            success: true,
            data: {
                today: {
                    orders: totalOrdersToday,
                    revenue: dailyRevenue,
                    revenueINR: dailyRevenue.toFixed(2),  // already in ₹
                    completed: completedToday || 0
                },
                queue: {
                    pending: pendingCount || 0,
                    printing: printingCount || 0,
                    ready: readyCount || 0,
                    urgent: urgentCount || 0
                },
                allTime: {
                    totalOrders: totalOrders || 0,
                    totalRevenue,
                    totalRevenueINR: totalRevenue.toFixed(2)  // already in ₹
                },
                weeklyRevenue
            }
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get available printers
// @route   GET /api/admin/printers
exports.getAvailablePrinters = async (req, res, next) => {
    try {
        const printers = await getPrinters();
        res.json({ success: true, data: printers });
    } catch (error) {
        next(error);
    }
};

// @desc    Delete an order
// @route   DELETE /api/admin/orders/:orderId
exports.deleteOrder = async (req, res, next) => {
    try {
        const { data: order, error: fetchErr } = await supabase
            .from('orders')
            .select('file_path')
            .eq('order_id', req.params.orderId)
            .single();

        if (fetchErr || !order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        // Delete file from Supabase Storage
        if (order.file_path) {
            await deleteFromSupabase(order.file_path);
        }

        // Delete order row
        const { error: delErr } = await supabase
            .from('orders')
            .delete()
            .eq('order_id', req.params.orderId);

        if (delErr) throw delErr;

        res.json({ success: true, message: 'Order deleted successfully' });
    } catch (error) {
        next(error);
    }
};

// ============================================
// Admin Management
// ============================================

// @desc    Add a new admin by email (whitelist)
// @route   POST /api/admin/admins
exports.addAdmin = async (req, res, next) => {
    try {
        const { email, name, role } = req.body;

        if (!email) {
            return res.status(400).json({ success: false, message: 'Email is required' });
        }

        // Check if already exists
        const { data: existing } = await supabase
            .from('admins')
            .select('email')
            .eq('email', email)
            .single();

        if (existing) {
            return res.status(400).json({ success: false, message: 'This email is already registered as admin' });
        }

        // Insert with placeholder firebase_uid (will be updated on first Google sign-in)
        const { data: newAdmin, error } = await supabase
            .from('admins')
            .insert({
                firebase_uid: `pending_${Date.now()}`,
                name: name || email.split('@')[0],
                email: email.toLowerCase(),
                role: role || 'admin',
                is_active: true,
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: `Admin added! ${email} can now sign in with Google.`,
            data: newAdmin
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get all admins
// @route   GET /api/admin/admins
exports.getAdmins = async (req, res, next) => {
    try {
        const { data: admins, error } = await supabase
            .from('admins')
            .select('id, name, email, photo_url, role, is_active, created_at')
            .order('created_at', { ascending: true });

        if (error) throw error;

        res.json({ success: true, data: admins || [] });
    } catch (error) {
        next(error);
    }
};

// @desc    Remove an admin
// @route   DELETE /api/admin/admins/:adminId
exports.removeAdmin = async (req, res, next) => {
    try {
        // Prevent deleting yourself
        if (req.admin.id === req.params.adminId) {
            return res.status(400).json({ success: false, message: 'You cannot remove yourself' });
        }

        const { error } = await supabase
            .from('admins')
            .delete()
            .eq('id', req.params.adminId);

        if (error) throw error;

        res.json({ success: true, message: 'Admin removed successfully' });
    } catch (error) {
        next(error);
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// Pricing Config
// ─────────────────────────────────────────────────────────────────────────────

const PRICING_DEFAULTS = {
    bw_single: 2,
    bw_double: 3,
    color_single: 5,
    color_double: 8,
    binding_cost: 30,
    urgent_multiplier: 1.5,
};

// @desc    Get current pricing config
// @route   GET /api/admin/pricing
exports.getPricingConfig = async (req, res, next) => {
    try {
        const { data, error } = await supabase
            .from('pricing_config')
            .select('*')
            .eq('id', 1)
            .single();

        // If table/row doesn't exist yet, return defaults
        if (error || !data) {
            return res.json({ success: true, data: PRICING_DEFAULTS });
        }

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

// @desc    Update pricing config
// @route   PUT /api/admin/pricing
exports.updatePricingConfig = async (req, res, next) => {
    try {
        const {
            bw_single,
            bw_double,
            color_single,
            color_double,
            binding_cost,
            urgent_multiplier,
        } = req.body;

        const payload = {
            id: 1,
            bw_single: parseFloat(bw_single) || PRICING_DEFAULTS.bw_single,
            bw_double: parseFloat(bw_double) || PRICING_DEFAULTS.bw_double,
            color_single: parseFloat(color_single) || PRICING_DEFAULTS.color_single,
            color_double: parseFloat(color_double) || PRICING_DEFAULTS.color_double,
            binding_cost: parseFloat(binding_cost) || PRICING_DEFAULTS.binding_cost,
            urgent_multiplier: parseFloat(urgent_multiplier) || PRICING_DEFAULTS.urgent_multiplier,
            updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
            .from('pricing_config')
            .upsert(payload, { onConflict: 'id' })
            .select()
            .single();

        if (error) {
            console.error('Pricing config update error:', error);
            return res.status(500).json({ success: false, message: 'Failed to save pricing: ' + error.message });
        }

        res.json({ success: true, message: 'Pricing updated successfully', data });
    } catch (error) {
        next(error);
    }
};
