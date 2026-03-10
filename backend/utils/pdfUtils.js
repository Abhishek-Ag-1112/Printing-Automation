const { PDFDocument } = require('pdf-lib');
const fs = require('fs');

/**
 * Get the number of pages in a PDF file
 * @param {string} filePath - Path to the PDF file
 * @returns {Promise<number>} Number of pages
 */
const getPageCount = async (filePath) => {
    try {
        const fileBuffer = fs.readFileSync(filePath);
        const pdfDoc = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
        return pdfDoc.getPageCount();
    } catch (error) {
        console.error('Error reading PDF:', error.message);
        return 1; // Default to 1 page if can't read
    }
};

/**
 * Calculate the number of pages to print based on page range
 * @param {number} totalPages - Total pages in the PDF
 * @param {string} pageRange - Page range string (e.g., "1-5", "1,3,5-8", "all")
 * @returns {number} Number of pages to print
 */
const calculatePrintPages = (totalPages, pageRange) => {
    if (!pageRange || pageRange === 'all') {
        return totalPages;
    }

    const pages = new Set();
    const ranges = pageRange.split(',');

    for (const range of ranges) {
        const trimmed = range.trim();
        if (trimmed.includes('-')) {
            const [start, end] = trimmed.split('-').map(Number);
            for (let i = Math.max(1, start); i <= Math.min(totalPages, end); i++) {
                pages.add(i);
            }
        } else {
            const page = parseInt(trimmed);
            if (page >= 1 && page <= totalPages) {
                pages.add(page);
            }
        }
    }

    return pages.size || totalPages;
};

/**
 * Calculate total price for a print order
 * @param {Object} options - Print options
 * @returns {Object} Price breakdown
 */
const calculatePrice = (options, pricingConfig = null) => {
    const {
        totalPages,
        pageRange,
        printType,
        sided,
        copies,
        binding,
        urgent
    } = options;

    // Use DB config if provided, otherwise fall back to env / hardcoded defaults (all in ₹)
    const cfg = pricingConfig || {
        bw_single: parseInt(process.env.PRICE_BW_SINGLE) || 2,
        bw_double: parseInt(process.env.PRICE_BW_DOUBLE) || 3,
        color_single: parseInt(process.env.PRICE_COLOR_SINGLE) || 5,
        color_double: parseInt(process.env.PRICE_COLOR_DOUBLE) || 8,
        binding_cost: parseInt(process.env.PRICE_BINDING) || 30,
        urgent_multiplier: parseFloat(process.env.PRICE_URGENT_MULTIPLIER) || 1.5,
    };

    // Determine pages to print
    const pagesToPrint = calculatePrintPages(totalPages, pageRange);

    // Price per page in ₹
    let pricePerPage;
    if (printType === 'color') {
        pricePerPage = sided === 'double' ? cfg.color_double : cfg.color_single;
    } else {
        pricePerPage = sided === 'double' ? cfg.bw_double : cfg.bw_single;
    }

    // Sheets needed for double-sided
    let sheetsNeeded = sided === 'double' ? Math.ceil(pagesToPrint / 2) : pagesToPrint;

    // Base price (₹)
    let basePrice = sheetsNeeded * pricePerPage * copies;

    // Binding cost (₹)
    let bindingCost = binding ? cfg.binding_cost * copies : 0;

    // Subtotal
    let subtotal = basePrice + bindingCost;

    // Urgent surcharge
    let urgentCharge = urgent ? Math.round(subtotal * (cfg.urgent_multiplier - 1)) : 0;

    const totalPrice = subtotal + urgentCharge;

    return {
        pagesToPrint,
        sheetsNeeded,
        pricePerPage,
        basePrice,
        bindingCost,
        urgentCharge,
        totalPrice,            // ₹ — saved to DB as total_price
        totalPriceINR: totalPrice.toFixed(2),
    };
};

/**
 * Determine the file type category from its extension
 * @param {string} filename - Original filename
 * @returns {string} 'pdf' | 'ppt' | 'pptx' | 'image'
 */
const getFileType = (filename) => {
    const ext = filename.split('.').pop().toLowerCase();
    if (ext === 'pdf') return 'pdf';
    if (ext === 'ppt') return 'ppt';
    if (ext === 'pptx') return 'pptx';
    return 'image'; // jpg, jpeg, png, webp
};

/**
 * Get page count for any supported file type
 * @param {string} filePath - Path to the file
 * @param {string} filename - Original filename (to detect extension)
 * @returns {Promise<number>} Number of pages
 */
const getFilePageCount = async (filePath, filename) => {
    const fileType = getFileType(filename);
    if (fileType === 'pdf') {
        return getPageCount(filePath);
    }
    // PPT and images default to 1 page
    return 1;
};

/**
 * Get the MIME type for a file based on extension
 * @param {string} filename - Original filename
 * @returns {string} MIME type string
 */
const getMimeType = (filename) => {
    const ext = filename.split('.').pop().toLowerCase();
    const mimeMap = {
        pdf: 'application/pdf',
        ppt: 'application/vnd.ms-powerpoint',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        webp: 'image/webp',
    };
    return mimeMap[ext] || 'application/octet-stream';
};


module.exports = { getPageCount, calculatePrintPages, calculatePrice, getFileType, getFilePageCount, getMimeType };
