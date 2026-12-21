// Alamat API diambil dari file admin/.env (VITE_API_URL).
// Salin .env.example menjadi .env jika belum ada, lalu jalankan ulang: npm run dev
export const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
  console.warn('VITE_API_URL belum diisi di file admin/.env');
}
