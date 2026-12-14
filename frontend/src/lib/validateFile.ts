export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const DOC_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function validateFile(file: File, allowPdf = false): string | null {
  const allowed = allowPdf ? DOC_MIME_TYPES : IMAGE_MIME_TYPES;
  if (!allowed.includes(file.type)) {
    return allowPdf
      ? "Only JPEG, PNG, WebP, or PDF files are allowed."
      : "Only JPEG, PNG, or WebP images are allowed.";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "File must be 5 MB or smaller.";
  }
  return null;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}
