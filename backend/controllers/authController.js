const supabase = require('../config/supabase');

// @desc    Verify admin and return profile
// @route   POST /api/auth/verify
exports.verifyAdmin = async (req, res, next) => {
    try {
        // req.admin is set by the protect middleware
        const admin = req.admin;

        res.json({
            success: true,
            data: {
                admin: {
                    id: admin.id,
                    name: admin.name,
                    email: admin.email,
                    photoUrl: admin.photo_url,
                    role: admin.role,
                }
            }
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get current admin profile
// @route   GET /api/auth/me
exports.getMe = async (req, res) => {
    res.json({
        success: true,
        data: {
            id: req.admin.id,
            name: req.admin.name,
            email: req.admin.email,
            photoUrl: req.admin.photo_url,
            role: req.admin.role,
        }
    });
};
