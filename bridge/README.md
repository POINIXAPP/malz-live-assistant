# Bridge Chat TikTok LIVE

Cukup **satu bridge untuk semua akun**. Login pakai akun **Owner**, maka semua akun aktif
dilayani. Teman tidak perlu menjalankan apa pun.
Jalankan hanya di SATU tempat (PC atau server), jangan dua-duanya bersamaan.

## A. Di PC
1. Butuh Node.js 20 atau lebih baru.
2. (Opsional) Salin `.env.example` menjadi `.env`, isi email dan password akun Owner.
3. Klik dua kali `start-bridge.bat`. Biarkan jendelanya terbuka.

## B. Di server gratis (Render), supaya PC rumah boleh mati
1. Push proyek ke GitHub (repo private). File `.env` tidak ikut ter-push.
2. Buka render.com, **New > Web Service**, pilih repo.
3. Isi: Root Directory `bridge`, Build Command `npm install`, Start Command `node bridge.mjs`,
   Instance Type **Free**.
4. Environment Variables:
   `BRIDGE_EMAIL`, `BRIDGE_PASSWORD` (akun Owner),
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
   (salin dari .env.local), dan `NODE_VERSION` = `22`.
5. Deploy. Di Logs harus muncul "Login sebagai Owner".
6. Server gratis tidur kalau 15 menit tidak dikunjungi. Buat monitor HTTP di uptimerobot.com
   ke alamat `https://nama-service.onrender.com` setiap 5 menit.

Belum dipastikan TikTok menerima koneksi dari server ini. Kalau gagal menyambung terus,
isi `EULER_API_KEY` (eulerstream.com) atau kembali ke cara A.

## Kuota Firebase gratis
20.000 tulis dan 50.000 baca per hari. Chat dikirim paling sering tiap 3 detik.
Kalau beberapa akun live berjam-jam di hari yang sama, kuota baca bisa habis.

Memakai library tidak resmi (tiktok-live-connector) dan layanan tanda tangan Euler Stream.
Bisa berhenti berfungsi sewaktu-waktu kalau TikTok mengubah sistemnya.
