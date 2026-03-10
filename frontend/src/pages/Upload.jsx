import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
    HiOutlineCloudArrowUp,
    HiOutlineDocumentText,
    HiOutlineXMark,
    HiOutlinePrinter,
    HiOutlineBolt,
    HiOutlineBookOpen,
    HiOutlineSquare2Stack,
    HiOutlineSwatch,
    HiOutlineQrCode,
    HiOutlineCamera,
    HiOutlinePhoto,
    HiOutlinePresentationChartBar,
    HiOutlineChevronDown,
    HiOutlineChevronUp,
} from 'react-icons/hi2';
import { createOrder, submitPayment, getUpiInfo, getPublicPricing } from '../services/api';

// ── Helpers ──────────────────────────────────────────────────────────────────

const ACCEPTED_EXTENSIONS = ['pdf', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'webp'];
const MAX_FILES = 10;
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

const BRANCHES = ['CS', 'IT', 'Mechanical', 'Civil', 'Electrical', 'Electronics', 'Other'];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

const getFileIcon = (name) => {
    const ext = name.split('.').pop().toLowerCase();
    if (ext === 'pdf') return <HiOutlineDocumentText className="w-6 h-6 text-red-400" />;
    if (['ppt', 'pptx'].includes(ext)) return <HiOutlinePresentationChartBar className="w-6 h-6 text-orange-400" />;
    return <HiOutlinePhoto className="w-6 h-6 text-blue-400" />;
};

const getFileTypeLabel = (name) => {
    const ext = name.split('.').pop().toLowerCase();
    if (ext === 'pdf') return 'PDF';
    if (['ppt', 'pptx'].includes(ext)) return ext.toUpperCase();
    return 'Image';
};

/** Try to detect PDF page count client-side */
const detectPdfPageCount = (file) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const typedArray = new Uint8Array(e.target.result);
            const text = new TextDecoder('latin1').decode(typedArray);
            const matches = text.match(/\/Type[\s]*\/Page[^s]/g);
            resolve(matches ? matches.length : 1);
        } catch {
            resolve(1);
        }
    };
    reader.onerror = () => resolve(1);
    reader.readAsArrayBuffer(file);
});

// ── Component ────────────────────────────────────────────────────────────────

