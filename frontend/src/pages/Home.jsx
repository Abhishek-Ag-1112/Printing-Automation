import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiOutlineCloudArrowUp, HiOutlineCog6Tooth, HiOutlineCreditCard, HiOutlineCheckCircle, HiOutlineBolt, HiOutlineShieldCheck, HiOutlineClock, HiOutlineDocumentText, HiOutlinePrinter } from 'react-icons/hi2';
import { getPublicPricing } from '../services/api';

const Home = () => {
    const DEFAULT_PRICING = { bw_single: 2, bw_double: 3, color_single: 5, color_double: 8, binding_cost: 30, urgent_multiplier: 1.5 };
    const [pricing, setPricing] = useState(DEFAULT_PRICING);

    useEffect(() => {
        getPublicPricing()
            .then(res => { if (res.data) setPricing({ ...DEFAULT_PRICING, ...res.data }); })
            .catch(() => { }); // silently fall back to defaults
    }, []);
    const steps = [
        {
            icon: <HiOutlineCloudArrowUp className="w-8 h-8" />,
            title: 'Upload PDF',
            description: 'Upload your document from anywhere — classroom, hostel, or home.',
            color: 'from-blue-500 to-cyan-500',
        },
        {
            icon: <HiOutlineCog6Tooth className="w-8 h-8" />,
            title: 'Choose Options',
            description: 'Select B&W or Color, single/double sided, copies, binding & more.',
            color: 'from-purple-500 to-pink-500',
        },
        {
            icon: <HiOutlineCreditCard className="w-8 h-8" />,
            title: 'Pay Online',
            description: 'Secure payment via Razorpay. UPI, cards, net banking accepted.',
            color: 'from-orange-500 to-red-500',
        },
        {
            icon: <HiOutlineCheckCircle className="w-8 h-8" />,
            title: 'Collect Print',
            description: 'Get your token number and collect prints when ready. No waiting!',
            color: 'from-green-500 to-emerald-500',
        },
    ];

    const features = [
        { icon: <HiOutlineBolt />, title: 'Urgent Print', desc: 'Need it fast? Choose urgent for priority processing.' },
        { icon: <HiOutlineShieldCheck />, title: 'Secure Uploads', desc: 'Your files are encrypted and auto-deleted after 24 hours.' },
        { icon: <HiOutlineClock />, title: 'Real-time Tracking', desc: 'Track your order status from pending to ready.' },
        { icon: <HiOutlineDocumentText />, title: 'Auto Page Detection', desc: 'We automatically detect pages in your PDF.' },
    ];

    return (
        <div className="min-h-screen pt-16">
            {/* Hero Section */}
            <section className="relative overflow-hidden">
                {/* Background effects */}
                <div className="absolute inset-0">
                    <div className="absolute top-20 left-1/4 w-96 h-96 bg-primary-500/20 rounded-full blur-3xl"></div>
                    <div className="absolute bottom-20 right-1/4 w-96 h-96 bg-purple-500/15 rounded-full blur-3xl"></div>
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary-600/10 rounded-full blur-3xl"></div>
                </div>

                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-32">
                    <div className="text-center">
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6 }}
                        >
                            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-500/10 border border-primary-500/20 text-primary-300 text-sm font-medium mb-8">
                                <HiOutlineBolt className="w-4 h-4" />
                                Skip the queue. Print smarter.
                            </div>
                        </motion.div>

                        <motion.h1
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.1 }}
                            className="text-4xl sm:text-5xl lg:text-7xl font-black font-display leading-tight"
                        >
                            <span className="text-white">Your Prints,</span>
                            <br />
                            <span className="gradient-text">Ready When You Are</span>
                        </motion.h1>

                        <motion.p
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.2 }}
                            className="mt-6 text-lg sm:text-xl text-surface-200/60 max-w-2xl mx-auto leading-relaxed"
                        >
                            Upload your PDF, choose your options, pay online, and collect your prints.
                            No more standing in long queues at the stationery shop.
                        </motion.p>

                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.3 }}
                            className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
                        >
                            <Link
                                to="/upload"
                                className="btn-premium px-8 py-4 rounded-2xl text-white font-semibold text-lg shadow-2xl shadow-primary-500/25 flex items-center gap-3"
                            >
                                <HiOutlineCloudArrowUp className="w-6 h-6" />
                                Upload & Print Now
                            </Link>
                            <Link
                                to="/track"
                                className="px-8 py-4 rounded-2xl bg-white/5 border border-white/10 text-white font-semibold text-lg hover:bg-white/10 transition-all duration-300 flex items-center gap-3"
                            >
                                <HiOutlineClock className="w-6 h-6" />
                                Track My Order
                            </Link>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* How It Works */}
            <section className="relative py-20 lg:py-32">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-center mb-16"
                    >
                        <h2 className="text-3xl sm:text-4xl font-bold font-display text-white">
                            How It <span className="gradient-text">Works</span>
                        </h2>
                        <p className="mt-4 text-surface-200/50 text-lg">Four simple steps to get your prints</p>
                    </motion.div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {steps.map((step, index) => (
                            <motion.div
                                key={index}
                                initial={{ opacity: 0, y: 30 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ delay: index * 0.1 }}
                                className="relative group"
                            >
                                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06] hover:border-primary-500/30 transition-all duration-500 hover:shadow-xl hover:shadow-primary-500/5">
                                    {/* Step number */}
                                    <div className="absolute -top-3 -right-2 w-8 h-8 rounded-full bg-surface-800 border border-white/10 flex items-center justify-center text-xs font-bold text-primary-400">
                                        {index + 1}
                                    </div>

                                    {/* Icon */}
                                    <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${step.color} flex items-center justify-center text-white mb-5 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                                        {step.icon}
                                    </div>

                                    <h3 className="text-lg font-semibold text-white mb-2">{step.title}</h3>
                                    <p className="text-surface-200/50 text-sm leading-relaxed">{step.description}</p>
                                </div>

                                {/* Connector line */}
                                {index < 3 && (
                                    <div className="hidden lg:block absolute top-1/2 -right-3 w-6 h-px bg-gradient-to-r from-white/10 to-transparent"></div>
                                )}
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Features */}
            <section className="relative py-20 lg:py-32 border-t border-white/5">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {features.map((feature, index) => (
                            <motion.div
                                key={index}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ delay: index * 0.1 }}
                                className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:bg-white/[0.04] transition-all duration-300"
                            >
                                <div className="w-12 h-12 rounded-xl bg-primary-500/10 flex items-center justify-center text-primary-400 text-xl mb-4">
                                    {feature.icon}
                                </div>
                                <h3 className="text-base font-semibold text-white mb-2">{feature.title}</h3>
                                <p className="text-surface-200/40 text-sm">{feature.desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Pricing Preview */}
            <section className="relative py-20 lg:py-32 border-t border-white/5">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-center mb-12"
                    >
                        <h2 className="text-3xl sm:text-4xl font-bold font-display text-white">
                            Simple <span className="gradient-text">Pricing</span>
                        </h2>
                        <p className="mt-4 text-surface-200/50 text-lg">Transparent pricing with no hidden charges</p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="grid grid-cols-2 md:grid-cols-4 gap-4"
                    >
                        {[
                            { label: 'B&W Single', price: `₹${pricing.bw_single}`, per: '/page' },
                            { label: 'B&W Double', price: `₹${pricing.bw_double}`, per: '/sheet' },
                            { label: 'Color Single', price: `₹${pricing.color_single}`, per: '/page' },
                            { label: 'Color Double', price: `₹${pricing.color_double}`, per: '/sheet' },
                        ].map((item, i) => (
                            <div key={i} className="p-5 rounded-2xl bg-white/[0.03] border border-white/[0.06] text-center hover:border-primary-500/30 transition-all duration-300">
                                <p className="text-surface-200/50 text-sm mb-2">{item.label}</p>
                                <p className="text-2xl font-bold text-white">{item.price}<span className="text-sm text-surface-200/40">{item.per}</span></p>
                            </div>
                        ))}
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="mt-6 flex flex-wrap justify-center gap-4 text-sm text-surface-200/40"
                    >
                        <span className="px-3 py-1 rounded-full bg-white/5">📎 Binding: ₹{pricing.binding_cost}/copy</span>
                        <span className="px-3 py-1 rounded-full bg-white/5">⚡ Urgent: {pricing.urgent_multiplier}x charge</span>
                    </motion.div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="relative py-20 border-t border-white/5">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        className="p-12 rounded-3xl bg-gradient-to-br from-primary-600/20 to-purple-600/20 border border-primary-500/20 animate-pulse-glow"
                    >
                        <h2 className="text-3xl sm:text-4xl font-bold font-display text-white mb-4">
                            Ready to Print?
                        </h2>
                        <p className="text-surface-200/60 text-lg mb-8 max-w-xl mx-auto">
                            Upload your PDF now and skip the queue. Your prints will be ready in minutes.
                        </p>
                        <Link
                            to="/upload"
                            className="btn-premium inline-flex items-center gap-3 px-8 py-4 rounded-2xl text-white font-semibold text-lg"
                        >
                            <HiOutlineCloudArrowUp className="w-6 h-6" />
                            Start Printing
                        </Link>
                    </motion.div>
                </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-white/5 py-8">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-500 to-purple-600 flex items-center justify-center">
                            <HiOutlinePrinter className="w-5 h-5 text-white" />
                        </div>
                        <span className="text-sm font-medium gradient-text">SmartPrint</span>
                    </div>
                    <p className="text-surface-200/30 text-sm">© 2024 SmartPrint. Built for students, by students.</p>
                </div>
            </footer>
        </div>
    );
};

export default Home;
