# Setup Storage Gratis (Cloudinary)

Login dan data scene tetap di Firebase (Auth + Firestore). Hanya file gambar/video yang pindah ke Cloudinary.

## 1. Buat akun
1. Daftar di https://cloudinary.com (paket Free, tanpa kartu kredit).
2. Di Dashboard, catat **Cloud name**.

## 2. Buat upload preset
1. Buka Settings (ikon gerigi) -> Upload -> Upload Presets -> Add upload preset.
2. Preset name: `malz_unsigned`
3. Signing mode: **Unsigned** (wajib).
4. Jika ada kolom Allowed formats, isi: `jpg,jpeg,png,webp,gif,mp4,webm`
5. Save.

## 3. Isi env di komputer
Tambahkan ke `.env.local` yang lama:

    VITE_CLOUDINARY_CLOUD_NAME=nama_cloud_kamu
    VITE_CLOUDINARY_UPLOAD_PRESET=malz_unsigned

## 4. Isi env di Vercel
1. Buka project -> Settings -> Environment Variables.
2. Tambahkan dua variabel di atas (Production dan Preview).
3. Deploy ulang. Variabel `VITE_` baru terbaca setelah build ulang.

## 5. Perbarui Firestore Rules
Lihat `FIREBASE_RULES.md`.

## 6. Tes
1. Jalankan `npm run build`, lalu deploy.
2. Login, upload satu gambar, tunggu status **Tersimpan di cloud**.
3. Copy link Portrait, tambahkan sebagai Link source di TikTok LIVE Studio dengan ukuran **1080 x 1920** (Landscape: 1920 x 1080).
4. Jika kosong, tambahkan `&debug=1` di ujung link untuk melihat statusnya.

## Batas paket gratis
- Gambar maksimal 10 MB, video maksimal 100 MB per file.
- 25 kredit per bulan (1 kredit = 1 GB simpan, atau 1 GB bandwidth, atau 1000 transformasi).
- Menghapus layer di web TIDAK menghapus file di Cloudinary. Bersihkan manual lewat Media Library.
- Preset unsigned bisa dipakai siapa pun yang tahu namanya, jadi jangan sebar link web ke orang asing dan cek Media Library sesekali.
