const firebaseAdmin = require('../config/firebase');
const supabase = require('../config/supabase');

/**
 * Firebase Authentication Middleware
 * Verifies Firebase ID token from Authorization header
 * and checks if the user is a registered admin.
 * 
 * Admin registration flow:
 * 1. First Google sign-in → auto-registered as admin (bootstrap)
 * 2. Existing admin adds new admin by email via dashboard
 * 3. New admin signs in with Google → matched by email, firebase_uid updated
 */
const protect = async (req, res, next) => {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Not authorized. Please sign in with Google.'
        });
    }

    try {
        // Verify Firebase ID token
        const decodedToken = await firebaseAdmin.auth().verifyIdToken(token);
        const { uid, email } = decodedToken;

        // Step 1: Check by firebase_uid (already registered)
        let { data: admin } = await supabase
            .from('admins')
            .select('*')
            .eq('firebase_uid', uid)
            .single();

        if (admin) {
            if (!admin.is_active) {
                return res.status(401).json({ success: false, message: 'Account is deactivated.' });
            }
            req.admin = admin;
            return next();
        }

        // Step 2: Check by email (whitelisted by another admin, but hasn't logged in yet)
        const { data: whitelisted } = await supabase
            .from('admins')
            .select('*')
            .eq('email', email)
            .single();

        if (whitelisted) {
            // Update their record with the real Firebase UID and photo
            const { data: updatedAdmin, error: updateError } = await supabase
                .from('admins')
                .update({
                    firebase_uid: uid,
                    name: decodedToken.name || whitelisted.name,
                    photo_url: decodedToken.picture || whitelisted.photo_url,
                })
                .eq('email', email)
                .select()
                .single();

            if (updateError) {
                console.error('Error updating admin:', updateError);
                return res.status(500).json({ success: false, message: 'Failed to activate admin account.' });
            }

            if (!updatedAdmin.is_active) {
                return res.status(401).json({ success: false, message: 'Account is deactivated.' });
            }

            req.admin = updatedAdmin;
            console.log(`✅ Admin activated via email whitelist: ${email}`);
            return next();
        }

        // Step 3: Auto-register first user as admin (bootstrap - only when NO admins exist)
        const { count } = await supabase
            .from('admins')
            .select('*', { count: 'exact', head: true });

        if (count === 0) {
            const { data: newAdmin, error: insertError } = await supabase
                .from('admins')
                .insert({
                    firebase_uid: uid,
                    name: decodedToken.name || email.split('@')[0],
                    email: email,
                    photo_url: decodedToken.picture || null,
                    role: 'admin',
                    is_active: true,
                })
                .select()
                .single();

            if (insertError) {
                console.error('Error creating admin:', insertError);
                return res.status(401).json({ success: false, message: 'Failed to register admin account.' });
            }

            req.admin = newAdmin;
            console.log(`✅ First admin auto-registered: ${email}`);
            return next();
        }

        // Not authorized
        return res.status(403).json({
            success: false,
            message: 'Access denied. Your Google account is not registered as admin. Ask an existing admin to add you.'
        });

    } catch (error) {
        console.error('Auth error:', error.message);
        return res.status(401).json({
            success: false,
            message: 'Not authorized. Invalid or expired token.'
        });
    }
};

module.exports = { protect };
