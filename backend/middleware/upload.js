const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Temporary local storage before uploading to Supabase
const uploadDir = path.join(__dirname, '..', 'temp_uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `print-${uniqueSuffix}${path.extname(file.originalname)}`);
    }
});

// File filter — validate by extension only (more reliable than MIME type across OS/browsers)
const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx', '.jpg', '.jpeg', '.png', '.webp'];

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(ext)) {
        cb(null, true);
    } else {
        cb(new Error(`Unsupported file type. Allowed: PDF, PPT, JPG, PNG, WebP. Received: ${file.originalname}`), false);
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: parseInt(process.env.MAX_FILE_SIZE) || 20 * 1024 * 1024
    }
});

// Separate multer config for payment screenshots (images only, max 5MB)
const ALLOWED_SCREENSHOT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];

const screenshotFilter = (req, file, cb) => {
    if (ALLOWED_SCREENSHOT_TYPES.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Screenshot must be a JPG, PNG, or WebP image'), false);
    }
};

const uploadScreenshot = multer({
    storage,
    fileFilter: screenshotFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB max for screenshots
});

module.exports = { upload, uploadScreenshot };
