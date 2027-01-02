# Malz Chat Overlay (Windows)

Chat LIVE transparan yang melayang di atas game. Tidak perlu login.

1. Jalankan `MalzChatOverlay.exe`. Kalau Windows memperingatkan: **More info > Run anyway**.
2. Di web: panel Chat TikTok LIVE > **Tampilkan bubble chat di layar saya**
   (atau **Salin link overlay**, lalu tempel di aplikasi).
3. Atur ukuran, opacity, dan posisi lewat jendela pengaturan. Untuk menggeser bebas klik **Geser bebas**.
4. Matikan lewat tombol **Tutup overlay** atau `Ctrl+Alt+Q`.

Saat terkunci, klik tembus ke game. `Ctrl+Alt+H` sembunyikan, `Ctrl+Alt+Atas/Bawah` besar bubble.
Menu lain ada di ikon ungu dekat jam.

Game harus mode **Borderless / Windowed**. Mode Fullscreen eksklusif menutupi overlay.

Dari kode sumber: klik `start-overlay.bat`. Membuat exe sendiri: `npm install` lalu `npm run build`.

## Supaya teman bisa pakai
1. Upload `MalzChatOverlay.exe` ke Google Drive (akses: siapa saja yang punya link).
2. Di Vercel tambahkan env `VITE_OVERLAY_DOWNLOAD_URL` berisi link itu, lalu redeploy.
3. Teman login ke web, klik **Download aplikasi overlay**, jalankan sekali, lalu klik
   **Tampilkan bubble chat di layar saya**. Link otomatis mengikuti akun masing-masing.

## Soundboard
Jendela pengaturan > **Buka Soundboard** > login akun web > minimize.
Pintasan (bawaan Ctrl+Alt+1 sampai 6) jalan saat game aktif. Ubah di "Atur suara & pintasan".
