PANDUAN SINGKAT PUBLISH APLIKASI UJIAN

PERUBAHAN YANG SUDAH DIBUAT
1. Server Express disiapkan agar dapat dipanggil sebagai Vercel Function.
2. Data aplikasi dibaca dan disimpan ke Supabase melalui REST API.
3. Penyimpanan file lokal hanya digunakan saat pengembangan di komputer.
4. File vercel.json dan api/[...path].ts ditambahkan.
5. Peringatan __dirname pada vite.config.ts diperbaiki.

LANGKAH SETELAH MENGGANTI FILE DI GITHUB
1. Buka Supabase > SQL Editor.
2. Jalankan isi file SUPABASE_SETUP.sql satu kali.
3. Buka Supabase > Project Settings > API (atau API Keys).
4. Salin Project URL.
5. Salin Secret key / service_role key. JANGAN bagikan key ini dan jangan masukkan ke file frontend.
6. Buka Vercel > Project aplikasi > Settings > Environment Variables.
7. Tambahkan:
   SUPABASE_URL = Project URL Supabase
   SUPABASE_SERVICE_ROLE_KEY = Secret/service_role key Supabase
   OPERATOR_USERNAME = nama pengguna operator yang diinginkan
   OPERATOR_PASSWORD = password operator yang kuat
   OPERATOR_TOKEN_SECRET = buat rahasia acak yang panjang (minimal 32 karakter)
   GEMINI_API_KEY = API key Gemini (jika memakai fitur pembaca soal AI)
8. Pilih Environment Production, Preview, dan Development jika tersedia.
9. Simpan, lalu buka Deployments dan klik Redeploy pada deployment terbaru.
10. Tes aplikasi: buka halaman, login operator, tambah satu data uji, refresh, pastikan data masih ada.

CATATAN KEAMANAN
- Jangan pernah menaruh SUPABASE_SERVICE_ROLE_KEY pada kode React, App.tsx, atau file yang diawali VITE_.
- Jika data lama hanya tersimpan pada file .data/exam-store.json di server lama, data itu tidak otomatis pindah ke Supabase. Ekspor/masukkan ulang data lama sebelum digunakan untuk ujian sungguhan.
