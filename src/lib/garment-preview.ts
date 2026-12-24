const maxEdge = 1600;

type ShareNavigator = {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  clipboard?: Pick<Clipboard, "writeText">;
};

export type ShareResult = { status: "shared" | "cancelled" | "failed"; promptCopied: boolean };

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

/**
 * Copy the prompt and open the share sheet. The prompt is not shared as text because iOS
 * apps can drop it or the files. Both calls must start before any await: Safari only
 * allows them during the tap.
 */
export async function shareGarmentPreview(files: File[], prompt: string, nav: ShareNavigator = navigator): Promise<ShareResult> {
  const copying = nav.clipboard
    ? nav.clipboard.writeText(prompt).then(() => true, () => false)
    : Promise.resolve(false);
  let status: ShareResult["status"] = "shared";
  try {
    await nav.share!({ files });
  } catch (error) {
    status = error instanceof Error && error.name === "AbortError" ? "cancelled" : "failed";
  }
  return { status, promptCopied: await copying };
}
