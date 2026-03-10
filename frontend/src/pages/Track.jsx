import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { HiOutlineMagnifyingGlass, HiOutlineClock, HiOutlinePrinter, HiOutlineCheckCircle, HiOutlineBolt, HiOutlineXCircle } from 'react-icons/hi2';
import { trackOrder } from '../services/api';
import supabase from '../config/supabase';

const statusSteps = [
    { key: 'pending', label: 'Pending', icon: <HiOutlineClock className="w-5 h-5" /> },
    { key: 'paid', label: 'Paid', icon: <HiOutlineCheckCircle className="w-5 h-5" /> },
    { key: 'printing', label: 'Printing', icon: <HiOutlinePrinter className="w-5 h-5" /> },
    { key: 'ready', label: 'Ready', icon: <HiOutlineBolt className="w-5 h-5" /> },
    { key: 'completed', label: 'Completed', icon: <HiOutlineCheckCircle className="w-5 h-5" /> },
];

const Track = () => {
    const [orderId, setOrderId] = useState('');
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(false);
    const [notFound, setNotFound] = useState(false);
    const [isLive, setIsLive] = useState(false);
    const channelRef = useRef(null);

    // ── Realtime subscription ────────────────────────────────────────────────
    useEffect(() => {
        if (!order?.order_id) {
            // No order loaded → clean up any existing subscription
            if (channelRef.current) {
                supabase.removeChannel(channelRef.current);
                channelRef.current = null;
                setIsLive(false);
            }
            return;
        }

        // Subscribe to UPDATE events on this specific order
        const channel = supabase
            .channel(`track-${order.order_id}`)
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'orders',
                    filter: `order_id=eq.${order.order_id}`,
                },
                (payload) => {
                    const updated = payload.new;
                    setOrder((prev) => ({ ...prev, ...updated }));

                    // Toast for key status changes
                    const label = statusSteps.find(s => s.key === updated.status)?.label;
                    if (label) {
                        toast.success(`Status updated → ${label}`, { icon: '🔔' });
                    }
                }
            )
            .subscribe((status) => {
                setIsLive(status === 'SUBSCRIBED');
            });

        channelRef.current = channel;

        return () => {
            supabase.removeChannel(channel);
            channelRef.current = null;
            setIsLive(false);
        };
    }, [order?.order_id]);

    // ── Handlers ─────────────────────────────────────────────────────────────

    const handleTrack = async (e) => {
        e.preventDefault();
        if (!orderId.trim()) {
            toast.error('Please enter your Order ID');
            return;
        }

        setLoading(true);
        setNotFound(false);
        try {
            const result = await trackOrder(orderId.trim());
            setOrder(result.data);
        } catch (error) {
            setOrder(null);
            setNotFound(true);
            toast.error('Order not found. Please check your Order ID.');
        } finally {
            setLoading(false);
        }
    };

    const isOrderCancelled = (status) =>
        status === 'cancelled' || status === 'payment_rejected';

    const getStatusIndex = (status) => {
        if (isOrderCancelled(status)) return -1;
        return statusSteps.findIndex((s) => s.key === status);
    };

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="min-h-screen pt-20 pb-12">
            <div className="fixed inset-0 -z-10">
                <div className="absolute top-40 left-1/3 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl"></div>
                <div className="absolute bottom-20 right-1/3 w-80 h-80 bg-accent-500/10 rounded-full blur-3xl"></div>
            </div>

            <div className="max-w-2xl mx-auto px-4 sm:px-6">
                <div className="text-center mb-10">
                    <h1 className="text-3xl sm:text-4xl font-bold font-display text-white">
                        <span className="gradient-text">Track Your Order</span>
                    </h1>
                    <p className="mt-3 text-surface-200/50">Enter your Order ID to check the status</p>
                </div>

                {/* Search Box */}
                <form onSubmit={handleTrack} className="mb-8">
                    <div className="flex gap-3">
                        <div className="flex-1 relative">
                            <HiOutlineMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-200/30" />
                            <input
                                type="text"
                                value={orderId}
                                onChange={(e) => setOrderId(e.target.value)}
                                placeholder="Enter Order ID (e.g., SP-20240215-1234)"
                                className="w-full py-3.5 pl-12 pr-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none text-sm"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="btn-premium px-6 py-3.5 rounded-xl text-white font-semibold flex items-center gap-2"
                        >
                            {loading ? (
                                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                            ) : (
                                'Track'
                            )}
                        </button>
                    </div>
                </form>

                {/* Not Found */}
                {notFound && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-8 rounded-2xl bg-danger-500/10 border border-danger-500/20 text-center"
                    >
                        <p className="text-danger-400 font-medium">Order not found</p>
                        <p className="text-surface-200/40 text-sm mt-2">Please double-check your Order ID and try again.</p>
                    </motion.div>
                )}

                {/* Order Status */}
                {order && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="space-y-6"
                    >
                        {/* Order Info Card */}
                        <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <p className="text-surface-200/40 text-sm">Order ID</p>
                                        {/* Live badge */}
                                        <AnimatePresence>
                                            {isLive && (
                                                <motion.span
                                                    initial={{ opacity: 0, scale: 0.8 }}
                                                    animate={{ opacity: 1, scale: 1 }}
                                                    exit={{ opacity: 0, scale: 0.8 }}
                                                    className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-500/15 border border-accent-500/30"
                                                >
                                                    <span className="w-1.5 h-1.5 rounded-full bg-accent-400 animate-pulse"></span>
                                                    <span className="text-accent-400 text-[10px] font-bold tracking-wide uppercase">Live</span>
                                                </motion.span>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                    <p className="text-white font-bold text-lg font-display">{order.order_id}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-surface-200/40 text-sm">Token Number</p>
                                    <p className="text-3xl font-black gradient-text">#{order.token_number}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                    <p className="text-surface-200/40">Student</p>
                                    <p className="text-white font-medium">{order.student_name}</p>
                                </div>
                                <div>
                                    <p className="text-surface-200/40">Ordered</p>
                                    <p className="text-white font-medium">{formatDate(order.created_at)}</p>
                                </div>
                                <div>
                                    <p className="text-surface-200/40">Print Type</p>
                                    <p className="text-white font-medium">
                                        {order.print_type === 'bw' ? 'B&W' : 'Color'}, {order.sided === 'single' ? 'Single' : 'Double'} sided
                                    </p>
                                </div>
                                <div>
                                    <p className="text-surface-200/40">Copies</p>
                                    <p className="text-white font-medium">{order.copies}</p>
                                </div>
                            </div>

                            {order.urgent && (
                                <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-warning-500/10 border border-warning-500/20 text-warning-400 text-sm">
                                    <HiOutlineBolt className="w-4 h-4" />
                                    Urgent Print - Priority Processing
                                </div>
                            )}
                        </div>

                        {/* ── Cancelled Banner ── */}
                        {(order.status === 'cancelled' || order.status === 'payment_rejected') && (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-center"
                            >
                                <HiOutlineXCircle className="w-14 h-14 text-red-400 mx-auto mb-3" />
                                <p className="text-xl font-bold text-red-400 mb-1">Order Cancelled</p>
                                <p className="text-surface-200/50 text-sm">
                                    Your payment could not be verified. This order has been cancelled. Please contact the shop for assistance.
                                </p>
                                <p className="text-surface-200/30 text-xs mt-3">
                                    Order ID: {order.order_id} &nbsp;•&nbsp; Please contact the shop for help.
                                </p>
                            </motion.div>
                        )}

                        {/* ── Status Timeline (only when not cancelled) ── */}
                        {!isOrderCancelled(order.status) && (
                            <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                <h3 className="text-base font-semibold text-white mb-6">Order Status</h3>

                                <div className="relative">
                                    {statusSteps.map((s, index) => {
                                        const currentIndex = getStatusIndex(order.status);
                                        const isActive = index <= currentIndex;
                                        const isCurrent = index === currentIndex;

                                        return (
                                            <div key={s.key} className="flex items-start gap-4 mb-6 last:mb-0">
                                                {/* Icon */}
                                                <div className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${isCurrent
                                                    ? 'bg-gradient-to-br from-primary-500 to-purple-600 text-white shadow-lg shadow-primary-500/30 animate-pulse-glow'
                                                    : isActive
                                                        ? 'bg-accent-500 text-white'
                                                        : 'bg-white/5 text-surface-200/30'
                                                    }`}>
                                                    {s.icon}
                                                </div>

                                                {/* Content */}
                                                <div className="flex-1 pt-1.5">
                                                    <p className={`font-medium ${isActive ? 'text-white' : 'text-surface-200/30'}`}>
                                                        {s.label}
                                                    </p>
                                                    {isCurrent && (
                                                        <p className="text-primary-300 text-sm mt-1">Current status</p>
                                                    )}
                                                </div>

                                                {/* Connector line */}
                                                {index < statusSteps.length - 1 && (
                                                    <div className={`absolute left-[19px] mt-10 w-0.5 h-6 ${index < currentIndex ? 'bg-accent-500' : 'bg-white/5'
                                                        }`} style={{ top: `${index * 64 + 8}px` }}></div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )} {/* end !isOrderCancelled */}

                        {/* Estimated Ready Time */}
                        {order.estimated_ready_time && order.status !== 'completed' && order.status !== 'cancelled' && (
                            <div className="p-6 rounded-2xl bg-gradient-to-br from-accent-500/10 to-emerald-500/10 border border-accent-500/20 text-center">
                                <p className="text-surface-200/60 text-sm mb-2">Estimated Ready Time</p>
                                <p className="text-2xl font-bold text-accent-400">{formatDate(order.estimated_ready_time)}</p>
                            </div>
                        )}

                        {order.status === 'ready' && (
                            <div className="p-6 rounded-2xl bg-gradient-to-br from-accent-500/20 to-emerald-500/20 border border-accent-500/30 text-center animate-pulse-glow">
                                <p className="text-2xl font-bold text-accent-400 flex items-center justify-center gap-3">
                                    <HiOutlineCheckCircle className="w-8 h-8" />
                                    Your print is ready!
                                </p>
                                <p className="text-surface-200/60 mt-2">
                                    Please collect your print from the counter. Show Token #{order.token_number}
                                </p>
                            </div>
                        )}
                    </motion.div>
                )}
            </div>
        </div>
    );
};

export default Track;
