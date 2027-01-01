# Firestore Rules

Salin seluruh isi `firestore.rules` ke Firebase Console -> Firestore Database -> Rules, lalu klik Publish.

Menjadikan akun sebagai Owner: Firestore Database -> Data -> users -> (UID akunmu) -> ubah field `role` menjadi `owner`, lalu muat ulang web.

Firebase Storage tidak dipakai lagi; media disimpan di Cloudinary (lihat `SETUP_STORAGE.md`).

## Cek setelah Publish
1. Login sebagai Owner, pastikan kanvas termuat dan statusnya "Tersimpan di cloud".
2. Buka link render, pastikan overlay muncul.
3. Buat akun tes "Trial 1 hari", lalu klik Nonaktifkan: link render akun itu harus kosong.

Kalau Owner malah tidak bisa memuat, kembalikan versi sebelumnya lewat riwayat di tab Rules.
