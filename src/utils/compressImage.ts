import imageCompression from "browser-image-compression";

export type ImagePreset = "avatar" | "lesson";

export interface ImagePresetConfig {
  maxSizeMB: number;
  maxWidthOrHeight: number;
}

export const IMAGE_PRESETS: Record<ImagePreset, ImagePresetConfig> = {
  avatar: { maxSizeMB: 0.15, maxWidthOrHeight: 400 },
  lesson: { maxSizeMB: 0.4, maxWidthOrHeight: 1440 },
};

const WORKER_LIB_PATH = "/js/browser-image-compression.js";

function resolveWorkerLibURL(): string {
  if (typeof window === "undefined") {
    return WORKER_LIB_PATH;
  }
  return new URL(WORKER_LIB_PATH, window.location.href).href;
}

export async function compressImage(file: File, preset: ImagePreset): Promise<File> {
  if (!(file instanceof Blob) || !file.type.startsWith("image/")) {
    throw new Error("File yang dipilih bukan gambar yang valid.");
  }

  const config = IMAGE_PRESETS[preset];

  try {
    return await imageCompression(file, {
      maxSizeMB: config.maxSizeMB,
      maxWidthOrHeight: config.maxWidthOrHeight,
      useWebWorker: true,
      fileType: "image/webp",
      libURL: resolveWorkerLibURL(),
      preserveExif: false,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new Error("Gagal mengompresi gambar. Pastikan file adalah gambar yang didukung.");
  }
}

export function compressImageBeforeUpload(file: File, preset: ImagePreset): Promise<File> {
  return compressImage(file, preset);
}
