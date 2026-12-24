const maxEdge = 1600;

type ShareNavigator = {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
};

export function canShareImages(nav: ShareNavigator = navigator) {
  if (!nav.share || !nav.canShare) return false;
  return nav.canShare({ files: [new File([""], "photo.jpg", { type: "image/jpeg" })] });
}

/** Re-encode as JPEG: stored display photos are WebP, and picked files can be any format. */
export async function toShareFile(source: Blob, filename: string) {
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) throw new Error("The photo could not be encoded");
    return new File([blob], filename, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Open the share sheet. Returns false if sharing failed; cancelling is not a failure. */
export async function shareImages(files: File[], nav: ShareNavigator = navigator) {
  try {
    await nav.share!({ files });
    return true;
  } catch (error) {
    return error instanceof Error && error.name === "AbortError";
  }
}
