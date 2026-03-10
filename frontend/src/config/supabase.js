import { createClient } from '@supabase/supabase-js';

// Public anon key — safe to expose in the browser.
// These are read from Vite env vars (.env or .env.local).
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let supabase;

if (!supabaseUrl || !supabaseAnonKey) {
    console.warn(
        '⚠️ Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY — Realtime features will be unavailable.'
    );
    // Provide a mock client so the app doesn't crash when calling .channel()
    supabase = {
        channel: () => {
            const mockChannel = {
                on: () => mockChannel,
                subscribe: () => { }
            };
            return mockChannel;
        },
        removeChannel: () => { }
    };
} else {
    supabase = createClient(supabaseUrl, supabaseAnonKey);
}

export default supabase;
