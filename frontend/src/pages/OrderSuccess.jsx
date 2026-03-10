import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiOutlineCheckCircle, HiOutlinePrinter, HiOutlineMagnifyingGlass, HiOutlineClipboardDocument } from 'react-icons/hi2';
import toast from 'react-hot-toast';
import { getOrder } from '../services/api';

const OrderSuccess = () => {
    const { orderId } = useParams();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchOrder = async () => {
            try {
                const result = await getOrder(orderId);
                setOrder(result.data);
            } catch (error) {
                console.error('Error fetching order:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchOrder();
    }, [orderId]);

    const copyOrderId = () => {
        navigator.clipboard.writeText(orderId);
        toast.success('Order ID copied!');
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

    if (loading) {
        return (
            <div className="min-h-screen pt-20 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-20 pb-12">
            <div className="fixed inset-0 -z-10">
                <div className="absolute top-40 left-1/3 w-80 h-80 bg-accent-500/15 rounded-full blur-3xl"></div>
                <div className="absolute bottom-20 right-1/3 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl"></div>
            </div>

            <div className="max-w-lg mx-auto px-4 sm:px-6">
                <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5 }}
                    className="text-center"
                >
                    {/* Success Icon */}
                    <div className="w-24 h-24 rounded-full bg-gradient-to-br from-accent-500 to-emerald-600 flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-accent-500/30">
                        <HiOutlineCheckCircle className="w-14 h-14 text-white" />
                    </div>

                    <h1 className="text-3xl font-bold font-display text-white mb-2">
                        Payment Details Submitted!
                    </h1>
                    <p className="text-surface-200/50">Please wait for admin approval. You can track your order status below.</p>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.2 }}
                    className="mt-8 space-y-6"
                >
                    {/* Order ID & Token */}
                    <div className="p-6 rounded-2xl bg-gradient-to-br from-primary-600/10 to-purple-600/10 border border-primary-500/20 text-center">
                        <div className="mb-4">
                            <p className="text-surface-200/40 text-sm mb-1">Order ID</p>
                            <div className="flex items-center justify-center gap-2">
                                <p className="text-xl font-bold text-white font-display">{orderId}</p>
                                <button
                                    onClick={copyOrderId}
                                    className="p-1.5 rounded-lg hover:bg-white/5 text-surface-200/40 hover:text-white transition-all"
                                >
                                    <HiOutlineClipboardDocument className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {order && (
                            <div>
                                <p className="text-surface-200/40 text-sm mb-1">Your Token Number</p>
                                <p className="text-5xl font-black gradient-text">#{order.token_number}</p>
                            </div>
                        )}
                    </div>

                    {/* Order Details */}
                    {order && (
                        <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                            <h3 className="text-base font-semibold text-white mb-4">Order Details</h3>
                            <div className="space-y-3 text-sm">
                                <div className="flex justify-between text-surface-200/60">
                                    <span>File</span>
                                    <span className="text-white truncate max-w-[200px]">{order.original_file_name}</span>
                                </div>
                                <div className="flex justify-between text-surface-200/60">
                                    <span>Pages</span>
                                    <span className="text-white">{order.total_pages}</span>
                                </div>
                                <div className="flex justify-between text-surface-200/60">
                                    <span>Print Type</span>
                                    <span className="text-white">{order.print_type === 'bw' ? 'B&W' : 'Color'}</span>
                                </div>
                                <div className="flex justify-between text-surface-200/60">
                                    <span>Sided</span>
                                    <span className="text-white">{order.sided === 'single' ? 'Single' : 'Double'}</span>
                                </div>
                                <div className="flex justify-between text-surface-200/60">
                                    <span>Copies</span>
                                    <span className="text-white">{order.copies}</span>
                                </div>
                                {order.binding && (
                                    <div className="flex justify-between text-surface-200/60">
                                        <span>Binding</span>
                                        <span className="text-accent-400">Yes</span>
                                    </div>
                                )}
                                {order.urgent && (
                                    <div className="flex justify-between text-warning-400">
                                        <span>⚡ Urgent</span>
                                        <span>Yes</span>
                                    </div>
                                )}
                                <div className="border-t border-white/10 pt-3 flex justify-between">
                                    <span className="text-white font-semibold">Total Amount</span>
                                    <span className="text-xl font-bold gradient-text">₹{order.total_price}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Estimated Time */}
                    {order?.estimated_ready_time && (
                        <div className="p-5 rounded-2xl bg-accent-500/10 border border-accent-500/20 text-center">
                            <p className="text-surface-200/60 text-sm mb-1">Estimated Ready Time</p>
                            <p className="text-lg font-bold text-accent-400">{formatDate(order.estimated_ready_time)}</p>
                        </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-3">
                        <Link
                            to={`/track`}
                            className="flex-1 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-medium hover:bg-white/10 transition-all text-center flex items-center justify-center gap-2"
                        >
                            <HiOutlineMagnifyingGlass className="w-5 h-5" />
                            Track Order
                        </Link>
                        <Link
                            to="/upload"
                            className="flex-1 btn-premium py-3 rounded-xl text-white font-semibold text-center flex items-center justify-center gap-2"
                        >
                            <HiOutlinePrinter className="w-5 h-5" />
                            New Print Order
                        </Link>
                    </div>
                </motion.div>
            </div>
        </div>
    );
};

export default OrderSuccess;
