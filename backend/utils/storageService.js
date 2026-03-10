const supabase = require('../config/supabase');
const fs = require('fs');
const path = require('path');

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'pdfs';

/**
 * Upload a file to Supabase Storage
 * @param {string} localPath - Local file path
 * @param {string} fileName - Storage file name
 * @param {string} [contentType='application/pdf'] - MIME type of the file
 * @returns {Promise<string>} Storage path
 */
const uploadToSupabase = async (localPath, fileName, contentType = 'application/pdf') => {
    try {
        const fileBuffer = fs.readFileSync(localPath);

        // Organize by date folders
        const date = new Date().toISOString().slice(0, 10);
        const storagePath = `${date}/${fileName}`;

        const { data, error } = await supabase.storage
            .from(BUCKET)
            .upload(storagePath, fileBuffer, {
                contentType,
                upsert: false,
            });

        if (error) {
            console.error('Supabase Storage upload error:', error);
            throw new Error(`Failed to upload file: ${error.message}`);
        }

        console.log(`✅ File uploaded to Supabase: ${storagePath}`);
        return storagePath;
    } catch (error) {
        console.error('❌ Storage upload error:', error.message);
        throw error;
    }
};

/**
 * Download a file from Supabase Storage to a temp directory
 * @param {string} storagePath - Path in Supabase Storage
 * @returns {Promise<string>} Local temp file path
 */
const downloadFromSupabase = async (storagePath) => {
    try {
        const { data, error } = await supabase.storage
            .from(BUCKET)
            .download(storagePath);

        if (error) {
            throw new Error(`Failed to download file: ${error.message}`);
        }

        // Save to temp directory
        const tempDir = path.join(__dirname, '..', 'temp_uploads');
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }

        const tempPath = path.join(tempDir, `download-${Date.now()}.pdf`);
        const buffer = Buffer.from(await data.arrayBuffer());
        fs.writeFileSync(tempPath, buffer);

        console.log(`✅ File downloaded from Supabase: ${storagePath} → ${tempPath}`);
        return tempPath;
    } catch (error) {
        console.error('❌ Storage download error:', error.message);
        throw error;
    }
};

/**
 * Delete a file from Supabase Storage
 * @param {string} storagePath - Path in Supabase Storage
 */
const deleteFromSupabase = async (storagePath) => {
    try {
        const { error } = await supabase.storage
            .from(BUCKET)
            .remove([storagePath]);

        if (error) {
            console.warn('Supabase Storage delete warning:', error.message);
        } else {
            console.log(`🗑️ File deleted from Supabase: ${storagePath}`);
        }
    } catch (error) {
        console.warn('Storage delete error:', error.message);
    }
};

/**
 * Get a signed URL for a file (temporary access)
 * @param {string} storagePath - Path in Supabase Storage
 * @param {number} expiresIn - Seconds until URL expires (default 1 hour)
 * @returns {Promise<string>} Signed URL
 */
const getSignedUrl = async (storagePath, expiresIn = 3600) => {
    try {
        const { data, error } = await supabase.storage
            .from(BUCKET)
            .createSignedUrl(storagePath, expiresIn);

        if (error) throw error;
        return data.signedUrl;
    } catch (error) {
        console.error('❌ Signed URL error:', error.message);
        throw error;
    }
};

/**
 * Upload any file to Supabase Storage with a custom content type
 * @param {string} localPath - Local file path
 * @param {string} storagePath - Full storage path (e.g. "screenshots/2024-01-01/file.jpg")
 * @param {string} contentType - MIME type of the file
 * @returns {Promise<string>} Storage path
 */
const uploadFileToSupabase = async (localPath, storagePath, contentType) => {
    try {
        const fileBuffer = fs.readFileSync(localPath);

        const { data, error } = await supabase.storage
            .from(BUCKET)
            .upload(storagePath, fileBuffer, {
                contentType,
                upsert: false,
            });

        if (error) {
            console.error('Supabase Storage upload error:', error);
            throw new Error(`Failed to upload file: ${error.message}`);
        }

        console.log(`✅ File uploaded to Supabase: ${storagePath}`);
        return storagePath;
    } catch (error) {
        console.error('❌ Storage upload error:', error.message);
        throw error;
    }
};

module.exports = { uploadToSupabase, uploadFileToSupabase, downloadFromSupabase, deleteFromSupabase, getSignedUrl };
