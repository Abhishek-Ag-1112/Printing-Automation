const path = require('path');

/**
 * Print a PDF file using the system's default printer
 * Uses pdf-to-printer on Windows
 */
const printPDF = async (filePath, options = {}) => {
    try {
        // Resolve absolute path
        const absolutePath = path.resolve(filePath);

        // Check if file exists
        const fs = require('fs');
        if (!fs.existsSync(absolutePath)) {
            throw new Error(`File not found: ${absolutePath}`);
        }

        // Try to use pdf-to-printer (Windows)
        try {
            const { print } = require('pdf-to-printer');

            const printOptions = {};

            // Add copies
            if (options.copies && options.copies > 1) {
                printOptions.copies = options.copies;
            }

            // Add duplex/double-sided
            if (options.sided === 'double') {
                printOptions.side = 'duplex';
            }

            // Add page range
            if (options.pageRange && options.pageRange !== 'all') {
                printOptions.pages = options.pageRange;
            }

            // Specify printer if provided
            if (options.printer) {
                printOptions.printer = options.printer;
            }

            await print(absolutePath, printOptions);

            console.log(`✅ Print job sent successfully: ${absolutePath}`);
            return { success: true, message: 'Print job sent to printer' };
        } catch (printErr) {
            // If pdf-to-printer fails, try alternative approach
            console.warn('pdf-to-printer failed, trying alternative:', printErr.message);

            // On Windows, try using PowerShell
            const { exec } = require('child_process');
            return new Promise((resolve, reject) => {
                const cmd = `Start-Process -FilePath "${absolutePath}" -Verb Print -PassThru`;
                exec(`powershell -Command "${cmd}"`, (error, stdout, stderr) => {
                    if (error) {
                        console.error('Print error:', error);
                        reject(new Error('Failed to send to printer'));
                    } else {
                        console.log('Print job sent via PowerShell');
                        resolve({ success: true, message: 'Print job sent via system' });
                    }
                });
            });
        }
    } catch (error) {
        console.error('❌ Printer Service Error:', error.message);
        throw error;
    }
};

/**
 * Get list of available printers
 */
const getPrinters = async () => {
    try {
        const { getPrinters: listPrinters } = require('pdf-to-printer');
        return await listPrinters();
    } catch (error) {
        console.warn('Could not list printers:', error.message);
        return [];
    }
};

module.exports = { printPDF, getPrinters };
