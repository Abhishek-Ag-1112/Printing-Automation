import axios from 'axios';
import { auth } from '../config/firebase';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
    baseURL: API_BASE,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Add Firebase auth token to requests
api.interceptors.request.use(async (config) => {
    try {
        const user = auth.currentUser;
        if (user) {
            const token = await user.getIdToken();
            config.headers.Authorization = `Bearer ${token}`;
        }
    } catch (error) {
        console.warn('Failed to get auth token:', error);
    }
    return config;
});

// Response interceptor
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 || error.response?.status === 403) {
            const isAuthRequest = error.config?.url?.includes('/auth/');
            const isOnLoginPage = window.location.pathname === '/admin/login';

            // Only redirect if we're on an admin page (not login) and it's not an auth request
            // This prevents redirect loops during the login/verify flow
            if (window.location.pathname.startsWith('/admin') && !isOnLoginPage && !isAuthRequest) {
                window.location.href = '/admin/login';
            }
        }
        return Promise.reject(error);
    }
);

// Order APIs
export const createOrder = async (formData) => {
    const response = await api.post('/orders', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
};

export const calculatePrice = async (formData) => {
    const response = await api.post('/orders/calculate-price', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
};

export const trackOrder = async (orderId) => {
    const response = await api.get(`/orders/track/${orderId}`);
    return response.data;
};

export const getOrder = async (orderId) => {
    const response = await api.get(`/orders/${orderId}`);
    return response.data;
};

export const getMyOrders = async (email) => {
    const response = await api.get(`/orders/my-orders/${email}`);
    return response.data;
};

// Public pricing (no auth — used by Upload page for live price previews)
export const getPublicPricing = async () => {
    const response = await api.get('/orders/pricing');
    return response.data;
};

// Payment APIs
// Payment APIs (Manual UPI)
export const getUpiInfo = async () => {
    const response = await api.get('/payment/upi-info');
    return response.data;
};

export const submitPayment = async ({ orderId, transactionId, screenshotFile }) => {
    const formData = new FormData();
    formData.append('orderId', orderId);
    if (transactionId) formData.append('transactionId', transactionId);
    if (screenshotFile) formData.append('screenshot', screenshotFile);

    const response = await api.post('/payment/submit', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
};

export const verifyManualPayment = async (orderId, approved) => {
    const response = await api.put(`/payment/verify/${orderId}`, { approved });
    return response.data;
};

// Auth APIs (Firebase-based)
export const verifyAdmin = async () => {
    const response = await api.post('/auth/verify');
    return response.data;
};

export const getAdminProfile = async () => {
    const response = await api.get('/auth/me');
    return response.data;
};

// Admin APIs
export const getAdminOrders = async (params = {}) => {
    const response = await api.get('/admin/orders', { params });
    return response.data;
};

export const updateOrderStatus = async (orderId, status) => {
    const response = await api.put(`/admin/orders/${orderId}/status`, { status });
    return response.data;
};

export const printOrder = async (orderId, printer = null) => {
    const response = await api.post(`/admin/orders/${orderId}/print`, { printer });
    return response.data;
};

export const getDashboardStats = async () => {
    const response = await api.get('/admin/stats');
    return response.data;
};

export const getAvailablePrinters = async () => {
    const response = await api.get('/admin/printers');
    return response.data;
};

export const deleteOrder = async (orderId) => {
    const response = await api.delete(`/admin/orders/${orderId}`);
    return response.data;
};

// Pricing Config APIs
export const getPricingConfig = async () => {
    const response = await api.get('/admin/pricing');
    return response.data;
};

export const updatePricingConfig = async (pricing) => {
    const response = await api.put('/admin/pricing', pricing);
    return response.data;
};

// Admin Management APIs
export const getAdminsList = async () => {
    const response = await api.get('/admin/admins');
    return response.data;
};

export const addAdminByEmail = async (email, name = '') => {
    const response = await api.post('/admin/admins', { email, name });
    return response.data;
};

export const removeAdminById = async (adminId) => {
    const response = await api.delete(`/admin/admins/${adminId}`);
    return response.data;
};

export default api;

