import assert from "node:assert/strict";
import test from "node:test";
import { canShareImages, shareGarmentPreview } from "./garment-preview";

const files = [new File(["a"], "fabric.jpg"), new File(["b"], "pattern.jpg")];

test("the prompt copy and share sheet both start during the tap", async () => {
  const calls: string[] = [];
  const result = shareGarmentPreview(files, "prompt", {
    clipboard: { writeText: async (text) => void calls.push(`copy:${text}`) },
    share: async (data) => void calls.push(`share:${data.files?.map((file) => file.name)}:${data.text}`)
  });
  assert.deepEqual(calls, ["copy:prompt", "share:fabric.jpg,pattern.jpg:undefined"]);
  assert.deepEqual(await result, { status: "shared", promptCopied: true });
});

test("cancelled shares, failed shares, and blocked clipboards are distinguished", async () => {
  const reject = (name: string) => async () => {
    throw new DOMException("", name);
  };
  const copy = { writeText: async () => undefined };
  assert.deepEqual(await shareGarmentPreview(files, "", { clipboard: copy, share: reject("AbortError") }), { status: "cancelled", promptCopied: true });
  assert.deepEqual(await shareGarmentPreview(files, "", { clipboard: copy, share: reject("NotAllowedError") }), { status: "failed", promptCopied: true });
  assert.deepEqual(await shareGarmentPreview(files, "", { clipboard: { writeText: reject("NotAllowedError") }, share: async () => undefined }), { status: "shared", promptCopied: false });
  assert.deepEqual(await shareGarmentPreview(files, "", { share: async () => undefined }), { status: "shared", promptCopied: false });
});

test("sharing is offered only when image files are supported", () => {
  const share = async () => undefined;
  assert.equal(canShareImages({}), false);
  assert.equal(canShareImages({ share }), false);
  assert.equal(canShareImages({ share, canShare: () => false }), false);
  assert.equal(canShareImages({ share, canShare: (data) => data.files?.[0]?.type === "image/jpeg" }), true);
});
