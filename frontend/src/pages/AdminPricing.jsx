import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../config/firebase';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
    HiOutlinePrinter,
    HiOutlineArrowRightOnRectangle,
    HiOutlineChartBar,
    HiOutlineClipboardDocumentList,
    HiOutlineCurrencyRupee,
    HiOutlineCheck,
    HiOutlineArrowPath,
} from 'react-icons/hi2';
import { getPricingConfig, updatePricingConfig } from '../services/api';

// ─── Field definitions ─────────────────────────────────────────────────────────
const fields = [
    {
        key: 'bw_single',
        label: 'B&W Single-sided',
        desc: 'Per page',
        icon: '⬛',
        unit: '₹ / page',
    },
    {
        key: 'bw_double',
        label: 'B&W Double-sided',
        desc: 'Per sheet (2 pages)',
        icon: '⬛',
        unit: '₹ / sheet',
    },
    {
        key: 'color_single',
        label: 'Color Single-sided',
        desc: 'Per page',
        icon: '🌈',
        unit: '₹ / page',
    },
    {
        key: 'color_double',
        label: 'Color Double-sided',
        desc: 'Per sheet (2 pages)',
        icon: '🌈',
        unit: '₹ / sheet',
    },
    {
        key: 'binding_cost',
        label: 'Binding',
        desc: 'Per copy',
        icon: '📎',
        unit: '₹ / copy',
    },
    {
        key: 'urgent_multiplier',
        label: 'Urgent Surcharge',
        desc: 'Multiplier on subtotal (e.g. 1.5 = +50%)',
        icon: '⚡',
        unit: '× multiplier',
        step: 0.05,
        min: 1,
        max: 5,
        isMultiplier: true,
    },
];

const DEFAULTS = {
    bw_single: 2,
    bw_double: 3,
    color_single: 5,
    color_double: 8,
    binding_cost: 30,
    urgent_multiplier: 1.5,
};

