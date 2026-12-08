"use client";

/**
 * Utilitas kompresi gambar otomatis di browser (tanpa library eksternal).
 * - Jika ukuran berkas sudah <= `maxBytes`, file dikembalikan utuh tanpa disentuh.
 * - Jika melebihi `maxBytes`, gambar diperkecil dimensinya secara proporsional dan
 *   dikompres bertahap (WebP, fallback JPEG) sampai berada di bawah `targetBytes`.
 */

export interface CompressImageOptions {
  /** Batas maksimal yang memicu kompresi (default 5 MB) */
  maxBytes?: number;
  /** Target aman di bawah batas server (default 90% dari maxBytes) */
  targetBytes?: number;
  /** Sisi terpanjang maksimal dalam piksel saat kompresi (default 2200px) */
  maxDimension?: number;
}

export interface CompressImageResult {
  file: File;
  compressed: boolean;
  originalSize: number;
  finalSize: number;
}

export function formatFileSizeMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace(".", ",")} MB`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

async function loadImageSource(
  file: File
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Lanjut fallback ke HTMLImageElement
    }
  }

  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal membaca berkas gambar untuk dikompres."));
    };
    img.src = objectUrl;
  });
}

export async function compressImageIfNeeded(
  file: File,
  options: CompressImageOptions = {}
): Promise<CompressImageResult> {
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  const targetBytes =
    options.targetBytes ?? Math.floor(maxBytes * 0.88);
  const maxDimension = options.maxDimension ?? 2200;

  if (file.size <= maxBytes) {
    return {
      file,
      compressed: false,
      originalSize: file.size,
      finalSize: file.size,
    };
  }

  const loaded = await loadImageSource(file);

  try {
    let scale = 1;
    const longestSide = Math.max(loaded.width, loaded.height);
    if (longestSide > maxDimension) {
      scale = maxDimension / longestSide;
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung kompresi gambar otomatis.");
    }

    const qualitySteps = [0.86, 0.78, 0.68, 0.58, 0.48];
    const mimeCandidates: Array<{ mime: "image/webp" | "image/jpeg"; ext: string }> = [
      { mime: "image/webp", ext: "webp" },
      { mime: "image/jpeg", ext: "jpg" },
    ];

    let bestBlob: Blob | null = null;
    let bestExt = "jpg";

    for (let pass = 0; pass < 3; pass++) {
      const targetW = Math.max(320, Math.round(loaded.width * scale));
      const targetH = Math.max(320, Math.round(loaded.height * scale));
      canvas.width = targetW;
      canvas.height = targetH;

      // Isi latar putih bila fallback JPEG (menghindari latar hitam dari PNG transparan)
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(loaded.source, 0, 0, targetW, targetH);

      for (const candidate of mimeCandidates) {
        if (candidate.mime === "image/jpeg") {
          ctx.save();
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.restore();
        }

        for (const quality of qualitySteps) {
          const blob = await canvasToBlob(canvas, candidate.mime, quality);
          if (!blob || blob.type !== candidate.mime) continue;

          if (!bestBlob || blob.size < bestBlob.size) {
            bestBlob = blob;
            bestExt = candidate.ext;
          }

          if (blob.size <= targetBytes) {
            const baseName = file.name.replace(/\.[^.]+$/, "") || "gambar";
            const compressedFile = new File([blob], `${baseName}.${candidate.ext}`, {
              type: candidate.mime,
              lastModified: Date.now(),
            });
            return {
              file: compressedFile,
              compressed: true,
              originalSize: file.size,
              finalSize: compressedFile.size,
            };
          }
        }
      }

      // Masih di atas target: perkecil dimensi 22% untuk putaran berikutnya
      scale *= 0.78;
    }

    if (bestBlob && bestBlob.size <= maxBytes) {
      const baseName = file.name.replace(/\.[^.]+$/, "") || "gambar";
      const compressedFile = new File([bestBlob], `${baseName}.${bestExt}`, {
        type: bestBlob.type || "image/jpeg",
        lastModified: Date.now(),
      });
      return {
        file: compressedFile,
        compressed: true,
        originalSize: file.size,
        finalSize: compressedFile.size,
      };
    }

    throw new Error(
      `Ukuran gambar terlalu besar (${formatFileSizeMb(file.size)}) dan belum bisa dikompres di bawah ${formatFileSizeMb(maxBytes)}.`
    );
  } finally {
    loaded.cleanup();
  }
}
