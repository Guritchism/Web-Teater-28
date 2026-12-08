"use client";

import type { TeamEntryType } from "@/types/database";

export interface FaceFocusResult {
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
  facesCount: number;
  method: "native-face-detector" | "portrait-saliency" | "default";
}

interface NativeDetectedFace {
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface NativeFaceDetectorInstance {
  detect: (
    image: ImageBitmapSource
  ) => Promise<NativeDetectedFace[]>;
}

type WindowWithFaceDetector = Window & {
  FaceDetector?: new (options?: {
    fastMode?: boolean;
    maxDetectedFaces?: number;
  }) => NativeFaceDetectorInstance;
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(val)));
}

async function loadDrawableImage(
  input: File | string
): Promise<{
  element: HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const isFile = typeof input !== "string";
  const src = isFile ? URL.createObjectURL(input) : input;

  return new Promise((resolve, reject) => {
    const img = new window.Image();
    if (!isFile) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      resolve({
        element: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => {
          if (isFile) URL.revokeObjectURL(src);
        },
      });
    };
    img.onerror = () => {
      if (isFile) URL.revokeObjectURL(src);
      reject(new Error("Gagal memuat gambar untuk deteksi wajah."));
    };
    img.src = src;
  });
}

/**
 * Fallback lintas browser (Safari/Firefox/Chrome tanpa flag):
 * Menganalisis peta warna kulit YCbCr + energi tepi (mata/rambut/wajah)
 * pada kanvas mini 128px (~8-12ms) untuk menemukan pusat wajah/rombongan.
 */
function detectPortraitSaliencyFocus(
  img: HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
  entryType: TeamEntryType
): FaceFocusResult {
  const sampleMax = 128;
  const scale = Math.min(1, sampleMax / Math.max(naturalWidth, naturalHeight));
  const w = Math.max(24, Math.round(naturalWidth * scale));
  const h = Math.max(24, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      x: 50,
      y: entryType === "group" ? 35 : 22,
      facesCount: 0,
      method: "default",
    };
  }

  ctx.drawImage(img, 0, 0, w, h);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    // Jika CORS menghalangi pembacaan piksel gambar eksternal
    return {
      x: 50,
      y: entryType === "group" ? 35 : 22,
      facesCount: 0,
      method: "default",
    };
  }

  // Hitung luminansi untuk deteksi tepi (detail wajah/mata)
  const lum = new Float32Array(w * h);
  for (let i = 0, p = 0; p < lum.length; p++, i += 4) {
    lum[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  let skinWeightSum = 0;
  let skinX = 0;
  let skinY = 0;

  let edgeWeightSum = 0;
  let edgeX = 0;
  let edgeY = 0;

  // Batasi pencarian utama ke 75% bagian atas gambar (area kepala & wajah)
  const yLimit = Math.floor(h * (entryType === "group" ? 0.78 : 0.72));

  for (let y = 1; y < yLimit - 1; y++) {
    // Bobot vertikal halus: wajah cenderung berada di 15%..55% dari atas
    const yNorm = y / h;
    const verticalPrior =
      entryType === "group"
        ? 1 - Math.abs(yNorm - 0.36) * 0.9
        : 1 - Math.abs(yNorm - 0.28) * 1.1;
    const vWeight = Math.max(0.25, verticalPrior);

    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // Konversi RGB -> YCbCr (rentang warna kulit manusia lintas tone)
      const Y = 0.299 * r + 0.587 * g + 0.114 * b;
      const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      const isSkin =
        Y > 45 &&
        Y < 245 &&
        Cb >= 77 &&
        Cb <= 127 &&
        Cr >= 133 &&
        Cr <= 173 &&
        r > g &&
        r > b;

      if (isSkin) {
        const wSkin = vWeight * (1.2 - Math.abs(Cb - 102) / 60);
        skinWeightSum += wSkin;
        skinX += x * wSkin;
        skinY += y * wSkin;
      }

      // Energi tepi Sobel sederhana untuk menangkap wajah dengan pencahayaan panggung ekstrem
      const p = y * w + x;
      const gx = Math.abs(lum[p + 1] - lum[p - 1]);
      const gy = Math.abs(lum[p + w] - lum[p - w]);
      const grad = gx + gy;
      if (grad > 28) {
        const wEdge = grad * vWeight;
        edgeWeightSum += wEdge;
        edgeX += x * wEdge;
        edgeY += y * wEdge;
      }
    }
  }

  const totalPixels = w * yLimit;
  const hasEnoughSkin = skinWeightSum > totalPixels * 0.012;

  if (hasEnoughSkin) {
    const cx = (skinX / skinWeightSum / w) * 100;
    // Sedikit naik (-4%) agar puncak kepala dan rambut tidak terpotong
    const cy = (skinY / skinWeightSum / h) * 100 - (entryType === "group" ? 2 : 4);
    return {
      x: clamp(cx, 15, 85),
      y: clamp(cy, 10, 65),
      facesCount: 1,
      method: "portrait-saliency",
    };
  }

  if (edgeWeightSum > 0) {
    const cx = (edgeX / edgeWeightSum / w) * 100;
    const cy = (edgeY / edgeWeightSum / h) * 100;
    return {
      x: clamp(cx, 18, 82),
      y: clamp(cy, 12, 60),
      facesCount: 0,
      method: "portrait-saliency",
    };
  }

  return {
    x: 50,
    y: entryType === "group" ? 35 : 22,
    facesCount: 0,
    method: "default",
  };
}

