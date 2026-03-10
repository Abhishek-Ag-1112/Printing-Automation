const errorHandler = (err, req, res, next) => {
    let error = { ...err };
    error.message = err.message;

    console.error('❌ Error:', err);

    // Multer file size error
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
            success: false,
            message: 'File size exceeds 20MB limit'
        });
    }

    // Multer file type error (from upload.js or similar)
    if (err.message && (err.message.startsWith('Unsupported file type') || err.message.startsWith('Only PDF files are allowed'))) {
        return res.status(400).json({
            success: false,
            message: 'Unsupported file type. Please upload a supported format (PDF, PPT, JPG, PNG, WebP).'
        });
    }

    // Mongoose duplicate key
    if (err.code === 11000) {
        return res.status(400).json({
            success: false,
            message: 'Duplicate field value entered'
        });
    }

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const messages = Object.values(err.errors).map(val => val.message);
        return res.status(400).json({
            success: false,
            message: messages.join(', ')
        });
    }

    // Mongoose CastError
    if (err.name === 'CastError') {
        return res.status(400).json({
            success: false,
            message: 'Resource not found'
        });
    }

    // In production, sanitize 500 errors to prevent leaking sensitive paths or DB messages
    const isProduction = process.env.NODE_ENV === 'production';
    const statusCode = error.statusCode || 500;

    res.status(statusCode).json({
        success: false,
        message: (isProduction && statusCode === 500) ? 'Internal Server Error' : (error.message || 'Server Error'),
        ...(isProduction ? {} : { stack: err.stack })
    });
};

module.exports = errorHandler;