const Upload = () => {
    const navigate = useNavigate();
    const cameraInputRef = useRef(null);

    // ── Files state: array of { id, file, pageCount, printType, sided, copies, pageRange, binding } ──
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [step, setStep] = useState(1); // 1: upload, 2: options, 3: info, 4: payment
    const [expandedFileId, setExpandedFileId] = useState(null);

    // Payment state
    const [currentOrder, setCurrentOrder] = useState(null);
    const [transactionId, setTransactionId] = useState('');
    const [screenshotFile, setScreenshotFile] = useState(null);
    const [screenshotPreview, setScreenshotPreview] = useState(null);
    const [upiId, setUpiId] = useState('smartprint@upi');

    // Global toggles
    const [globalBinding, setGlobalBinding] = useState(false);
    const [globalUrgent, setGlobalUrgent] = useState(false);

    // Student info
    const [studentName, setStudentName] = useState('');
    const [studentEmail, setStudentEmail] = useState('');
    const [studentPhone, setStudentPhone] = useState('');
    const [branch, setBranch] = useState('');
    const [semester, setSemester] = useState('');
    const [phoneError, setPhoneError] = useState('');

    // Pricing config
    const DEFAULT_PRICING = { bw_single: 2, bw_double: 3, color_single: 5, color_double: 8, binding_cost: 30, urgent_multiplier: 1.5 };
    const [pricingCfg, setPricingCfg] = useState(DEFAULT_PRICING);

    useEffect(() => {
        const fetchUpi = async () => {
            try {
                const res = await getUpiInfo();
                if (res.data?.upiId) setUpiId(res.data.upiId);
            } catch (err) {
                console.error('Failed to fetch UPI info:', err);
            }
        };
        const fetchPricing = async () => {
            try {
                const res = await getPublicPricing();
                if (res.data) setPricingCfg({ ...DEFAULT_PRICING, ...res.data });
            } catch (err) {
                console.warn('Using default pricing:', err.message);
            }
        };
        fetchUpi();
        fetchPricing();
    }, []);

    // ── File helpers ─────────────────────────────────────────────────────────

    const addFiles = useCallback(async (newFiles) => {
        const remaining = MAX_FILES - files.length;
        if (remaining <= 0) {
            toast.error(`Maximum ${MAX_FILES} files allowed`);
            return;
        }

        const toAdd = newFiles.slice(0, remaining);
        const processed = [];

        for (const f of toAdd) {
            const ext = f.name.split('.').pop().toLowerCase();
            if (!ACCEPTED_EXTENSIONS.includes(ext)) {
                toast.error(`Unsupported file: ${f.name}`);
                continue;
            }
            if (f.size > MAX_FILE_SIZE) {
                toast.error(`${f.name} exceeds 20MB limit`);
                continue;
            }

            const pageCount = ext === 'pdf' ? await detectPdfPageCount(f) : 1;

            processed.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                file: f,
                pageCount,
                printType: 'bw',
                sided: 'single',
                copies: 1,
                pageRange: 'all',
                binding: false,
            });
        }

        if (processed.length > 0) {
            setFiles(prev => [...prev, ...processed]);
            toast.success(`${processed.length} file${processed.length > 1 ? 's' : ''} added`);
        }
    }, [files.length]);

    const removeFile = useCallback((id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    }, []);

    const updateFileSettings = useCallback((id, updates) => {
        setFiles(prev => prev.map(f => f.id === id ? { ...f, ...updates } : f));
    }, []);

    // ── Dropzone ─────────────────────────────────────────────────────────────

    const onDrop = useCallback((acceptedFiles, rejectedFiles) => {
        if (rejectedFiles.length > 0) {
            rejectedFiles.forEach(r => {
                if (r.errors.some(e => e.code === 'file-too-large')) {
                    toast.error(`${r.file.name} exceeds 20MB limit`);
                }
            });
        }

        const allFiles = [
            ...acceptedFiles,
            ...rejectedFiles.filter(r => r.errors.every(e => e.code !== 'file-too-large')).map(r => r.file),
        ];

        if (allFiles.length > 0) addFiles(allFiles);
    }, [addFiles]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        maxSize: MAX_FILE_SIZE,
        multiple: true,
    });

    // ── Camera capture ───────────────────────────────────────────────────────

    const handleCameraCapture = useCallback((e) => {
        const capturedFiles = Array.from(e.target.files || []);
        if (capturedFiles.length > 0) addFiles(capturedFiles);
        if (cameraInputRef.current) cameraInputRef.current.value = '';
    }, [addFiles]);

    // ── Phone validation ─────────────────────────────────────────────────────

    const handlePhoneChange = useCallback((value) => {
        // Strip non-digits
        const digits = value.replace(/\D/g, '');
        setStudentPhone(digits);
        if (digits.length > 0 && digits.length !== 10) {
            setPhoneError('Phone number must be exactly 10 digits');
        } else {
            setPhoneError('');
        }
    }, []);

    // ── Price calculation ────────────────────────────────────────────────────

    const calculateItemPrice = useCallback((item) => {
        if (!item.pageCount) return null;

        let pagesToPrint = item.pageCount;
        if (item.pageRange && item.pageRange !== 'all') {
            const pages = new Set();
            item.pageRange.split(',').forEach((range) => {
                const trimmed = range.trim();
                if (trimmed.includes('-')) {
                    const [start, end] = trimmed.split('-').map(Number);
                    for (let i = Math.max(1, start); i <= Math.min(item.pageCount, end); i++) {
                        pages.add(i);
                    }
                } else {
                    const p = parseInt(trimmed);
                    if (p >= 1 && p <= item.pageCount) pages.add(p);
                }
            });
            pagesToPrint = pages.size || item.pageCount;
        }

        const pricePerPage = item.printType === 'color'
            ? (item.sided === 'double' ? pricingCfg.color_double : pricingCfg.color_single)
            : (item.sided === 'double' ? pricingCfg.bw_double : pricingCfg.bw_single);

        const sheets = item.sided === 'double' ? Math.ceil(pagesToPrint / 2) : pagesToPrint;
        const base = sheets * pricePerPage * item.copies;
        const useBinding = item.binding || globalBinding;
        const bindCost = useBinding ? pricingCfg.binding_cost * item.copies : 0;
        const subtotal = base + bindCost;
        const urgentCharge = globalUrgent ? Math.round(subtotal * (pricingCfg.urgent_multiplier - 1)) : 0;
        const total = subtotal + urgentCharge;

        return { pagesToPrint, pricePerPage, base, bindCost, urgentCharge, total };
    }, [pricingCfg, globalBinding, globalUrgent]);

    const prices = useMemo(() => files.map(f => ({
        id: f.id,
        name: f.file.name,
        price: calculateItemPrice(f),
    })), [files, calculateItemPrice]);

    const grandTotal = useMemo(() =>
        prices.reduce((sum, p) => sum + (p.price?.total || 0), 0),
        [prices]
    );

    // ── Create Order ─────────────────────────────────────────────────────────

    const handleCreateOrder = async () => {
        if (!studentName || !studentEmail || !studentPhone || !branch || !semester) {
            toast.error('Please fill in all your details');
            return;
        }
        if (studentPhone.length !== 10) {
            toast.error('Please enter a valid 10-digit phone number');
            return;
        }

        // Ensure semester is valid 1-8
        const semNum = parseInt(semester);
        if (isNaN(semNum) || semNum < 1 || semNum > 8) {
            toast.error('Please select a valid semester (1-8)');
            return;
        }

        setLoading(true);
        try {
            const formData = new FormData();

            // Append each file
            files.forEach(f => formData.append('files', f.file));

            // Per-file settings as JSON
            const items = files.map(f => ({
                printType: f.printType,
                sided: f.sided,
                copies: f.copies,
                pageRange: f.pageRange,
                binding: f.binding || globalBinding,
            }));
            formData.append('items', JSON.stringify(items));

            // Student details
            formData.append('studentName', studentName);
            formData.append('studentEmail', studentEmail);
            formData.append('studentPhone', studentPhone);
            formData.append('branch', branch);
            formData.append('semester', semester);
            formData.append('binding', globalBinding);
            formData.append('urgent', globalUrgent);

            const orderResult = await createOrder(formData);
            const order = orderResult.data.order;

            const standardizedOrder = {
                ...order,
                orderId: order.order_id || order.orderId
            };

            setCurrentOrder(standardizedOrder);
            setStep(4);
            toast.success('Order created! Please complete payment.');
        } catch (error) {
            const msg = error.response?.data?.message || 'Failed to create order';
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    // ── Payment ──────────────────────────────────────────────────────────────

    const handleScreenshotChange = (e) => {
        const f = e.target.files[0];
        if (!f) return;
        setScreenshotFile(f);
        setScreenshotPreview(URL.createObjectURL(f));
    };

    const handlePaymentSubmit = async () => {
        if (!transactionId.trim() && !screenshotFile) {
            toast.error('Please enter your Transaction ID or upload a payment screenshot');
            return;
        }

        setLoading(true);
        try {
            await submitPayment({
                orderId: currentOrder.orderId,
                transactionId: transactionId.trim() || undefined,
                screenshotFile: screenshotFile || undefined,
            });
            toast.success('Payment submitted! Admin will verify and process your order. 🎉');
            navigate(`/order-success/${currentOrder.orderId}`);
        } catch (error) {
            const msg = error.response?.data?.message || 'Failed to submit payment';
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    // ── Render ──────────────────────────────────────────────────────────────

    return (
        <div className="min-h-screen pt-20 pb-12">
            {/* Background */}
            <div className="fixed inset-0 -z-10">
                <div className="absolute top-40 right-1/4 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl"></div>
                <div className="absolute bottom-40 left-1/4 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl"></div>
            </div>

            <div className="max-w-3xl mx-auto px-4 sm:px-6">
                {/* Header */}
                <div className="text-center mb-10">
                    <h1 className="text-3xl sm:text-4xl font-bold font-display text-white">
                        <span className="gradient-text">Upload & Print</span>
                    </h1>
                    <p className="mt-3 text-surface-200/50">Upload your documents and configure print options</p>
                </div>

                {/* Progress Steps */}
                <div className="flex items-center justify-center gap-2 mb-10">
                    {[
                        { num: 1, label: 'Upload' },
                        { num: 2, label: 'Options' },
                        { num: 3, label: 'Details' },
                        { num: 4, label: 'Pay' },
                    ].map((s, i) => (
                        <div key={s.num} className="flex items-center gap-2">
                            <button
                                onClick={() => {
                                    if (s.num === 1) setStep(1);
                                    else if (s.num === 2 && files.length > 0) setStep(2);
                                    else if (s.num === 3 && files.length > 0) setStep(3);
                                    else if (s.num === 4 && files.length > 0 && currentOrder) setStep(4);
                                }}
                                className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-300 ${step >= s.num
                                    ? 'bg-gradient-to-br from-primary-500 to-purple-600 text-white shadow-lg shadow-primary-500/30'
                                    : 'bg-white/5 text-surface-200/40 border border-white/10'
                                    }`}
                            >
                                {s.num}
                            </button>
                            <span className={`text-xs font-medium hidden sm:inline ${step >= s.num ? 'text-primary-300' : 'text-surface-200/30'}`}>
                                {s.label}
                            </span>
                            {i < 3 && <div className={`w-8 sm:w-12 h-px ${step > s.num ? 'bg-primary-500' : 'bg-white/10'}`}></div>}
                        </div>
                    ))}
                </div>

                <AnimatePresence mode="wait">
                    {/* ═══════════════════ Step 1: Upload ═══════════════════ */}
                    {step === 1 && (
                        <motion.div
                            key="step1"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-5"
                        >
                            {/* Dropzone */}
                            <div
                                {...getRootProps()}
                                className={`border-2 border-dashed rounded-3xl p-10 text-center cursor-pointer transition-all duration-300 ${isDragActive
                                    ? 'border-primary-500 bg-primary-500/10'
                                    : 'border-white/10 hover:border-primary-500/50 bg-white/[0.02]'
                                    }`}
                            >
                                <input {...getInputProps()} />
                                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500/20 to-purple-500/20 flex items-center justify-center mx-auto mb-4">
                                    <HiOutlineCloudArrowUp className="w-8 h-8 text-primary-400 animate-float" />
                                </div>
                                <h3 className="text-lg font-semibold text-white mb-1">
                                    {isDragActive ? 'Drop files here' : 'Upload Documents'}
                                </h3>
                                <p className="text-surface-200/40 text-sm">
                                    Drag & drop files here, or click to browse
                                </p>
                                <p className="text-surface-200/30 text-xs mt-2">
                                    PDF, PPT, JPG, PNG, WebP • Max 20MB each • Up to {MAX_FILES} files
                                </p>
                            </div>

                            {/* Camera Capture Button */}
                            <button
                                type="button"
                                onClick={() => cameraInputRef.current?.click()}
                                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] text-surface-200/60 hover:text-white hover:bg-white/[0.06] transition-all text-sm font-medium"
                            >
                                <HiOutlineCamera className="w-5 h-5" />
                                Capture with Camera
                            </button>
                            <input
                                ref={cameraInputRef}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={handleCameraCapture}
                                className="hidden"
                            />

                            {/* File List */}
                            {files.length > 0 && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-semibold text-white">
                                            {files.length} file{files.length > 1 ? 's' : ''} selected
                                        </p>
                                        <button
                                            onClick={() => setFiles([])}
                                            className="text-xs text-surface-200/40 hover:text-red-400 transition-colors"
                                        >
                                            Clear all
                                        </button>
                                    </div>

                                    <AnimatePresence>
                                        {files.map((f) => (
                                            <motion.div
                                                key={f.id}
                                                initial={{ opacity: 0, height: 0 }}
                                                animate={{ opacity: 1, height: 'auto' }}
                                                exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                                                transition={{ duration: 0.2 }}
                                                className="overflow-hidden"
                                            >
                                                <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                                                    <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
                                                        {getFileIcon(f.file.name)}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-white text-sm font-medium truncate">{f.file.name}</p>
                                                        <div className="flex items-center gap-2 mt-0.5 text-xs text-surface-200/40">
                                                            <span>{(f.file.size / 1024 / 1024).toFixed(2)} MB</span>
                                                            <span className="px-1.5 py-0.5 rounded-full bg-white/5 text-surface-200/50">
                                                                {getFileTypeLabel(f.file.name)}
                                                            </span>
                                                            {f.pageCount > 0 && (
                                                                <span className="px-1.5 py-0.5 rounded-full bg-primary-500/10 text-primary-300">
                                                                    {f.pageCount} {f.pageCount === 1 ? 'page' : 'pages'}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={() => removeFile(f.id)}
                                                        className="p-1.5 rounded-lg hover:bg-white/5 text-surface-200/30 hover:text-red-400 transition-all flex-shrink-0"
                                                    >
                                                        <HiOutlineXMark className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                </div>
                            )}

                            {/* Continue */}
                            {files.length > 0 && (
                                <button
                                    onClick={() => setStep(2)}
                                    className="btn-premium w-full py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2"
                                >
                                    Continue to Options
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                    </svg>
                                </button>
                            )}
                        </motion.div>
                    )}

                    {/* ═══════════════════ Step 2: Per-File Options ═══════════════════ */}
                    {step === 2 && (
                        <motion.div
                            key="step2"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-5"
                        >
                            <p className="text-sm text-surface-200/50 text-center">Configure print settings for each file</p>

                            {/* Per-file cards */}
                            <AnimatePresence>
                                {files.map((f, idx) => {
                                    const isExpanded = expandedFileId === f.id;
                                    const itemPrice = prices.find(p => p.id === f.id)?.price;
                                    return (
                                        <motion.div
                                            key={f.id}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -10 }}
                                            transition={{ delay: idx * 0.05 }}
                                            className="rounded-2xl bg-white/[0.03] border border-white/[0.06] overflow-hidden"
                                        >
                                            {/* Card Header */}
                                            <button
                                                onClick={() => setExpandedFileId(isExpanded ? null : f.id)}
                                                className="w-full flex items-center gap-3 p-4 text-left hover:bg-white/[0.02] transition-all"
                                            >
                                                <div className="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
                                                    {getFileIcon(f.file.name)}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-white text-sm font-medium truncate">{f.file.name}</p>
                                                    <p className="text-surface-200/40 text-xs mt-0.5">
                                                        {f.printType === 'bw' ? 'B&W' : 'Color'} • {f.sided === 'single' ? 'Single' : 'Double'} • ×{f.copies}
                                                        {f.binding && ' • 📎 Binding'}
                                                    </p>
                                                </div>
                                                {itemPrice && (
                                                    <span className="text-sm font-bold text-primary-300 mr-2">₹{itemPrice.total}</span>
                                                )}
                                                {isExpanded
                                                    ? <HiOutlineChevronUp className="w-4 h-4 text-surface-200/40 flex-shrink-0" />
                                                    : <HiOutlineChevronDown className="w-4 h-4 text-surface-200/40 flex-shrink-0" />
                                                }
                                            </button>

                                            {/* Card Body (expanded) */}
                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <motion.div
                                                        initial={{ height: 0, opacity: 0 }}
                                                        animate={{ height: 'auto', opacity: 1 }}
                                                        exit={{ height: 0, opacity: 0 }}
                                                        transition={{ duration: 0.25 }}
                                                        className="overflow-hidden"
                                                    >
                                                        <div className="px-4 pb-4 space-y-4 border-t border-white/[0.04] pt-4">
                                                            {/* Print Type */}
                                                            <div>
                                                                <div className="flex items-center gap-2 mb-2">
                                                                    <HiOutlineSwatch className="w-4 h-4 text-primary-400" />
                                                                    <span className="text-xs font-semibold text-white">Print Type</span>
                                                                </div>
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    {[
                                                                        { value: 'bw', label: 'B&W', icon: '🖤' },
                                                                        { value: 'color', label: 'Color', icon: '🌈' },
                                                                    ].map((opt) => (
                                                                        <button
                                                                            key={opt.value}
                                                                            onClick={() => updateFileSettings(f.id, { printType: opt.value })}
                                                                            className={`p-3 rounded-xl border text-left text-sm transition-all ${f.printType === opt.value
                                                                                ? 'border-primary-500 bg-primary-500/10'
                                                                                : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                                                                                }`}
                                                                        >
                                                                            <span className="text-lg mr-1">{opt.icon}</span>
                                                                            <span className="text-white font-medium">{opt.label}</span>
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>

                                                            {/* Sided */}
                                                            <div>
                                                                <div className="flex items-center gap-2 mb-2">
                                                                    <HiOutlineSquare2Stack className="w-4 h-4 text-primary-400" />
                                                                    <span className="text-xs font-semibold text-white">Sides</span>
                                                                </div>
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    {[
                                                                        { value: 'single', label: 'Single Sided' },
                                                                        { value: 'double', label: 'Double Sided' },
                                                                    ].map((opt) => (
                                                                        <button
                                                                            key={opt.value}
                                                                            onClick={() => updateFileSettings(f.id, { sided: opt.value })}
                                                                            className={`p-3 rounded-xl border text-left text-sm transition-all ${f.sided === opt.value
                                                                                ? 'border-primary-500 bg-primary-500/10'
                                                                                : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                                                                                }`}
                                                                        >
                                                                            <span className="text-white font-medium">{opt.label}</span>
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>

                                                            {/* Copies & Page Range */}
                                                            <div className="grid grid-cols-2 gap-3">
                                                                <div>
                                                                    <label className="text-xs font-semibold text-white block mb-2">Copies</label>
                                                                    <div className="flex items-center gap-2">
                                                                        <button
                                                                            onClick={() => updateFileSettings(f.id, { copies: Math.max(1, f.copies - 1) })}
                                                                            className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all flex items-center justify-center text-sm font-bold"
                                                                        >−</button>
                                                                        <input
                                                                            type="number"
                                                                            value={f.copies}
                                                                            onChange={(e) => updateFileSettings(f.id, { copies: Math.max(1, Math.min(100, parseInt(e.target.value) || 1)) })}
                                                                            className="w-14 text-center py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-sm font-semibold focus:border-primary-500 focus:outline-none"
                                                                        />
                                                                        <button
                                                                            onClick={() => updateFileSettings(f.id, { copies: Math.min(100, f.copies + 1) })}
                                                                            className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all flex items-center justify-center text-sm font-bold"
                                                                        >+</button>
                                                                    </div>
                                                                </div>
                                                                <div>
                                                                    <label className="text-xs font-semibold text-white block mb-2">Page Range</label>
                                                                    <input
                                                                        type="text"
                                                                        value={f.pageRange}
                                                                        onChange={(e) => updateFileSettings(f.id, { pageRange: e.target.value })}
                                                                        placeholder="e.g., 1-5, 8"
                                                                        className="w-full py-2 px-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none text-sm"
                                                                    />
                                                                </div>
                                                            </div>

                                                            {/* Per-file binding */}
                                                            <button
                                                                onClick={() => updateFileSettings(f.id, { binding: !f.binding })}
                                                                className={`w-full p-3 rounded-xl border text-left transition-all ${f.binding
                                                                    ? 'border-primary-500 bg-primary-500/10'
                                                                    : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                                                                    }`}
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <HiOutlineBookOpen className={`w-5 h-5 ${f.binding ? 'text-primary-400' : 'text-surface-200/40'}`} />
                                                                    <span className="text-white text-sm font-medium">Binding</span>
                                                                    <span className="text-surface-200/40 text-xs">₹{pricingCfg.binding_cost}/copy</span>
                                                                    <div className={`ml-auto w-10 h-6 rounded-full transition-all ${f.binding ? 'bg-primary-500' : 'bg-white/10'}`}>
                                                                        <div className={`w-4 h-4 rounded-full bg-white mt-1 transition-all duration-300 ${f.binding ? 'ml-5' : 'ml-1'}`}></div>
                                                                    </div>
                                                                </div>
                                                            </button>

                                                            {/* Per-file price */}
                                                            {itemPrice && (
                                                                <div className="flex justify-between items-center pt-2 border-t border-white/[0.06]">
                                                                    <span className="text-xs text-surface-200/40">{itemPrice.pagesToPrint} pages × ₹{itemPrice.pricePerPage} × {f.copies}</span>
                                                                    <span className="text-sm font-bold text-primary-300">₹{itemPrice.total}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>

                            {/* Global Toggles */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <button
                                    onClick={() => setGlobalBinding(!globalBinding)}
                                    className={`p-5 rounded-2xl border text-left transition-all duration-300 ${globalBinding
                                        ? 'border-primary-500 bg-primary-500/10'
                                        : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.04]'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <HiOutlineBookOpen className={`w-6 h-6 ${globalBinding ? 'text-primary-400' : 'text-surface-200/40'}`} />
                                        <div>
                                            <p className="text-white font-medium">Binding (All)</p>
                                            <p className="text-surface-200/40 text-xs mt-0.5">₹{pricingCfg.binding_cost} per copy</p>
                                        </div>
                                        <div className={`ml-auto w-12 h-7 rounded-full transition-all ${globalBinding ? 'bg-primary-500' : 'bg-white/10'}`}>
                                            <div className={`w-5 h-5 rounded-full bg-white mt-1 transition-all duration-300 ${globalBinding ? 'ml-6' : 'ml-1'}`}></div>
                                        </div>
                                    </div>
                                </button>

                                <button
                                    onClick={() => setGlobalUrgent(!globalUrgent)}
                                    className={`p-5 rounded-2xl border text-left transition-all duration-300 ${globalUrgent
                                        ? 'border-warning-500 bg-warning-500/10'
                                        : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.04]'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <HiOutlineBolt className={`w-6 h-6 ${globalUrgent ? 'text-warning-400' : 'text-surface-200/40'}`} />
                                        <div>
                                            <p className="text-white font-medium">Urgent Print</p>
                                            <p className="text-surface-200/40 text-xs mt-0.5">1.5x charge, priority queue</p>
                                        </div>
                                        <div className={`ml-auto w-12 h-7 rounded-full transition-all ${globalUrgent ? 'bg-warning-500' : 'bg-white/10'}`}>
                                            <div className={`w-5 h-5 rounded-full bg-white mt-1 transition-all duration-300 ${globalUrgent ? 'ml-6' : 'ml-1'}`}></div>
                                        </div>
                                    </div>
                                </button>
                            </div>

                            {/* Total Cart Value */}
                            <div className="p-5 rounded-2xl bg-gradient-to-br from-primary-600/10 to-purple-600/10 border border-primary-500/20">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm text-surface-200/50">{files.length} file{files.length !== 1 ? 's' : ''}</p>
                                        <p className="text-white font-semibold text-lg mt-0.5">Total Cart Value</p>
                                    </div>
                                    <span className="text-3xl font-bold gradient-text">₹{grandTotal}</span>
                                </div>
                            </div>

                            {/* Navigation */}
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setStep(1)}
                                    className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-medium hover:bg-white/10 transition-all"
                                >
                                    Back
                                </button>
                                <button
                                    onClick={() => setStep(3)}
                                    className="btn-premium flex-1 py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2"
                                >
                                    Continue to Details
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                    </svg>
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {/* ═══════════════════ Step 3: Student Details ═══════════════════ */}
                    {step === 3 && (
                        <motion.div
                            key="step3"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-6"
                        >
                            <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                <h3 className="text-base font-semibold text-white mb-5">Your Details</h3>
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm text-surface-200/60 block mb-2">Full Name</label>
                                        <input
                                            type="text"
                                            value={studentName}
                                            onChange={(e) => setStudentName(e.target.value)}
                                            placeholder="Enter your name"
                                            className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm text-surface-200/60 block mb-2">Email</label>
                                        <input
                                            type="email"
                                            value={studentEmail}
                                            onChange={(e) => setStudentEmail(e.target.value)}
                                            placeholder="your.email@example.com"
                                            className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm text-surface-200/60 block mb-2">Mobile Number</label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-surface-200/40 text-sm">+91</span>
                                            <input
                                                type="tel"
                                                value={studentPhone}
                                                onChange={(e) => handlePhoneChange(e.target.value)}
                                                placeholder="9876543210"
                                                maxLength={10}
                                                className={`w-full py-3 pl-12 pr-4 rounded-xl bg-white/5 border text-white placeholder-surface-200/30 focus:outline-none transition-colors ${phoneError ? 'border-red-500/50 focus:border-red-500' : 'border-white/10 focus:border-primary-500'}`}
                                            />
                                        </div>
                                        {phoneError && (
                                            <p className="text-red-400 text-xs mt-1">{phoneError}</p>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-sm text-surface-200/60 block mb-2">Branch</label>
                                            <select
                                                value={branch}
                                                onChange={(e) => setBranch(e.target.value)}
                                                className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-white focus:border-primary-500 focus:outline-none appearance-none cursor-pointer"
                                                style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E\")", backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.75rem center', backgroundSize: '1.25rem' }}
                                            >
                                                <option value="" className="bg-surface-900">Select Branch</option>
                                                {BRANCHES.map(b => (
                                                    <option key={b} value={b} className="bg-surface-900">{b}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-sm text-surface-200/60 block mb-2">Semester</label>
                                            <select
                                                value={semester}
                                                onChange={(e) => setSemester(e.target.value)}
                                                className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-white focus:border-primary-500 focus:outline-none appearance-none cursor-pointer"
                                                style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E\")", backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.75rem center', backgroundSize: '1.25rem' }}
                                            >
                                                <option value="" className="bg-surface-900">Select Semester</option>
                                                {SEMESTERS.map(s => (
                                                    <option key={s} value={s} className="bg-surface-900">Semester {s}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Order Summary */}
                            <div className="p-6 rounded-2xl bg-gradient-to-br from-primary-600/10 to-purple-600/10 border border-primary-500/20">
                                <h3 className="text-base font-semibold text-white mb-4">Order Summary</h3>
                                <div className="space-y-3 text-sm">
                                    {prices.map(p => (
                                        <div key={p.id} className="flex justify-between text-surface-200/60">
                                            <span className="truncate max-w-[240px]">{p.name}</span>
                                            <span className="text-white font-medium ml-2">₹{p.price?.total || 0}</span>
                                        </div>
                                    ))}
                                    {globalUrgent && (
                                        <div className="flex justify-between text-warning-400">
                                            <span>⚡ Urgent surcharge (included)</span>
                                        </div>
                                    )}
                                    <div className="border-t border-white/10 pt-3 flex justify-between">
                                        <span className="text-white font-semibold text-lg">Total ({files.length} file{files.length !== 1 ? 's' : ''})</span>
                                        <span className="text-2xl font-bold gradient-text">₹{grandTotal}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Navigation */}
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setStep(2)}
                                    className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-medium hover:bg-white/10 transition-all"
                                >
                                    Back
                                </button>
                                <button
                                    onClick={handleCreateOrder}
                                    disabled={loading}
                                    className="btn-premium flex-1 py-3.5 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {loading ? (
                                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    ) : (
                                        <>Continue to Payment</>
                                    )}
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {/* ═══════════════════ Step 4: Payment ═══════════════════ */}
                    {step === 4 && (
                        <motion.div
                            key="step4"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-5"
                        >
                            {/* QR Code Card */}
                            <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06] flex flex-col items-center text-center">
                                <p className="text-surface-200/50 text-sm mb-1">Scan & Pay</p>
                                <p className="text-3xl font-bold text-white mb-5">₹{currentOrder?.total_price}</p>

                                <div className="p-3 bg-white rounded-2xl shadow-xl shadow-black/30 mb-4">
                                    <img
                                        src="/upi-qr.png"
                                        alt="UPI QR Code"
                                        className="w-52 h-52 object-contain"
                                        onError={(e) => {
                                            e.target.style.display = 'none';
                                            e.target.nextSibling.style.display = 'flex';
                                        }}
                                    />
                                    <div style={{ display: 'none' }} className="w-52 h-52 flex flex-col items-center justify-center bg-gray-100 rounded-xl text-gray-500 text-sm">
                                        <HiOutlineQrCode className="w-16 h-16 mb-2 text-gray-400" />
                                        <span>Place your QR image at</span>
                                        <code className="text-xs mt-1 bg-gray-200 px-2 py-0.5 rounded">frontend/public/upi-qr.png</code>
                                    </div>
                                </div>

                                <p className="text-surface-200/40 text-xs">
                                    Open GPay / PhonePe / Paytm → Scan QR → Pay ₹{currentOrder?.total_price}
                                </p>
                            </div>

                            {/* Payment Proof Card */}
                            <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06] space-y-5">
                                <h3 className="text-base font-semibold text-white">Submit Payment Proof</h3>
                                <p className="text-surface-200/40 text-sm -mt-2">
                                    After paying, enter your Transaction ID <span className="text-white/50">or</span> upload a screenshot. Either one is enough.
                                </p>

                                <div>
                                    <label className="text-sm font-medium text-surface-200/70 block mb-2">
                                        Transaction ID / UTR Number
                                    </label>
                                    <input
                                        type="text"
                                        value={transactionId}
                                        onChange={(e) => setTransactionId(e.target.value)}
                                        placeholder="e.g. 304512345678"
                                        className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none transition-colors"
                                    />
                                </div>

                                <div className="flex items-center gap-3">
                                    <div className="flex-1 h-px bg-white/10"></div>
                                    <span className="text-surface-200/30 text-xs">OR</span>
                                    <div className="flex-1 h-px bg-white/10"></div>
                                </div>

                                <div>
                                    <label className="text-sm font-medium text-surface-200/70 block mb-2">
                                        Payment Screenshot
                                    </label>
                                    <label className={`flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed cursor-pointer transition-all ${screenshotPreview
                                        ? 'border-accent-500/40 bg-accent-500/5'
                                        : 'border-white/10 bg-white/[0.02] hover:border-primary-500/40 hover:bg-primary-500/5'
                                        }`}>
                                        {screenshotPreview ? (
                                            <div className="relative w-full">
                                                <img
                                                    src={screenshotPreview}
                                                    alt="Payment screenshot preview"
                                                    className="w-full max-h-48 object-contain rounded-xl p-2"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.preventDefault(); setScreenshotFile(null); setScreenshotPreview(null); }}
                                                    className="absolute top-2 right-2 p-1 rounded-full bg-black/50 text-white hover:bg-black/70 transition"
                                                >
                                                    <HiOutlineXMark className="w-4 h-4" />
                                                </button>
                                                <p className="text-xs text-accent-400 text-center pb-2">✓ Screenshot added</p>
                                            </div>
                                        ) : (
                                            <div className="py-8 flex flex-col items-center gap-2">
                                                <HiOutlineCloudArrowUp className="w-8 h-8 text-surface-200/30" />
                                                <span className="text-sm text-surface-200/50">Click to upload screenshot</span>
                                                <span className="text-xs text-surface-200/30">JPG, PNG or WebP · Max 5MB</span>
                                            </div>
                                        )}
                                        <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={handleScreenshotChange}
                                            className="hidden"
                                        />
                                    </label>
                                </div>

                                <button
                                    onClick={handlePaymentSubmit}
                                    disabled={loading || (!transactionId.trim() && !screenshotFile)}
                                    className="btn-premium w-full py-4 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {loading ? (
                                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    ) : (
                                        <>
                                            <HiOutlineQrCode className="w-5 h-5" />
                                            Submit Payment & Place Order
                                        </>
                                    )}
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* ═══════ Sticky Total Cart Bar (visible in Step 2 & 3) ═══════ */}
                {(step === 2 || step === 3) && files.length > 0 && (
                    <motion.div
                        initial={{ y: 40, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        className="fixed bottom-0 left-0 right-0 z-50 glass border-t border-white/10"
                    >
                        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
                            <div>
                                <p className="text-surface-200/50 text-xs">{files.length} file{files.length !== 1 ? 's' : ''} in cart</p>
                                <p className="text-white font-bold text-lg">₹{grandTotal}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                {globalUrgent && (
                                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-500/10 text-warning-400 text-xs font-medium">
                                        <HiOutlineBolt className="w-3 h-3" />Urgent
                                    </span>
                                )}
                                {globalBinding && (
                                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-500/10 text-primary-300 text-xs font-medium">
                                        <HiOutlineBookOpen className="w-3 h-3" />Binding
                                    </span>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </div>
        </div>
    );
};

export default Upload;
