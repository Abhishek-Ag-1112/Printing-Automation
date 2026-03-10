import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../config/firebase';
import { motion } from 'framer-motion';
import {
    HiOutlinePrinter,
    HiOutlineBanknotes,
    HiOutlineClipboardDocumentList,
    HiOutlineBolt,
    HiOutlineClock,
    HiOutlineCheckCircle,
    HiOutlineArrowRightOnRectangle,
    HiOutlineCog6Tooth,
    HiOutlineChartBar,
} from 'react-icons/hi2';
import { getDashboardStats } from '../services/api';
import toast from 'react-hot-toast';

const AdminDashboard = () => {
    const navigate = useNavigate();
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [user, setUser] = useState(null);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            if (!firebaseUser) {
                navigate('/admin/login');
                return;
            }
            setUser(firebaseUser);
            fetchStats();
        });

        return () => unsubscribe();
    }, [navigate]);

    const fetchStats = async () => {
        try {
            const result = await getDashboardStats();
            setStats(result.data);
        } catch (error) {
            if (error.response?.status === 401 || error.response?.status === 403) {
                navigate('/admin/login');
            } else {
                toast.error('Failed to load dashboard stats');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        try {
            await signOut(auth);
            navigate('/admin/login');
            toast.success('Logged out successfully');
        } catch (error) {
            toast.error('Failed to log out');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-surface-900">
                <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-surface-900">
            {/* Top Bar */}
            <div className="glass border-b border-white/5 sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-purple-600 flex items-center justify-center shadow-lg shadow-primary-500/25">
                                <HiOutlinePrinter className="w-6 h-6 text-white" />
                            </div>
                            <div>
                                <span className="text-lg font-bold font-display gradient-text">SmartPrint</span>
                                <span className="block text-[10px] text-surface-200/40">Admin Dashboard</span>
                            </div>
                        </div>

                        <div className="flex items-center gap-4">
                            <Link
                                to="/admin/orders"
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-surface-200/70 hover:text-white hover:bg-white/5 transition-all"
                            >
                                <HiOutlineClipboardDocumentList className="w-5 h-5" />
                                <span className="hidden sm:inline">Orders</span>
                            </Link>

                            {/* User info */}
                            <div className="flex items-center gap-3">
                                {user?.photoURL && (
                                    <img
                                        src={user.photoURL}
                                        alt="Admin"
                                        className="w-8 h-8 rounded-full border-2 border-primary-500/30"
                                    />
                                )}
                                <span className="text-surface-200/40 text-sm hidden md:inline">
                                    {user?.displayName || user?.email}
                                </span>
                            </div>

                            <button
                                onClick={handleLogout}
                                className="p-2 rounded-xl text-surface-200/40 hover:text-danger-400 hover:bg-white/5 transition-all"
                                title="Logout"
                            >
                                <HiOutlineArrowRightOnRectangle className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Welcome */}
                <div className="mb-8">
                    <h1 className="text-2xl font-bold text-white">
                        Welcome back, <span className="gradient-text">{user?.displayName || 'Admin'}</span>
                    </h1>
                    <p className="text-surface-200/40 mt-1">Here's what's happening with your print shop today.</p>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    {[
                        {
                            label: "Today's Revenue",
                            value: `₹${stats?.today?.revenueINR || '0.00'}`,
                            icon: <HiOutlineBanknotes className="w-6 h-6" />,
                            color: 'from-green-500 to-emerald-600',
                            bgColor: 'bg-green-500/10',
                        },
                        {
                            label: "Today's Orders",
                            value: stats?.today?.orders || 0,
                            icon: <HiOutlineClipboardDocumentList className="w-6 h-6" />,
                            color: 'from-blue-500 to-cyan-600',
                            bgColor: 'bg-blue-500/10',
                        },
                        {
                            label: 'In Queue',
                            value: (stats?.queue?.pending || 0) + (stats?.queue?.printing || 0),
                            icon: <HiOutlineClock className="w-6 h-6" />,
                            color: 'from-orange-500 to-red-500',
                            bgColor: 'bg-orange-500/10',
                        },
                        {
                            label: 'Urgent Orders',
                            value: stats?.queue?.urgent || 0,
                            icon: <HiOutlineBolt className="w-6 h-6" />,
                            color: 'from-yellow-500 to-amber-600',
                            bgColor: 'bg-yellow-500/10',
                        },
                    ].map((stat, index) => (
                        <motion.div
                            key={index}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06] hover:border-white/[0.1] transition-all"
                        >
                            <div className={`w-12 h-12 rounded-xl ${stat.bgColor} flex items-center justify-center mb-4`}>
                                <div className={`bg-gradient-to-br ${stat.color} bg-clip-text text-transparent`}>
                                    {stat.icon}
                                </div>
                            </div>
                            <p className="text-surface-200/40 text-sm">{stat.label}</p>
                            <p className="text-2xl font-bold text-white mt-1">{stat.value}</p>
                        </motion.div>
                    ))}
                </div>

                {/* Queue Status & Actions */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                    {/* Queue status */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                        className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]"
                    >
                        <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                            <HiOutlineChartBar className="w-5 h-5 text-primary-400" />
                            Queue Status
                        </h3>
                        <div className="space-y-3">
                            {[
                                { label: 'Pending (Paid)', value: stats?.queue?.pending || 0, color: 'bg-blue-500' },
                                { label: 'Printing', value: stats?.queue?.printing || 0, color: 'bg-purple-500' },
                                { label: 'Ready for Collection', value: stats?.queue?.ready || 0, color: 'bg-green-500' },
                                { label: 'Completed Today', value: stats?.today?.completed || 0, color: 'bg-gray-500' },
                            ].map((item, i) => (
                                <div key={i} className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-3 h-3 rounded-full ${item.color}`}></div>
                                        <span className="text-sm text-surface-200/60">{item.label}</span>
                                    </div>
                                    <span className="text-white font-semibold">{item.value}</span>
                                </div>
                            ))}
                        </div>
                    </motion.div>

                    {/* Quick Actions */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.5 }}
                        className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]"
                    >
                        <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                            <HiOutlineCog6Tooth className="w-5 h-5 text-primary-400" />
                            Quick Actions
                        </h3>
                        <div className="space-y-3">
                            <Link
                                to="/admin/orders?status=paid"
                                className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.04] transition-all"
                            >
                                <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                                    <HiOutlinePrinter className="w-5 h-5 text-blue-400" />
                                </div>
                                <div>
                                    <p className="text-white text-sm font-medium">Process Print Queue</p>
                                    <p className="text-surface-200/30 text-xs">{stats?.queue?.pending || 0} orders waiting</p>
                                </div>
                            </Link>
                            <Link
                                to="/admin/orders?status=ready"
                                className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.04] transition-all"
                            >
                                <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                                    <HiOutlineCheckCircle className="w-5 h-5 text-green-400" />
                                </div>
                                <div>
                                    <p className="text-white text-sm font-medium">Ready for Collection</p>
                                    <p className="text-surface-200/30 text-xs">{stats?.queue?.ready || 0} orders ready</p>
                                </div>
                            </Link>
                            <Link
                                to="/admin/orders?urgent=true"
                                className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.04] transition-all"
                            >
                                <div className="w-10 h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center">
                                    <HiOutlineBolt className="w-5 h-5 text-yellow-400" />
                                </div>
                                <div>
                                    <p className="text-white text-sm font-medium">Urgent Orders</p>
                                    <p className="text-surface-200/30 text-xs">{stats?.queue?.urgent || 0} urgent pending</p>
                                </div>
                            </Link>
                        </div>
                    </motion.div>

                    {/* All Time Stats */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.6 }}
                        className="p-6 rounded-2xl bg-gradient-to-br from-primary-600/10 to-purple-600/10 border border-primary-500/20"
                    >
                        <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                            <HiOutlineBanknotes className="w-5 h-5 text-primary-400" />
                            All Time
                        </h3>
                        <div className="space-y-4">
                            <div>
                                <p className="text-surface-200/40 text-sm">Total Revenue</p>
                                <p className="text-3xl font-black gradient-text mt-1">₹{stats?.allTime?.totalRevenueINR || '0.00'}</p>
                            </div>
                            <div>
                                <p className="text-surface-200/40 text-sm">Total Orders</p>
                                <p className="text-2xl font-bold text-white mt-1">{stats?.allTime?.totalOrders || 0}</p>
                            </div>
                        </div>

                        {/* Weekly Revenue Chart */}
                        {stats?.weeklyRevenue && stats.weeklyRevenue.length > 0 && (
                            <div className="mt-6">
                                <p className="text-surface-200/40 text-xs mb-3">Last 7 Days</p>
                                <div className="flex items-end gap-1 h-16">
                                    {stats.weeklyRevenue.map((day, i) => {
                                        const maxRevenue = Math.max(...stats.weeklyRevenue.map(d => d.revenue));
                                        const height = maxRevenue > 0 ? (day.revenue / maxRevenue) * 100 : 10;
                                        return (
                                            <div key={i} className="flex-1 flex flex-col items-center gap-1">
                                                <div
                                                    className="w-full bg-gradient-to-t from-primary-500 to-purple-500 rounded-t-sm opacity-80 hover:opacity-100 transition-all cursor-pointer"
                                                    style={{ height: `${Math.max(height, 5)}%` }}
                                                    title={`${day._id}: ₹${day.revenue} (${day.orders} orders)`}
                                                ></div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </motion.div>
                </div>

                {/* Quick link to all orders */}
                <div className="text-center">
                    <Link
                        to="/admin/orders"
                        className="btn-premium inline-flex items-center gap-2 px-8 py-3 rounded-xl text-white font-semibold"
                    >
                        <HiOutlineClipboardDocumentList className="w-5 h-5" />
                        View All Orders
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default AdminDashboard;
