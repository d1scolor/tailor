import assert from "node:assert/strict";
import test from "node:test";
import { canShareImages, shareImages } from "./garment-preview";

const files = [new File(["a"], "fabric.jpg"), new File(["b"], "pattern.jpg")];

test("only the photos are shared, during the tap", async () => {
  const calls: ShareData[] = [];
  const result = shareImages(files, { share: async (data) => void calls.push(data) });
  assert.deepEqual(calls, [{ files }]);
  assert.equal(await result, true);
});

test("cancelling a share is not a failure", async () => {
  const reject = (name: string) => async () => {
    throw new DOMException("", name);
  };
  assert.equal(await shareImages(files, { share: reject("AbortError") }), true);
  assert.equal(await shareImages(files, { share: reject("NotAllowedError") }), false);
});

test("sharing is offered only when image files are supported", () => {
  const share = async () => undefined;
  assert.equal(canShareImages({}), false);
  assert.equal(canShareImages({ share }), false);
  assert.equal(canShareImages({ share, canShare: () => false }), false);
  assert.equal(canShareImages({ share, canShare: (data) => data.files?.[0]?.type === "image/jpeg" }), true);
});
