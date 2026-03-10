import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../config/firebase';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
    HiOutlinePrinter,
    HiOutlineArrowRightOnRectangle,
    HiOutlineClipboardDocumentList,
    HiOutlineChartBar,
    HiOutlineBolt,
    HiOutlineTrash,
    HiOutlineChevronLeft,
    HiOutlineChevronRight,
    HiOutlineDocumentText,
    HiOutlineArrowPath,
    HiOutlineCheck,
    HiOutlineXMark,
    HiOutlineBell,
    HiOutlineBellSlash,
    HiOutlineCurrencyRupee,
} from 'react-icons/hi2';
import {
    getAdminOrders,
    updateOrderStatus,
    printOrder,
    deleteOrder,
    verifyManualPayment,
} from '../services/api';
import supabase from '../config/supabase';

// ─── Status helpers ────────────────────────────────────────────────────────────
const statusColors = {
    pending: 'status-pending',
    payment_submitted: 'bg-blue-500/10 text-blue-400',
    paid: 'status-paid',
    printing: 'status-printing',
    ready: 'status-ready',
    completed: 'status-completed',
    cancelled: 'status-cancelled',
    payment_rejected: 'bg-red-500/10 text-red-400',
};

const statusLabels = {
    pending: 'Pending',
    payment_submitted: 'Verify Payment',
    paid: 'Paid',
    printing: 'Printing',
    ready: 'Ready',
    completed: 'Completed',
    cancelled: 'Cancelled',
    payment_rejected: 'Payment Rejected',
};

// ─── Sound: cheerful two-tone ding via Web Audio API ──────────────────────────
function playNewOrderSound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();

        const playTone = (freq, startAt, duration, vol = 0.35) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, ctx.currentTime + startAt);
            gain.gain.setValueAtTime(vol, ctx.currentTime + startAt);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startAt + duration);
            osc.start(ctx.currentTime + startAt);
            osc.stop(ctx.currentTime + startAt + duration);
        };

        playTone(880, 0, 0.15);   // high ding
        playTone(1100, 0.18, 0.2);  // higher ding
        playTone(660, 0.42, 0.3);   // soft resolution
    } catch (_) {
        // Browser autoplay blocked — no crash
    }
}


