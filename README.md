# 🖨️ SmartPrint - Online Print Queue System

A full-stack web application for managing print orders at stationery shops. Students can upload multiple documents (PDFs, PPTs, Images) or capture photos via device camera, configure per-file print options, pay online, and collect prints without waiting in queues. Live status tracking keeps everyone updated in real-time.

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React + Vite + Tailwind CSS |
| **Backend** | Node.js + Express |
| **Database** | Supabase (PostgreSQL) |
| **File Storage** | Supabase Storage |
| **Real-Time** | Supabase Realtime |
| **Authentication** | Firebase Google Auth |
| **Payment** | Razorpay |
| **Printer** | pdf-to-printer (Windows) |

## 📁 Project Structure

```
├── backend/
│   ├── config/
│   │   ├── supabase.js           # Supabase client
│   │   ├── firebase.js           # Firebase Admin SDK
│   │   └── schema.sql            # Database schema (run in Supabase)
│   ├── controllers/
│   │   ├── adminController.js    # Admin dashboard & order management
│   │   ├── authController.js     # Firebase auth verification
│   │   ├── orderController.js    # Order CRUD operations
│   │   └── paymentController.js  # Razorpay payment integration
│   ├── middleware/
│   │   ├── auth.js               # Firebase token verification
│   │   ├── errorHandler.js       # Global error handler
│   │   └── upload.js             # Multer multi-file upload config
│   ├── routes/
│   │   ├── adminRoutes.js        # Protected admin routes
│   │   ├── authRoutes.js         # Auth verification routes
│   │   ├── orderRoutes.js        # Order & tracking routes
│   │   └── paymentRoutes.js      # Payment routes
│   ├── utils/
│   │   ├── fileCleanup.js        # Auto-delete files from Supabase Storage
│   │   ├── pdfUtils.js           # Page count & price calculation
│   │   ├── printerService.js     # PDF to printer integration
│   │   └── storageService.js     # Supabase Storage upload/download
│   ├── server.js                 # Express server entry
│   ├── package.json
│   └── .env
│
├── frontend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── firebase.js       # Firebase client config
│   │   │   └── supabase.js       # Supabase Realtime client
│   │   ├── components/
│   │   │   └── Navbar.jsx
│   │   ├── pages/
│   │   │   ├── Home.jsx          # Landing page
│   │   │   ├── Upload.jsx        # PDF upload & print options
│   │   │   ├── Track.jsx         # Order status tracking
│   │   │   ├── OrderSuccess.jsx  # Order confirmation
│   │   │   ├── AdminLogin.jsx    # Google Sign-In
│   │   │   ├── AdminDashboard.jsx
│   │   │   └── AdminOrders.jsx
│   │   ├── services/
│   │   │   └── api.js            # Axios + Firebase token interceptor
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
└── README.md
```

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18+
- **Supabase** account (free tier works)
- **Firebase** project (free tier)
- **Razorpay** account (test mode)

### 1. Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the schema from `backend/config/schema.sql`
3. Go to **Storage** → Create a new bucket called `pdfs` (private, 20MB limit)
4. Go to **Database** → **Replication** → Enable `supabase_realtime` publication for the `orders` table
5. Copy your **Project URL**, **Anon Key**, and **Service Role Key** from **Settings → API**

### 2. Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Create a new project (or use an existing one)
3. Enable **Authentication** → **Sign-in method** → **Google**
4. Get your **Web app config** (Settings → General → Your apps → Web)
5. Download the **Service Account key** (Settings → Service accounts → Generate new private key)
6. Save the service account JSON as `backend/firebase-service-account.json`

### 3. Backend Setup

```bash
cd backend
npm install
```

Update `backend/.env`:
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
RAZORPAY_KEY_ID=rzp_test_xxx
RAZORPAY_KEY_SECRET=your_secret
```

Start the server:
```bash
npm run dev
```

### 4. Frontend Setup

```bash
cd frontend
npm install
```

Update `frontend/.env` with your Firebase config and Supabase public client config:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=000000000000
VITE_FIREBASE_APP_ID=1:000:web:000
```

Start the dev server:
```bash
npm run dev
```

### 5. First Admin Login

1. Go to `http://localhost:5173/admin/login`
2. Click **Sign in with Google**
3. The **first Google sign-in is automatically registered as admin**
4. Subsequent users must be manually added to the `admins` table in Supabase

## 🔐 Authentication Flow

```
Student → No auth needed (public upload + track)
Admin → Firebase Google Sign-In → Firebase ID Token → Backend verifies → Supabase admin lookup
```

- **Frontend**: Firebase SDK handles Google popup sign-in
- **Backend**: Firebase Admin SDK verifies ID tokens
- **Admin authorization**: Checked against `admins` table in Supabase
- **First sign-in bootstrap**: Auto-registers as admin if no admins exist

## 📡 API Routes

### Orders (Public)
| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/orders` | Create order (multipart PDF) |
| POST | `/api/orders/calculate-price` | Price preview |
| GET | `/api/orders/track/:orderId` | Track order status |
| GET | `/api/orders/:orderId` | Get order details |

### Payment (Public)
| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/payment/key` | Get Razorpay key |
| POST | `/api/payment/create-order` | Create Razorpay order |
| POST | `/api/payment/verify` | Verify payment |

### Admin (Firebase Auth Required)
| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/auth/verify` | Verify Firebase token |
| GET | `/api/auth/me` | Get admin profile |
| GET | `/api/admin/stats` | Dashboard statistics |
| GET | `/api/admin/orders` | List all orders |
| PUT | `/api/admin/orders/:id/status` | Update order status |
| POST | `/api/admin/orders/:id/print` | Send to printer |
| DELETE | `/api/admin/orders/:id` | Delete order |

## 💰 Pricing

| Type | Single Sided | Double Sided |
|------|-------------|-------------|
| B&W | ₹2/page | ₹3/sheet |
| Color | ₹5/page | ₹8/sheet |
| Binding | ₹30/copy | ₹30/copy |
| Urgent | 1.5x total | 1.5x total |

## 📱 Features

### Student
- Drag & drop multi-file upload (PDF, PPT, JPG, PNG, WebP)
- Device camera capture for quick document snapping
- Auto page detection for documents
- Independent per-file configurations (B&W/Color, Sided, Copies, Pages)
- Branch & Semester tracking functionality
- Real-time total cart calculation
- Razorpay payment integration
- Token generator + Order ID
- Live real-time status tracking (no refresh needed)

### Admin
- Google Sign-In authentication
- Revenue dashboard with weekly chart
- Real-time order queue management (instant new order alerts)
- Live status sync across all admin sessions
- One-click print to printer
- Urgent order highlighting
- Order filtering & pagination