/**
 * Mendeteksi titik fokus wajah terbaik (0..100%) dari berkas gambar atau URL.
 * 1. Memprioritaskan Native `FaceDetector` API bila tersedia di browser.
 * 2. Fallback otomatis ke detektor kulit YCbCr + saliency potret lintas browser.
 */
export async function detectPhotoFaceFocus(
  input: File | string,
  entryType: TeamEntryType = "individual"
): Promise<FaceFocusResult> {
  try {
    const loaded = await loadDrawableImage(input);

    try {
      const { element, width, height } = loaded;
      const FaceDetectorCtor =
        typeof window !== "undefined"
          ? (window as WindowWithFaceDetector).FaceDetector
          : undefined;

      if (FaceDetectorCtor) {
        try {
          const detector = new FaceDetectorCtor({
            fastMode: true,
            maxDetectedFaces: entryType === "group" ? 20 : 5,
          });
          const faces = await detector.detect(element);

          if (faces && faces.length > 0) {
            if (entryType === "group" && faces.length > 1) {
              // Foto kelompok: ambil kotak gabungan seluruh wajah agar tidak ada yang terpotong
              let minX = Infinity;
              let minY = Infinity;
              let maxX = -Infinity;
              let maxY = -Infinity;

              for (const f of faces) {
                const b = f.boundingBox;
                minX = Math.min(minX, b.x);
                minY = Math.min(minY, b.y);
                maxX = Math.max(maxX, b.x + b.width);
                maxY = Math.max(maxY, b.y + b.height);
              }

              const centerX = ((minX + maxX) / 2 / width) * 100;
              // Sedikit beri ruang di atas kepala
              const centerY =
                ((minY + (maxY - minY) * 0.42) / height) * 100;

              return {
                x: clamp(centerX, 10, 90),
                y: clamp(centerY, 8, 75),
                facesCount: faces.length,
                method: "native-face-detector",
              };
            }

            // Foto perorangan: pilih wajah terbesar sebagai subjek utama
            const primary = [...faces].sort(
              (a, b) =>
                b.boundingBox.width * b.boundingBox.height -
                a.boundingBox.width * a.boundingBox.height
            )[0];
            const box = primary.boundingBox;
            const centerX = ((box.x + box.width / 2) / width) * 100;
            // Fokus ke area mata/dahi (42% dari atas kotak wajah) agar kepala tidak terpotong
            const centerY = ((box.y + box.height * 0.42) / height) * 100;

            return {
              x: clamp(centerX, 10, 90),
              y: clamp(centerY, 8, 75),
              facesCount: faces.length,
              method: "native-face-detector",
            };
          }
        } catch {
          // Lanjut ke fallback portrait saliency
        }
      }

      return detectPortraitSaliencyFocus(element, width, height, entryType);
    } finally {
      loaded.cleanup();
    }
  } catch {
    return {
      x: 50,
      y: entryType === "group" ? 35 : 22,
      facesCount: 0,
      method: "default",
    };
  }
}
