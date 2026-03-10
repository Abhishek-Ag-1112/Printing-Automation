const supabase = require('../config/supabase');
const { deleteFromSupabase } = require('./storageService');
const fs = require('fs');
const path = require('path');

/**
 * Delete uploaded files older than 24 hours for completed/cancelled orders
 */
const cleanupOldFiles = async () => {
    try {
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        // Find completed/cancelled orders older than 24 hours
        const { data: oldOrders, error } = await supabase
            .from('orders')
            .select('order_id, file_path, original_file_name')
            .in('status', ['completed', 'cancelled'])
            .lt('created_at', twentyFourHoursAgo)
            .not('file_path', 'is', null);

        if (error) {
            console.error('Cleanup query error:', error);
            return;
        }

        let deletedCount = 0;

        for (const order of (oldOrders || [])) {
            if (order.file_path) {
                await deleteFromSupabase(order.file_path);

                // Clear file_path in database
                await supabase
                    .from('orders')
                    .update({ file_path: '' })
                    .eq('order_id', order.order_id);

                deletedCount++;
                console.log(`🗑️ Cleaned up: ${order.original_file_name} (Order: ${order.order_id})`);
            }
        }

        // Clean up local temp files
        const tempDir = path.join(__dirname, '..', 'temp_uploads');
        if (fs.existsSync(tempDir)) {
            const files = fs.readdirSync(tempDir);
            for (const file of files) {
                const filePath = path.join(tempDir, file);
                const stat = fs.statSync(filePath);
                const fileAge = Date.now() - stat.mtime.getTime();

                // Delete temp files older than 1 hour
                if (fileAge > 60 * 60 * 1000) {
                    fs.unlinkSync(filePath);
                    deletedCount++;
                    console.log(`🗑️ Cleaned temp file: ${file}`);
                }
            }
        }

        if (deletedCount > 0) {
            console.log(`🧹 Cleanup complete: ${deletedCount} files deleted`);
        }
    } catch (error) {
        console.error('❌ File cleanup error:', error.message);
    }
};

module.exports = { cleanupOldFiles };
