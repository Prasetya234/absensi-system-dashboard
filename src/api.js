import axios from 'axios';
import { API_URL } from './config';

const api = axios.create({ baseURL: API_URL, timeout: 15000 });

// Dipanggil saat token tidak valid / kedaluwarsa (diisi oleh App.jsx)
let onUnauthorized = null;
export function setOnUnauthorized(callback) {
  onUnauthorized = callback;
}

// Setiap request otomatis membawa token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    // Server mengirim token baru jika sisa masa berlaku < 1 hari
    const newToken = response.headers['x-new-token'];
    if (newToken) localStorage.setItem('admin_token', newToken);
    return response;
  },
  (error) => {
    const isLogin = error.config?.url?.includes('/auth/login');
    const status = error.response?.status;
    if ((status === 401 || status === 403) && !isLogin && onUnauthorized) {
      onUnauthorized();
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error) {
  return error.response?.data?.message || 'Tidak dapat terhubung ke server';
}

export default api;