// ─── Component ─────────────────────────────────────────────────────────────────
const AdminPricing = () => {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [form, setForm] = useState(DEFAULTS);
    const [saved, setSaved] = useState(DEFAULTS);  // last-saved snapshot
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // ── Auth guard ───────────────────────────────────────────────────────────
    useEffect(() => {
        const unsub = onAuthStateChanged(auth, (u) => {
            if (!u) { navigate('/admin/login'); return; }
            setUser(u);
        });
        return unsub;
    }, [navigate]);

    // ── Fetch current config ─────────────────────────────────────────────────
    useEffect(() => {
        if (!user) return;
        (async () => {
            setLoading(true);
            try {
                const res = await getPricingConfig();
                const d = res.data || DEFAULTS;
                setForm(d);
                setSaved(d);
            } catch {
                toast.error('Failed to load pricing config');
            } finally {
                setLoading(false);
            }
        })();
    }, [user]);

    const handleChange = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const handleSave = async () => {
        // Validate
        for (const f of fields) {
            const v = parseFloat(form[f.key]);
            if (isNaN(v) || v <= 0) {
                toast.error(`${f.label} must be a positive number`);
                return;
            }
            if (f.key === 'urgent_multiplier' && v < 1) {
                toast.error('Urgent multiplier must be ≥ 1.0');
                return;
            }
        }

        setSaving(true);
        try {
            const res = await updatePricingConfig(form);
            setSaved(res.data || form);
            toast.success('Pricing updated! New orders will use these rates. ✅');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to save pricing');
        } finally {
            setSaving(false);
        }
    };

    const handleReset = () => {
        setForm(saved);
        toast('Reverted to last saved values', { icon: '↩️' });
    };

    const hasChanges = JSON.stringify(form) !== JSON.stringify(saved);

    const handleLogout = async () => {
        try { await signOut(auth); navigate('/admin/login'); }
        catch { toast.error('Failed to log out'); }
    };

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-surface-900">

            {/* Top Bar */}
            <div className="glass border-b border-white/5 sticky top-0 z-50">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-purple-600 flex items-center justify-center">
                                <HiOutlinePrinter className="w-6 h-6 text-white" />
                            </div>
                            <span className="text-lg font-bold font-display gradient-text">SmartPrint</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <Link to="/admin/dashboard" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-surface-200/70 hover:text-white hover:bg-white/5 transition-all">
                                <HiOutlineChartBar className="w-4 h-4" />
                                <span className="hidden sm:inline">Dashboard</span>
                            </Link>
                            <Link to="/admin/orders" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-surface-200/70 hover:text-white hover:bg-white/5 transition-all">
                                <HiOutlineClipboardDocumentList className="w-4 h-4" />
                                <span className="hidden sm:inline">Orders</span>
                            </Link>
                            <button onClick={handleLogout} className="p-2 rounded-xl text-surface-200/40 hover:text-danger-400 hover:bg-white/5 transition-all">
                                <HiOutlineArrowRightOnRectangle className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Body */}
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

                {/* Header */}
                <div className="mb-8">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-yellow-500/20 to-orange-500/20 flex items-center justify-center">
                            <HiOutlineCurrencyRupee className="w-6 h-6 text-yellow-400" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold text-white font-display">Pricing Configuration</h1>
                            <p className="text-surface-200/40 text-sm">Changes apply to all new orders immediately</p>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="space-y-4">
                        {[...Array(6)].map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}
                    </div>
                ) : (
                    <>
                        {/* Price Cards Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                            {fields.map((field, i) => {
                                const changed = parseFloat(form[field.key]) !== parseFloat(saved[field.key]);
                                return (
                                    <motion.div
                                        key={field.key}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: i * 0.05 }}
                                        className={`p-5 rounded-2xl border transition-all ${changed
                                            ? 'border-yellow-500/40 bg-yellow-500/5'
                                            : 'border-white/[0.06] bg-white/[0.03]'}`}
                                    >
                                        <div className="flex items-start justify-between mb-3">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xl">{field.icon}</span>
                                                    <p className="text-white font-semibold text-sm">{field.label}</p>
                                                    {changed && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-yellow-500/20 text-yellow-400 font-medium">
                                                            modified
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-surface-200/40 text-xs mt-0.5 ml-7">{field.desc}</p>
                                            </div>
                                            <span className="text-[11px] text-surface-200/30 font-mono bg-white/5 px-2 py-1 rounded-lg mt-0.5">
                                                {field.unit}
                                            </span>
                                        </div>

                                        {/* Input */}
                                        <div className={`flex items-center rounded-xl overflow-hidden border transition-all focus-within:border-primary-500 ${changed ? 'border-yellow-500/30 bg-yellow-500/5' : 'border-white/10 bg-white/5'}`}>
                                            {!field.isMultiplier && (
                                                <span className="pl-3 pr-1 text-primary-400 font-bold text-lg select-none">₹</span>
                                            )}
                                            {field.isMultiplier && (
                                                <span className="pl-3 pr-1 text-yellow-400 font-bold select-none">×</span>
                                            )}
                                            <input
                                                type="number"
                                                min={field.min ?? 0.01}
                                                max={field.max ?? 9999}
                                                step={field.step ?? 0.5}
                                                value={form[field.key]}
                                                onChange={(e) => handleChange(field.key, e.target.value)}
                                                className="flex-1 bg-transparent px-2 py-3 text-white font-bold text-lg outline-none"
                                            />
                                            {/* Quick +/- buttons */}
                                            <div className="flex flex-col border-l border-white/10 divide-y divide-white/10">
                                                <button
                                                    onClick={() => handleChange(field.key, (parseFloat(form[field.key]) + (field.step ?? 0.5)).toFixed(2))}
                                                    className="px-3 py-1 text-surface-200/40 hover:text-white hover:bg-white/10 transition-all text-xs font-bold"
                                                >▲</button>
                                                <button
                                                    onClick={() => handleChange(field.key, Math.max(field.min ?? 0.01, parseFloat(form[field.key]) - (field.step ?? 0.5)).toFixed(2))}
                                                    className="px-3 py-1 text-surface-200/40 hover:text-white hover:bg-white/10 transition-all text-xs font-bold"
                                                >▼</button>
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </div>

                        {/* Live Preview */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="p-5 rounded-2xl bg-gradient-to-br from-primary-500/10 to-purple-500/10 border border-primary-500/20 mb-6"
                        >
                            <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                                📊 Live Preview — 10 pages, B&W, Single-sided, 1 copy
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                                {[
                                    { label: 'B&W Single', val: (10 * parseFloat(form.bw_single || 2)).toFixed(0) },
                                    { label: 'B&W Double', val: (5 * parseFloat(form.bw_double || 3)).toFixed(0) },
                                    { label: 'Color Single', val: (10 * parseFloat(form.color_single || 5)).toFixed(0) },
                                    { label: 'Color (Urgent)', val: (Math.round(10 * parseFloat(form.color_single || 5) * parseFloat(form.urgent_multiplier || 1.5))).toFixed(0) },
                                ].map((item) => (
                                    <div key={item.label} className="p-3 rounded-xl bg-white/5">
                                        <p className="text-surface-200/50 text-xs mb-1">{item.label}</p>
                                        <p className="text-white font-bold text-xl">₹{item.val}</p>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-3">
                            <button
                                onClick={handleReset}
                                disabled={!hasChanges || saving}
                                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-medium hover:bg-white/10 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                                <HiOutlineArrowPath className="w-4 h-4" />
                                Revert Changes
                            </button>

                            <button
                                onClick={handleSave}
                                disabled={saving || !hasChanges}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-8 py-3 rounded-xl bg-gradient-to-r from-primary-500 to-purple-600 text-white font-semibold hover:shadow-lg hover:shadow-primary-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {saving ? (
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                ) : (
                                    <HiOutlineCheck className="w-5 h-5" />
                                )}
                                {saving ? 'Saving…' : 'Save Pricing'}
                            </button>

                            {!hasChanges && !saving && (
                                <span className="text-emerald-400 text-sm flex items-center gap-1.5 font-medium">
                                    <HiOutlineCheck className="w-4 h-4" /> Saved
                                </span>
                            )}
                        </div>

                        {/* Supabase setup reminder */}
                        <div className="mt-6 p-4 rounded-xl bg-blue-500/5 border border-blue-500/20 text-xs text-blue-300/70">
                            <p className="font-semibold text-blue-300 mb-1">📋 First time? Create the Supabase table:</p>
                            <code className="text-blue-200/60 whitespace-pre-wrap block">
                                {`CREATE TABLE pricing_config (
  id int PRIMARY KEY DEFAULT 1,
  bw_single numeric NOT NULL DEFAULT 2,
  bw_double numeric NOT NULL DEFAULT 3,
  color_single numeric NOT NULL DEFAULT 5,
  color_double numeric NOT NULL DEFAULT 8,
  binding_cost numeric NOT NULL DEFAULT 30,
  urgent_multiplier numeric NOT NULL DEFAULT 1.5,
  updated_at timestamptz
);`}
                            </code>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default AdminPricing;
