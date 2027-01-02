/**
 * Upload media ke Cloudinary (paket gratis) memakai "unsigned upload preset".
 * Tidak ada API Secret di kode frontend.
 */
const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || "").trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || "").trim();

export const isMediaConfigured = Boolean(CLOUD_NAME && UPLOAD_PRESET);

// Batas file paket gratis Cloudinary
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_SOUND_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export interface UploadedMedia {
  url: string;
  publicId: string;
  width: number;
  height: number;
}

export function uploadUserAsset(
  uid: string,
  file: File,
  folder: "images" | "videos" | "bubble" | "sounds",
  onProgress?: (percent: number) => void
): Promise<UploadedMedia> {
  return new Promise((resolve, reject) => {
    if (!isMediaConfigured) {
      reject(
        new Error(
          "Cloudinary belum diatur. Isi VITE_CLOUDINARY_CLOUD_NAME dan VITE_CLOUDINARY_UPLOAD_PRESET, lalu deploy ulang."
        )
      );
      return;
    }
    // Cloudinary memakai jalur "video" juga untuk audio
    const isVideo = folder === "videos" || folder === "sounds";
    const limit = folder === "videos" ? MAX_VIDEO_BYTES : folder === "sounds" ? MAX_SOUND_BYTES : MAX_IMAGE_BYTES;
    if (file.size > limit) {
      reject(new Error(`${file.name} terlalu besar. Maksimal ${limit / 1024 / 1024} MB.`));
      return;
    }

    const form = new FormData();
    form.append("file", file);
    form.append("upload_preset", UPLOAD_PRESET);
    form.append("folder", `malz/${uid}/${folder}`);

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${isVideo ? "video" : "image"}/upload`
    );
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new Error("Upload gagal: cek koneksi internet."));
    xhr.onload = () => {
      let body: any = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body?.secure_url) {
        resolve({
          url: body.secure_url,
          publicId: body.public_id,
          width: body.width || 0,
          height: body.height || 0,
        });
      } else {
        const reason: string = body?.error?.message || String(xhr.status);
        const hint = /api.?key|preset/i.test(reason)
          ? ` — Cek: preset "${UPLOAD_PRESET}" harus Unsigned di cloud "${CLOUD_NAME}".`
          : "";
        reject(new Error(`Upload ditolak Cloudinary: ${reason}${hint}`));
      }
    };
    xhr.send(form);
  });
}
