import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithPopup, onAuthStateChanged } from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { HiOutlinePrinter } from 'react-icons/hi2';
import { verifyAdmin } from '../services/api';

const AdminLogin = () => {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [checking, setChecking] = useState(true);

    useEffect(() => {
        // Check if already signed in
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                try {
                    await verifyAdmin();
                    navigate('/admin/dashboard');
                } catch {
                    // Not an authorized admin
                    setChecking(false);
                }
            } else {
                setChecking(false);
            }
        });

        return () => unsubscribe();
    }, [navigate]);

    const handleGoogleSignIn = async () => {
        setLoading(true);
        try {
            const result = await signInWithPopup(auth, googleProvider);
            const user = result.user;

            // Verify with backend that this user is an admin
            try {
                const adminResult = await verifyAdmin();
                toast.success(`Welcome, ${adminResult.data.admin.name}!`);
                navigate('/admin/dashboard');
            } catch (error) {
                // Not authorized as admin
                await auth.signOut();
                if (error.response?.status === 403) {
                    toast.error('Access denied. Your Google account is not registered as admin.');
                } else {
                    toast.error(error.response?.data?.message || 'Authentication failed');
                }
            }
        } catch (error) {
            if (error.code === 'auth/popup-closed-by-user') {
                toast.error('Sign-in cancelled');
            } else if (error.code === 'auth/popup-blocked') {
                toast.error('Pop-up blocked. Please allow pop-ups for this site.');
            } else {
                toast.error('Google sign-in failed: ' + error.message);
            }
        } finally {
            setLoading(false);
        }
    };

    if (checking) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-surface-900">
                <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center px-4">
            {/* Background */}
            <div className="fixed inset-0 -z-10">
                <div className="absolute inset-0 bg-surface-900"></div>
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary-500/10 rounded-full blur-3xl"></div>
                <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl"></div>
            </div>

            <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="w-full max-w-md"
            >
                {/* Logo */}
                <div className="text-center mb-8">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-purple-600 flex items-center justify-center mx-auto mb-4 shadow-2xl shadow-primary-500/30">
                        <HiOutlinePrinter className="w-9 h-9 text-white" />
                    </div>
                    <h1 className="text-2xl font-bold font-display gradient-text">SmartPrint Admin</h1>
                    <p className="text-surface-200/40 text-sm mt-1">Sign in with Google to manage orders</p>
                </div>

                {/* Login Card */}
                <div className="p-8 rounded-3xl bg-white/[0.03] border border-white/[0.06] backdrop-blur-xl">
                    <div className="text-center space-y-6">
                        {/* Google Icon */}
                        <div className="w-20 h-20 rounded-2xl bg-white/[0.05] flex items-center justify-center mx-auto">
                            <svg className="w-10 h-10" viewBox="0 0 24 24">
                                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                            </svg>
                        </div>

                        <div>
                            <h3 className="text-lg font-semibold text-white mb-2">Admin Access Only</h3>
                            <p className="text-surface-200/40 text-sm leading-relaxed">
                                Sign in with your authorized Google account to access the admin dashboard.
                                The first sign-in will be automatically registered as admin.
                            </p>
                        </div>

                        {/* Google Sign-In Button */}
                        <button
                            onClick={handleGoogleSignIn}
                            disabled={loading}
                            className="w-full py-3.5 rounded-2xl bg-white text-gray-800 font-semibold flex items-center justify-center gap-3 hover:bg-gray-100 transition-all duration-300 shadow-lg hover:shadow-xl disabled:opacity-50"
                        >
                            {loading ? (
                                <div className="w-5 h-5 border-2 border-gray-400 border-t-gray-800 rounded-full animate-spin"></div>
                            ) : (
                                <>
                                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                                    </svg>
                                    Sign in with Google
                                </>
                            )}
                        </button>

                        <div className="pt-4 border-t border-white/[0.06]">
                            <p className="text-surface-200/25 text-xs">
                                🔒 Only authorized Google accounts can access the dashboard.
                                <br />First sign-in is auto-registered as admin.
                            </p>
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

export default AdminLogin;