const AdminOrders = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
    const [urgentFilter, setUrgentFilter] = useState(searchParams.get('urgent') === 'true');
    const [actionLoading, setActionLoading] = useState('');
    const [user, setUser] = useState(null);

    // Sound & new-order tracking
    const [soundOn, setSoundOn] = useState(true);
    const [newBadge, setNewBadge] = useState(0);
    const knownIds = useRef(new Set());
    const firstLoad = useRef(true);

    useEffect(() => {
        const unsub = onAuthStateChanged(auth, (u) => {
            if (!u) { navigate('/admin/login'); return; }
            setUser(u);
        });
        return unsub;
    }, [navigate]);

    const fetchOrders = useCallback(async ({ silent = false } = {}) => {
        if (!silent) setLoading(true);
        try {
            const params = { page: currentPage, limit: 15, status: statusFilter };
            if (urgentFilter) params.urgent = 'true';
            if (statusFilter === 'all') params.status = 'all';

            const result = await getAdminOrders(params);
            const fetched = result.data || [];

            // ── Detect new orders ─────────────────────────────────────────
            if (!firstLoad.current) {
                const newOnes = fetched.filter((o) => !knownIds.current.has(o.id || o.order_id));
                if (newOnes.length > 0) {
                    newOnes.forEach((o) => knownIds.current.add(o.id || o.order_id));
                    if (soundOn) playNewOrderSound();
                    setNewBadge((n) => n + newOnes.length);
                    toast(
                        `🛎️ ${newOnes.length} new order${newOnes.length > 1 ? 's' : ''} arrived!`,
                        {
                            duration: 5000,
                            style: {
                                background: 'rgba(234,179,8,0.15)',
                                color: '#fde68a',
                                border: '1px solid rgba(234,179,8,0.3)',
                                borderRadius: '12px',
                                fontWeight: 600,
                            },
                        }
                    );
                }
            } else {
                fetched.forEach((o) => knownIds.current.add(o.id || o.order_id));
                firstLoad.current = false;
            }

            setOrders(fetched);
            setTotalPages(result.totalPages || 1);
            setTotalCount(result.total || 0);
        } catch (error) {
            if (error.response?.status === 401 || error.response?.status === 403) {
                navigate('/admin/login');
            } else if (!silent) {
                toast.error('Failed to load orders');
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, [currentPage, statusFilter, urgentFilter, soundOn, navigate]);

    // Initial fetch + Realtime subscription
    useEffect(() => {
        if (!user) return;
        fetchOrders();

        // Subscribe to INSERT + UPDATE on orders table
        const channel = supabase
            .channel('admin-orders-realtime')
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'orders' },
                (payload) => {
                    const newOrder = payload.new;
                    if (!knownIds.current.has(newOrder.id || newOrder.order_id)) {
                        knownIds.current.add(newOrder.id || newOrder.order_id);
                        if (soundOn) playNewOrderSound();
                        setNewBadge(n => n + 1);
                        toast(`🛎️ New order arrived!`, {
                            duration: 5000,
                            style: {
                                background: 'rgba(234,179,8,0.15)',
                                color: '#fde68a',
                                border: '1px solid rgba(234,179,8,0.3)',
                                borderRadius: '12px',
                                fontWeight: 600,
                            },
                        });
                    }
                    // Re-fetch to get properly filtered + paginated data
                    fetchOrders({ silent: true });
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'orders' },
                () => {
                    // Another admin changed a status — re-fetch to keep in sync
                    fetchOrders({ silent: true });
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [user, fetchOrders, soundOn]);

    // ── Handlers ──────────────────────────────────────────────────────────────
    const handleStatusChange = async (orderId, newStatus) => {
        setActionLoading(orderId);
        try {
            await updateOrderStatus(orderId, newStatus);
            toast.success(`Order ${orderId} → ${newStatus}`);
            fetchOrders();
        } catch {
            toast.error('Failed to update status');
        } finally {
            setActionLoading('');
        }
    };

    const handleVerifyPayment = async (orderId, approved) => {
        setActionLoading(orderId);
        try {
            await verifyManualPayment(orderId, approved);
            toast.success(approved ? 'Payment approved!' : 'Payment rejected');
            fetchOrders();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Verification failed');
        } finally {
            setActionLoading('');
        }
    };

    const handlePrint = async (orderId) => {
        setActionLoading(orderId);
        try {
            await printOrder(orderId);
            toast.success(`Order ${orderId} sent to printer!`);
            fetchOrders();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to print');
        } finally {
            setActionLoading('');
        }
    };

    const handleDelete = async (orderId) => {
        if (!confirm(`Delete order ${orderId}?`)) return;
        setActionLoading(orderId);
        try {
            await deleteOrder(orderId);
            toast.success('Order deleted');
            fetchOrders();
        } catch {
            toast.error('Failed to delete order');
        } finally {
            setActionLoading('');
        }
    };

    const handleLogout = async () => {
        try { await signOut(auth); navigate('/admin/login'); }
        catch { toast.error('Failed to log out'); }
    };

    const formatDate = (d) =>
        new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

    const getNextStatus = (cur) => ({ paid: 'printing', printing: 'ready', ready: 'completed' }[cur] || null);

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-surface-900">

            {/* ── Top Bar ── */}
            <div className="glass border-b border-white/5 sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-purple-600 flex items-center justify-center">
                                <HiOutlinePrinter className="w-6 h-6 text-white" />
                            </div>
                            <span className="text-lg font-bold font-display gradient-text">SmartPrint</span>
                        </div>

                        <div className="flex items-center gap-3">
                            <Link
                                to="/admin/dashboard"
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-surface-200/70 hover:text-white hover:bg-white/5 transition-all"
                            >
                                <HiOutlineChartBar className="w-5 h-5" />
                                <span className="hidden sm:inline">Dashboard</span>
                            </Link>

                            <Link
                                to="/admin/pricing"
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-surface-200/70 hover:text-yellow-400 hover:bg-yellow-500/10 transition-all"
                            >
                                <HiOutlineCurrencyRupee className="w-5 h-5" />
                                <span className="hidden sm:inline">Pricing</span>
                            </Link>

                            {/* 🔔 Sound toggle */}
                            <button
                                onClick={() => { setSoundOn((s) => !s); setNewBadge(0); }}
                                title={soundOn ? 'Sound ON – click to mute' : 'Sound OFF – click to enable'}
                                className={`relative p-2 rounded-xl transition-all ${soundOn
                                    ? 'text-yellow-400 bg-yellow-500/10 hover:bg-yellow-500/20'
                                    : 'text-surface-200/30 bg-white/5 hover:bg-white/10'}`}
                            >
                                {soundOn
                                    ? <HiOutlineBell className="w-5 h-5" />
                                    : <HiOutlineBellSlash className="w-5 h-5" />}
                                {newBadge > 0 && (
                                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center animate-bounce">
                                        {newBadge > 9 ? '9+' : newBadge}
                                    </span>
                                )}
                            </button>

                            {user?.photoURL && (
                                <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full border-2 border-primary-500/30" />
                            )}
                            <button
                                onClick={handleLogout}
                                className="p-2 rounded-xl text-surface-200/40 hover:text-danger-400 hover:bg-white/5 transition-all"
                            >
                                <HiOutlineArrowRightOnRectangle className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Body ── */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

                {/* Header & Filters */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                            <HiOutlineClipboardDocumentList className="w-7 h-7 text-primary-400" />
                            Print Orders
                        </h1>
                        <p className="text-surface-200/40 text-sm mt-1">{totalCount} total orders</p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                        <button
                            onClick={() => fetchOrders()}
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-surface-200/60 hover:text-white transition-all"
                            title="Refresh"
                        >
                            <HiOutlineArrowPath className="w-5 h-5" />
                        </button>

                        <button
                            onClick={() => { setUrgentFilter((u) => !u); setCurrentPage(1); }}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${urgentFilter
                                ? 'bg-warning-500/20 text-warning-400 border border-warning-500/30'
                                : 'bg-white/5 text-surface-200/60 hover:text-white border border-white/[0.06]'}`}
                        >
                            <HiOutlineBolt className="w-4 h-4" />
                            Urgent Only
                        </button>

                        <div className="flex items-center gap-1 bg-white/[0.03] rounded-xl border border-white/[0.06] p-1">
                            {['all', 'payment_submitted', 'paid', 'printing', 'ready', 'completed'].map((s) => (
                                <button
                                    key={s}
                                    onClick={() => { setStatusFilter(s); setCurrentPage(1); }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${statusFilter === s
                                        ? 'bg-primary-500/20 text-primary-300'
                                        : 'text-surface-200/40 hover:text-white'}`}
                                >
                                    {s === 'all' ? 'All' : statusLabels[s]}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ── Orders List ── */}
                {loading ? (
                    <div className="space-y-3">
                        {[...Array(5)].map((_, i) => <div key={i} className="skeleton h-20 rounded-xl" />)}
                    </div>
                ) : orders.length === 0 ? (
                    <div className="text-center py-20">
                        <HiOutlineDocumentText className="w-16 h-16 text-surface-200/10 mx-auto mb-4" />
                        <p className="text-surface-200/30 text-lg">No orders found</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <AnimatePresence>
                            {orders.map((order, index) => (
                                <motion.div
                                    key={order.id || order.order_id}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ delay: index * 0.03 }}
                                    className={`p-4 sm:p-5 rounded-2xl bg-white/[0.03] border transition-all hover:bg-white/[0.04] ${order.urgent ? 'border-warning-500/30' : 'border-white/[0.06]'}`}
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">

                                        {/* Order Info */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-3 mb-2">
                                                <span className="text-white font-semibold font-display text-sm">{order.order_id}</span>
                                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusColors[order.status]}`}>
                                                    {statusLabels[order.status]}
                                                </span>
                                                {order.urgent && (
                                                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-500/10 text-warning-400 text-xs font-medium">
                                                        <HiOutlineBolt className="w-3 h-3" />Urgent
                                                    </span>
                                                )}
                                                <span className="text-surface-200/20 text-xs">Token #{order.token_number}</span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-surface-200/40">
                                                <span>{order.student_name}</span>
                                                <span>{order.student_email}</span>
                                                {order.branch && (
                                                    <span className="px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-300">
                                                        {order.branch}{order.semester ? ` • Sem ${order.semester}` : ''}
                                                    </span>
                                                )}
                                                {order.transaction_id && (
                                                    <span className="text-blue-400 font-mono tracking-wider bg-blue-500/10 px-1.5 rounded">
                                                        UTR: {order.transaction_id}
                                                    </span>
                                                )}
                                                {order.payment_screenshot_url && (
                                                    <a
                                                        href={order.payment_screenshot_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300 transition-colors"
                                                    >
                                                        📸 View Screenshot
                                                    </a>
                                                )}
                                                <span>{order.original_file_name}</span>
                                                <span>{order.total_pages} pages</span>
                                                <span>{order.print_type === 'bw' ? 'B&W' : 'Color'} • {order.sided === 'single' ? 'Single' : 'Double'} • ×{order.copies}</span>
                                                {order.binding && <span className="text-primary-400">📎 Binding</span>}
                                                <span>{formatDate(order.created_at)}</span>
                                            </div>
                                        </div>

                                        {/* Price (read-only) */}
                                        <div className="text-right mr-4">
                                            <p className="text-lg font-bold text-white">₹{order.total_price ?? 0}</p>
                                        </div>

                                        {/* ── Actions ── */}
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            {actionLoading === order.order_id ? (
                                                <div className="w-5 h-5 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
                                            ) : (
                                                <>
                                                    {order.status === 'payment_submitted' && (
                                                        <>
                                                            <button
                                                                onClick={() => handleVerifyPayment(order.order_id, true)}
                                                                className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 transition-all border border-emerald-500/20"
                                                                title="Approve Payment"
                                                            >
                                                                <HiOutlineCheck className="w-5 h-5" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleVerifyPayment(order.order_id, false)}
                                                                className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-all border border-red-500/20"
                                                                title="Reject Payment"
                                                            >
                                                                <HiOutlineXMark className="w-5 h-5" />
                                                            </button>
                                                        </>
                                                    )}

                                                    {order.status === 'paid' && (
                                                        <button
                                                            onClick={() => handlePrint(order.order_id)}
                                                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-primary-500 to-purple-600 text-white text-xs font-semibold hover:shadow-lg hover:shadow-primary-500/30 transition-all"
                                                        >
                                                            <HiOutlinePrinter className="w-4 h-4" />
                                                            Print
                                                        </button>
                                                    )}

                                                    {getNextStatus(order.status) && (
                                                        <button
                                                            onClick={() => handleStatusChange(order.order_id, getNextStatus(order.status))}
                                                            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-medium hover:bg-white/10 transition-all"
                                                        >
                                                            → {statusLabels[getNextStatus(order.status)]}
                                                        </button>
                                                    )}

                                                    {(order.status === 'completed' || order.status === 'cancelled' || order.status === 'payment_rejected') && (
                                                        <button
                                                            onClick={() => handleDelete(order.order_id)}
                                                            className="p-2 rounded-xl text-surface-200/30 hover:text-danger-400 hover:bg-danger-400/10 transition-all"
                                                            title="Delete Order"
                                                        >
                                                            <HiOutlineTrash className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-3 mt-8">
                        <button
                            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                            disabled={currentPage === 1}
                            className="p-2 rounded-xl bg-white/5 border border-white/10 text-surface-200/60 hover:text-white disabled:opacity-30 transition-all"
                        >
                            <HiOutlineChevronLeft className="w-5 h-5" />
                        </button>
                        <span className="text-sm text-surface-200/60">
                            Page {currentPage} of {totalPages}
                        </span>
                        <button
                            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                            disabled={currentPage === totalPages}
                            className="p-2 rounded-xl bg-white/5 border border-white/10 text-surface-200/60 hover:text-white disabled:opacity-30 transition-all"
                        >
                            <HiOutlineChevronRight className="w-5 h-5" />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminOrders;
