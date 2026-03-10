import { useState, useCallback, useEffect } from 'react';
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
} from 'react-icons/hi2';
import { createOrder, submitPayment, getUpiInfo, getPublicPricing } from '../services/api';

const Upload = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [pageCount, setPageCount] = useState(null);
    const [loading, setLoading] = useState(false);
    const [step, setStep] = useState(1); // 1: upload, 2: options, 3: info, 4: payment

    // Payment state
    const [currentOrder, setCurrentOrder] = useState(null);
    const [transactionId, setTransactionId] = useState('');
    const [screenshotFile, setScreenshotFile] = useState(null);
    const [screenshotPreview, setScreenshotPreview] = useState(null);
    const [upiId, setUpiId] = useState('smartprint@upi'); // Default fallback

    // Live pricing config (fetched from backend — matches what order will actually cost)
    const DEFAULT_PRICING = { bw_single: 2, bw_double: 3, color_single: 5, color_double: 8, binding_cost: 30, urgent_multiplier: 1.5 };
    const [pricingCfg, setPricingCfg] = useState(DEFAULT_PRICING);

    useEffect(() => {
        // Fetch UPI info
        const fetchUpi = async () => {
            try {
                const res = await getUpiInfo();
                if (res.data?.upiId) setUpiId(res.data.upiId);
            } catch (err) {
                console.error('Failed to fetch UPI info:', err);
            }
        };
        // Fetch live pricing config
        const fetchPricing = async () => {
            try {
                const res = await getPublicPricing();
                if (res.data) setPricingCfg({ ...DEFAULT_PRICING, ...res.data });
            } catch (err) {
                console.warn('Using default pricing (could not fetch live config):', err.message);
            }
        };
        fetchUpi();
        fetchPricing();
    }, []);

    // Print options
    const [printType, setPrintType] = useState('bw');
    const [sided, setSided] = useState('single');
    const [copies, setCopies] = useState(1);
    const [pageRange, setPageRange] = useState('all');
    const [binding, setBinding] = useState(false);
    const [urgent, setUrgent] = useState(false);

    // Student info
    const [studentName, setStudentName] = useState('');
    const [studentEmail, setStudentEmail] = useState('');
    const [studentPhone, setStudentPhone] = useState('');

    // Price calculation
    const calculateLocalPrice = useCallback(() => {
        if (!pageCount) return null;

        let pagesToPrint = pageCount;
        if (pageRange && pageRange !== 'all') {
            const pages = new Set();
            pageRange.split(',').forEach((range) => {
                const trimmed = range.trim();
                if (trimmed.includes('-')) {
                    const [start, end] = trimmed.split('-').map(Number);
                    for (let i = Math.max(1, start); i <= Math.min(pageCount, end); i++) {
                        pages.add(i);
                    }
                } else {
                    const p = parseInt(trimmed);
                    if (p >= 1 && p <= pageCount) pages.add(p);
                }
            });
            pagesToPrint = pages.size || pageCount;
        }

        // Use live pricing config from server
        const pricePerPage = printType === 'color'
            ? (sided === 'double' ? pricingCfg.color_double : pricingCfg.color_single)
            : (sided === 'double' ? pricingCfg.bw_double : pricingCfg.bw_single);

        const sheets = sided === 'double' ? Math.ceil(pagesToPrint / 2) : pagesToPrint;
        const base = sheets * pricePerPage * copies;
        const bindCost = binding ? pricingCfg.binding_cost * copies : 0;
        const subtotal = base + bindCost;
        const urgentCharge = urgent ? Math.round(subtotal * (pricingCfg.urgent_multiplier - 1)) : 0;
        const total = subtotal + urgentCharge;

        return { pagesToPrint, pricePerPage, base, bindCost, urgentCharge, total };
    }, [pageCount, printType, sided, copies, pageRange, binding, urgent, pricingCfg]);

    const price = calculateLocalPrice();

    const onDrop = useCallback((acceptedFiles, rejectedFiles) => {
        // Handle size rejections (the only reliable rejection we keep)
        if (rejectedFiles.length > 0) {
            const error = rejectedFiles[0].errors[0];
            if (error.code === 'file-too-large') {
                toast.error('File size exceeds 20MB limit');
            } else {
                // Ignore MIME-type rejections — we validate extension below
            }
        }

        // Pick from accepted OR rejected (in case OS sent wrong MIME type)
        const allFiles = [
            ...acceptedFiles,
            ...rejectedFiles.filter(r => r.errors.every(e => e.code !== 'file-too-large')).map(r => r.file),
        ];

        if (allFiles.length === 0) return;

        const selectedFile = allFiles[0];

        // Validate by file extension — much more reliable than MIME type on Windows
        const ext = selectedFile.name.split('.').pop().toLowerCase();
        if (ext !== 'pdf') {
            toast.error('Only PDF files are allowed. Please select a .pdf file.');
            return;
        }

        // Check size manually for files that bypassed dropzone size check
        if (selectedFile.size > 20 * 1024 * 1024) {
            toast.error('File size exceeds 20MB limit');
            return;
        }

        setFile(selectedFile);

        // Try to detect page count client-side
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const typedArray = new Uint8Array(e.target.result);
                // Simple page count detection from PDF content
                const text = new TextDecoder('latin1').decode(typedArray);
                const matches = text.match(/\/Type[\s]*\/Page[^s]/g);
                const count = matches ? matches.length : 1;
                setPageCount(count);
            } catch {
                setPageCount(1);
            }
        };
        reader.readAsArrayBuffer(selectedFile);
        toast.success('PDF uploaded successfully!');
    }, []);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        // No MIME-type accept filter — extension is validated inside onDrop
        // because Windows often reports PDFs as application/octet-stream
        maxSize: 20 * 1024 * 1024,
        multiple: false,
    });

    const removeFile = () => {
        setFile(null);
        setPageCount(null);
        setStep(1);
    };

    const handleCreateOrder = async () => {
        if (!studentName || !studentEmail || !studentPhone) {
            toast.error('Please fill in all your details');
            return;
        }

        setLoading(true);
        try {
            const formData = new FormData();
            formData.append('pdf', file);
            formData.append('studentName', studentName);
            formData.append('studentEmail', studentEmail);
            formData.append('studentPhone', studentPhone);
            formData.append('printType', printType);
            formData.append('sided', sided);
            formData.append('copies', copies);
            formData.append('pageRange', pageRange);
            formData.append('binding', binding);
            formData.append('urgent', urgent);

            const orderResult = await createOrder(formData);
            const order = orderResult.data.order;

            // Standardize Order ID (Supabase returns snake_case)
            const standardizedOrder = {
                ...order,
                orderId: order.order_id || order.orderId
            };

            setCurrentOrder(standardizedOrder);
            setStep(4); // Move to Payment Step
            toast.success('Order created! Please complete payment.');

        } catch (error) {
            const msg = error.response?.data?.message || 'Failed to create order';
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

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
                    <p className="mt-3 text-surface-200/50">Upload your PDF document and configure print options</p>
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
                                    else if (s.num === 2 && file) setStep(2);
                                    else if (s.num === 3 && file) setStep(3);
                                    else if (s.num === 4 && file && currentOrder) setStep(4);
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
                    {/* Step 1: Upload */}
                    {step === 1 && (
                        <motion.div
                            key="step1"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                        >
                            {!file ? (
                                <div
                                    {...getRootProps()}
                                    className={`border-2 border-dashed rounded-3xl p-12 text-center cursor-pointer transition-all duration-300 ${isDragActive
                                        ? 'border-primary-500 bg-primary-500/10'
                                        : 'border-white/10 hover:border-primary-500/50 bg-white/[0.02]'
                                        }`}
                                >
                                    <input {...getInputProps()} />
                                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500/20 to-purple-500/20 flex items-center justify-center mx-auto mb-6">
                                        <HiOutlineCloudArrowUp className="w-10 h-10 text-primary-400 animate-float" />
                                    </div>
                                    <h3 className="text-xl font-semibold text-white mb-2">
                                        {isDragActive ? 'Drop your PDF here' : 'Upload your PDF'}
                                    </h3>
                                    <p className="text-surface-200/40 text-sm">
                                        Drag & drop your PDF file here, or click to browse
                                    </p>
                                    <p className="text-surface-200/30 text-xs mt-3">
                                        Maximum file size: 20MB • PDF only
                                    </p>
                                </div>
                            ) : (
                                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                    <div className="flex items-center gap-4">
                                        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-red-500/20 to-orange-500/20 flex items-center justify-center flex-shrink-0">
                                            <HiOutlineDocumentText className="w-7 h-7 text-red-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-white font-medium truncate">{file.name}</p>
                                            <div className="flex items-center gap-3 mt-1 text-sm text-surface-200/40">
                                                <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                                                {pageCount && (
                                                    <span className="px-2 py-0.5 rounded-full bg-primary-500/10 text-primary-300 text-xs">
                                                        {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <button
                                            onClick={removeFile}
                                            className="p-2 rounded-xl hover:bg-white/5 text-surface-200/40 hover:text-red-400 transition-all"
                                        >
                                            <HiOutlineXMark className="w-5 h-5" />
                                        </button>
                                    </div>

                                    <button
                                        onClick={() => setStep(2)}
                                        className="btn-premium w-full mt-6 py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2"
                                    >
                                        Continue to Options
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                        </svg>
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    )}

                    {/* Step 2: Print Options */}
                    {step === 2 && (
                        <motion.div
                            key="step2"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-6"
                        >
                            {/* Print Type */}
                            <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                <div className="flex items-center gap-3 mb-4">
                                    <HiOutlineSwatch className="w-5 h-5 text-primary-400" />
                                    <h3 className="text-base font-semibold text-white">Print Type</h3>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    {[
                                        { value: 'bw', label: 'Black & White', desc: 'From ₹2/page', icon: '🖤' },
                                        { value: 'color', label: 'Color', desc: 'From ₹5/page', icon: '🌈' },
                                    ].map((option) => (
                                        <button
                                            key={option.value}
                                            onClick={() => setPrintType(option.value)}
                                            className={`p-4 rounded-xl border text-left transition-all duration-300 ${printType === option.value
                                                ? 'border-primary-500 bg-primary-500/10 shadow-lg shadow-primary-500/10'
                                                : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                                                }`}
                                        >
                                            <span className="text-2xl">{option.icon}</span>
                                            <p className="text-white font-medium mt-2">{option.label}</p>
                                            <p className="text-surface-200/40 text-xs mt-1">{option.desc}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Sided */}
                            <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                <div className="flex items-center gap-3 mb-4">
                                    <HiOutlineSquare2Stack className="w-5 h-5 text-primary-400" />
                                    <h3 className="text-base font-semibold text-white">Sides</h3>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    {[
                                        { value: 'single', label: 'Single Sided', desc: 'Print on one side' },
                                        { value: 'double', label: 'Double Sided', desc: 'Print on both sides' },
                                    ].map((option) => (
                                        <button
                                            key={option.value}
                                            onClick={() => setSided(option.value)}
                                            className={`p-4 rounded-xl border text-left transition-all duration-300 ${sided === option.value
                                                ? 'border-primary-500 bg-primary-500/10 shadow-lg shadow-primary-500/10'
                                                : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                                                }`}
                                        >
                                            <p className="text-white font-medium">{option.label}</p>
                                            <p className="text-surface-200/40 text-xs mt-1">{option.desc}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Copies & Page Range */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                    <label className="text-sm font-semibold text-white block mb-3">Number of Copies</label>
                                    <div className="flex items-center gap-3">
                                        <button
                                            onClick={() => setCopies(Math.max(1, copies - 1))}
                                            className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all flex items-center justify-center text-lg font-bold"
                                        >
                                            −
                                        </button>
                                        <input
                                            type="number"
                                            value={copies}
                                            onChange={(e) => setCopies(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                                            className="w-20 text-center py-2 rounded-xl bg-white/5 border border-white/10 text-white text-lg font-semibold focus:border-primary-500 focus:outline-none"
                                        />
                                        <button
                                            onClick={() => setCopies(Math.min(100, copies + 1))}
                                            className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all flex items-center justify-center text-lg font-bold"
                                        >
                                            +
                                        </button>
                                    </div>
                                </div>

                                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
                                    <label className="text-sm font-semibold text-white block mb-3">Page Range</label>
                                    <input
                                        type="text"
                                        value={pageRange}
                                        onChange={(e) => setPageRange(e.target.value)}
                                        placeholder="e.g., 1-5, 8, 10-15"
                                        className="w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none text-sm"
                                    />
                                    <p className="text-surface-200/30 text-xs mt-2">Use "all" for all pages</p>
                                </div>
                            </div>

                            {/* Binding & Urgent */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <button
                                    onClick={() => setBinding(!binding)}
                                    className={`p-6 rounded-2xl border text-left transition-all duration-300 ${binding
                                        ? 'border-primary-500 bg-primary-500/10'
                                        : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.04]'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <HiOutlineBookOpen className={`w-6 h-6 ${binding ? 'text-primary-400' : 'text-surface-200/40'}`} />
                                        <div>
                                            <p className="text-white font-medium">Binding</p>
                                            <p className="text-surface-200/40 text-xs mt-0.5">₹30 per copy</p>
                                        </div>
                                        <div className={`ml-auto w-12 h-7 rounded-full transition-all ${binding ? 'bg-primary-500' : 'bg-white/10'}`}>
                                            <div className={`w-5 h-5 rounded-full bg-white mt-1 transition-all duration-300 ${binding ? 'ml-6' : 'ml-1'}`}></div>
                                        </div>
                                    </div>
                                </button>

                                <button
                                    onClick={() => setUrgent(!urgent)}
                                    className={`p-6 rounded-2xl border text-left transition-all duration-300 ${urgent
                                        ? 'border-warning-500 bg-warning-500/10'
                                        : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.04]'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <HiOutlineBolt className={`w-6 h-6 ${urgent ? 'text-warning-400' : 'text-surface-200/40'}`} />
                                        <div>
                                            <p className="text-white font-medium">Urgent Print</p>
                                            <p className="text-surface-200/40 text-xs mt-0.5">1.5x charge, priority queue</p>
                                        </div>
                                        <div className={`ml-auto w-12 h-7 rounded-full transition-all ${urgent ? 'bg-warning-500' : 'bg-white/10'}`}>
                                            <div className={`w-5 h-5 rounded-full bg-white mt-1 transition-all duration-300 ${urgent ? 'ml-6' : 'ml-1'}`}></div>
                                        </div>
                                    </div>
                                </button>
                            </div>

                            {/* Price Summary */}
                            {price && (
                                <div className="p-6 rounded-2xl bg-gradient-to-br from-primary-600/10 to-purple-600/10 border border-primary-500/20">
                                    <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                                        <span className="text-lg">💰</span> Price Breakdown
                                    </h3>
                                    <div className="space-y-2 text-sm">
                                        <div className="flex justify-between text-surface-200/60">
                                            <span>{price.pagesToPrint} pages × ₹{price.pricePerPage} × {copies} copies</span>
                                            <span className="text-white">₹{price.base}</span>
                                        </div>
                                        {price.bindCost > 0 && (
                                            <div className="flex justify-between text-surface-200/60">
                                                <span>Binding ({copies} copies)</span>
                                                <span className="text-white">₹{price.bindCost}</span>
                                            </div>
                                        )}
                                        {price.urgentCharge > 0 && (
                                            <div className="flex justify-between text-warning-400">
                                                <span>⚡ Urgent surcharge</span>
                                                <span>₹{price.urgentCharge}</span>
                                            </div>
                                        )}
                                        <div className="border-t border-white/10 pt-2 mt-3 flex justify-between">
                                            <span className="text-white font-semibold text-lg">Total</span>
                                            <span className="text-2xl font-bold gradient-text">₹{price.total}</span>
                                        </div>
                                    </div>
                                </div>
                            )}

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
                                    Continue to Payment
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                    </svg>
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {/* Step 3: Student Info & Payment */}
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
                                        <label className="text-sm text-surface-200/60 block mb-2">Phone Number</label>
                                        <input
                                            type="tel"
                                            value={studentPhone}
                                            onChange={(e) => setStudentPhone(e.target.value)}
                                            placeholder="+91 9876543210"
                                            className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder-surface-200/30 focus:border-primary-500 focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Order Summary */}
                            <div className="p-6 rounded-2xl bg-gradient-to-br from-primary-600/10 to-purple-600/10 border border-primary-500/20">
                                <h3 className="text-base font-semibold text-white mb-4">Order Summary</h3>
                                <div className="space-y-3 text-sm">
                                    <div className="flex justify-between text-surface-200/60">
                                        <span>File</span>
                                        <span className="text-white truncate max-w-[200px]">{file?.name}</span>
                                    </div>
                                    <div className="flex justify-between text-surface-200/60">
                                        <span>Pages</span>
                                        <span className="text-white">{pageCount}</span>
                                    </div>
                                    <div className="flex justify-between text-surface-200/60">
                                        <span>Type</span>
                                        <span className="text-white">{printType === 'bw' ? 'Black & White' : 'Color'}, {sided === 'single' ? 'Single' : 'Double'} sided</span>
                                    </div>
                                    <div className="flex justify-between text-surface-200/60">
                                        <span>Copies</span>
                                        <span className="text-white">{copies}</span>
                                    </div>
                                    {binding && (
                                        <div className="flex justify-between text-surface-200/60">
                                            <span>Binding</span>
                                            <span className="text-accent-400">✓ Yes</span>
                                        </div>
                                    )}
                                    {urgent && (
                                        <div className="flex justify-between text-warning-400">
                                            <span>⚡ Urgent</span>
                                            <span>Yes</span>
                                        </div>
                                    )}
                                    <div className="border-t border-white/10 pt-3 flex justify-between">
                                        <span className="text-white font-semibold text-lg">Total</span>
                                        <span className="text-2xl font-bold gradient-text">₹{price?.total || 0}</span>
                                    </div>
                                </div>
                            </div>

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
                                        <>
                                            Continue to Payment
                                        </>
                                    )}
                                </button>
                            </div>
                        </motion.div>
                    )}
                    {/* Step 4: Payment */}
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

                                {/* Static QR Image — replace /upi-qr.png with your actual QR */}
                                <div className="p-3 bg-white rounded-2xl shadow-xl shadow-black/30 mb-4">
                                    <img
                                        src="/upi-qr.png"
                                        alt="UPI QR Code"
                                        className="w-52 h-52 object-contain"
                                        onError={(e) => {
                                            // Fallback if image not found
                                            e.target.style.display = 'none';
                                            e.target.nextSibling.style.display = 'flex';
                                        }}
                                    />
                                    {/* Fallback placeholder */}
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

                                {/* Transaction ID */}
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

                                {/* Divider */}
                                <div className="flex items-center gap-3">
                                    <div className="flex-1 h-px bg-white/10"></div>
                                    <span className="text-surface-200/30 text-xs">OR</span>
                                    <div className="flex-1 h-px bg-white/10"></div>
                                </div>

                                {/* Screenshot Upload */}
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

                                {/* Submit */}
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
            </div>
        </div>
    );
};

export default Upload;
