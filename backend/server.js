const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const path = require('path');
const cron = require('node-cron');
const dotenv = require('dotenv');

// Load env vars
dotenv.config();

// Initialize Firebase Admin SDK
require('./config/firebase');

// Initialize Supabase client
require('./config/supabase');

const errorHandler = require('./middleware/errorHandler');
const { cleanupOldFiles } = require('./utils/fileCleanup');

// Route files
const orderRoutes = require('./routes/orderRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Gzip compression — cuts response sizes by ~60-80%
app.use(compression());

// CORS
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true
}));

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Logging
if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
}

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});
app.use('/api/', limiter);

// API Routes
app.use('/api/orders', orderRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'SmartPrint API is running',
        services: {
            database: 'Supabase PostgreSQL',
            storage: 'Supabase Storage',
            auth: 'Firebase Google Auth',
            payment: 'Razorpay',
        },
        timestamp: new Date().toISOString()
    });
});

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, '../frontend/dist')));
    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
    });
}

// Error handler
app.use(errorHandler);

// Schedule file cleanup every hour
cron.schedule('0 * * * *', () => {
    console.log('🧹 Running scheduled file cleanup...');
    cleanupOldFiles();
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, async () => {
    console.log(`
  🖨️  SmartPrint Server
  ==========================================
  🚀 Server running on port ${PORT}
  📁 Environment: ${process.env.NODE_ENV || 'development'}
  🗄️  Database: Supabase PostgreSQL
  📦 Storage: Supabase Storage
  🔐 Auth: Firebase Google Auth
  💳 Payment: Manual UPI
  ⏰ File cleanup: Every hour
  ==========================================
  `);

    // Fix Supabase bucket MIME type restrictions on every startup
    await initStorage();
});

/**
 * Ensure the Supabase Storage bucket exists and accepts the required MIME types.
 * This fixes "mime type not supported" errors caused by restrictive bucket settings.
 */
async function initStorage() {
    try {
        const supabase = require('./config/supabase');
        const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'pdfs';

        const ALLOWED_MIME_TYPES = [
            'application/pdf',
            'application/x-pdf',
            'application/octet-stream',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
        ];

        // Try to update existing bucket settings
        const { error: updateError } = await supabase.storage.updateBucket(BUCKET, {
            public: false,
            allowedMimeTypes: ALLOWED_MIME_TYPES,
            fileSizeLimit: 20971520, // 20MB
        });

        if (updateError) {
            // Bucket might not exist — try creating it
            const { error: createError } = await supabase.storage.createBucket(BUCKET, {
                public: false,
                allowedMimeTypes: ALLOWED_MIME_TYPES,
                fileSizeLimit: 20971520,
            });

            if (createError) {
                console.warn(`⚠️  Storage bucket setup warning: ${createError.message}`);
            } else {
                console.log(`✅ Storage bucket '${BUCKET}' created successfully`);
            }
        } else {
            console.log(`✅ Storage bucket '${BUCKET}' MIME types updated — PDFs & images allowed`);
        }
    } catch (err) {
        console.warn('⚠️  Storage init error (non-fatal):', err.message);
    }
}

module.exports = app;

