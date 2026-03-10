-- =========================================
-- SmartPrint Supabase Database Schema
-- Run this SQL in your Supabase SQL Editor
-- =========================================

-- 1. Create the orders table
CREATE TABLE IF NOT EXISTS orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id TEXT UNIQUE NOT NULL,
  token_number INTEGER NOT NULL,
  
  -- Student Info
  student_name TEXT NOT NULL,
  student_email TEXT NOT NULL,
  student_phone TEXT NOT NULL,
  
  -- File Info
  file_name TEXT NOT NULL,
  original_file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,          -- Supabase Storage path
  file_size INTEGER NOT NULL,
  total_pages INTEGER DEFAULT 1,
  
  -- Print Options
  print_type TEXT DEFAULT 'bw' CHECK (print_type IN ('bw', 'color')),
  sided TEXT DEFAULT 'single' CHECK (sided IN ('single', 'double')),
  copies INTEGER DEFAULT 1 CHECK (copies >= 1 AND copies <= 100),
  page_range TEXT DEFAULT 'all',
  binding BOOLEAN DEFAULT false,
  urgent BOOLEAN DEFAULT false,
  
  -- Pricing (in rupees)
  price_per_page INTEGER NOT NULL,
  total_price INTEGER NOT NULL,
  
  -- Payment
  payment_status TEXT DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_signature TEXT,
  
  -- Order Status
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'printing', 'ready', 'completed', 'cancelled')),
  
  -- Timestamps
  estimated_ready_time TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create the admins table (stores allowed Google accounts)
CREATE TABLE IF NOT EXISTS admins (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  firebase_uid TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  photo_url TEXT,
  role TEXT DEFAULT 'admin' CHECK (role IN ('admin', 'operator')),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_order_id ON orders(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_student_email ON orders(student_email);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_urgent ON orders(urgent DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admins_firebase_uid ON admins(firebase_uid);
CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);

-- 4. Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Apply updated_at trigger to tables
DROP TRIGGER IF EXISTS update_orders_updated_at ON orders;
CREATE TRIGGER update_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_admins_updated_at ON admins;
CREATE TRIGGER update_admins_updated_at
  BEFORE UPDATE ON admins
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 6. Create a daily token counter function
CREATE OR REPLACE FUNCTION get_next_token_number()
RETURNS INTEGER AS $$
DECLARE
  today_start TIMESTAMPTZ;
  token_count INTEGER;
BEGIN
  today_start := DATE_TRUNC('day', NOW());
  SELECT COUNT(*) + 1 INTO token_count
  FROM orders
  WHERE created_at >= today_start;
  RETURN token_count;
END;
$$ LANGUAGE plpgsql;

-- 7. Create Supabase Storage bucket for PDFs
-- (Run this via Supabase Dashboard or API - storage buckets can't be created via SQL)
-- Go to Supabase Dashboard > Storage > New Bucket
-- Name: "pdfs"
-- Public: false (private bucket)
-- File size limit: 20MB
-- Allowed MIME types: application/pdf

-- 8. Row Level Security (RLS)
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;

-- Allow service role full access (backend uses service role key)
CREATE POLICY "Service role full access on orders" ON orders
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on admins" ON admins
  FOR ALL USING (true) WITH CHECK (true);

-- 9. Insert a default admin (update with your Google account email)
-- INSERT INTO admins (firebase_uid, name, email, role)
-- VALUES ('your-firebase-uid', 'Admin Name', 'your-email@gmail.com', 'admin');

COMMENT ON TABLE orders IS 'SmartPrint print orders with full lifecycle tracking';
COMMENT ON TABLE admins IS 'Authorized admin users (Firebase Google Auth)';

-- =========================================
-- MIGRATION: Manual UPI Payment Support
-- Run these ALTER statements in Supabase SQL Editor
-- if you already have the orders table created
-- =========================================

-- Add transaction ID column (stores UTR/reference number)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS transaction_id TEXT;

-- Add payment screenshot URL column
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_screenshot_url TEXT;

-- Update payment_status CHECK to include 'submitted'
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('pending', 'submitted', 'paid', 'failed', 'refunded'));

-- Update order status CHECK to include payment workflow statuses
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'payment_submitted', 'payment_rejected', 'paid', 'printing', 'ready', 'completed', 'cancelled'));


-- =========================================
-- MIGRATION: Admin-editable Pricing Config
-- =========================================

CREATE TABLE IF NOT EXISTS pricing_config (
  id int PRIMARY KEY DEFAULT 1,             -- always a single row
  bw_single numeric NOT NULL DEFAULT 2,     -- ₹ per page
  bw_double numeric NOT NULL DEFAULT 3,     -- ₹ per sheet (2 pages)
  color_single numeric NOT NULL DEFAULT 5,  -- ₹ per page
  color_double numeric NOT NULL DEFAULT 8,  -- ₹ per sheet
  binding_cost numeric NOT NULL DEFAULT 30, -- ₹ per copy
  urgent_multiplier numeric NOT NULL DEFAULT 1.5,  -- 1.5 = +50% surcharge
  updated_at timestamptz
);

-- Seed the default row
INSERT INTO pricing_config (id, bw_single, bw_double, color_single, color_double, binding_cost, urgent_multiplier)
VALUES (1, 2, 3, 5, 8, 30, 1.5)
ON CONFLICT (id) DO NOTHING;


-- =========================================
-- MIGRATION: Multi-File Orders & Student Metadata
-- Run these SQL statements in Supabase SQL Editor
-- =========================================

-- 1. Add branch and semester columns to orders table
ALTER TABLE orders ADD COLUMN IF NOT EXISTS branch TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS semester INTEGER CHECK (semester >= 1 AND semester <= 8);

-- 2. Create order_items table (one row per file in an order)
CREATE TABLE IF NOT EXISTS order_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,

  -- File Info
  file_name TEXT NOT NULL,
  original_file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'pdf' CHECK (file_type IN ('pdf', 'ppt', 'pptx', 'image')),
  total_pages INTEGER DEFAULT 1,

  -- Per-file Print Options
  print_type TEXT DEFAULT 'bw' CHECK (print_type IN ('bw', 'color')),
  sided TEXT DEFAULT 'single' CHECK (sided IN ('single', 'double')),
  copies INTEGER DEFAULT 1 CHECK (copies >= 1 AND copies <= 100),
  page_range TEXT DEFAULT 'all',
  binding BOOLEAN DEFAULT false,

  -- Per-file Price
  price_per_page NUMERIC NOT NULL DEFAULT 0,
  item_price NUMERIC NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes for order_items
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

-- 4. RLS for order_items
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on order_items" ON order_items
  FOR ALL USING (true) WITH CHECK (true);

COMMENT ON TABLE order_items IS 'Individual file items within a multi-file print order';

-- 5. Enable Realtime for orders table and allow anon read
ALTER PUBLICATION supabase_realtime ADD TABLE orders;

-- Allow anon to read orders (needed for Realtime tracking on the frontend)
CREATE POLICY "Anon can view orders for tracking" ON orders
  FOR SELECT TO anon USING (true);

