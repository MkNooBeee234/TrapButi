import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { markCopy, extractCandidate } from "../dist/steganography/lsb.js";

const source = () =>
  sharp({
    create: {
      width: 41,
      height: 14,
      channels: 4,
      background: { r: 70, g: 18, b: 21, alpha: 0.6 },
    },
  });
for (const [name, photo] of [
  ["JPEG", source().jpeg()],
  ["WebP", source().webp()],
  ["RGBA PNG", source().png()],
  ["grayscale", source().greyscale().toColourspace("b-w").png()],
  ["oriented photo", source().withMetadata({ orientation: 6 }).jpeg()],
  ["minimum size", source().resize(8, 16).png()],
  [
    "transparent",
    sharp({
      create: { width: 128, height: 1, channels: 4, background: "#ffffff00" },
    }).png(),
  ],
]) {
  test(name, async () => {
    const image = await photo.toBuffer();
    const before = Buffer.from(image);
    const raw = (b) =>
      sharp(b).rotate().toColourspace("srgb").ensureAlpha().raw().toBuffer();
    const { png, trackingId } = await markCopy(image);
    assert(image.equals(before));
    const meta = await sharp(png).metadata();
    assert.equal(meta.format, "png");
    assert(!meta.exif);
    assert.equal(await extractCandidate(png), trackingId);
    const a = await raw(image),
      b = await raw(png);
    assert.equal(a.length, b.length);
    const payload = Buffer.from(trackingId.replaceAll("-", ""), "hex");
    for (let i = 0; i < b.length; i++) {
      if (i % 4 === 2 && i < 512) {
        assert.equal(a[i] & 254, b[i] & 254);
        const pixel = Math.floor(i / 4);
        assert.equal(b[i] & 1, (payload[pixel >> 3] >> (7 - (pixel % 8))) & 1);
      } else assert.equal(b[i], a[i]);
    }
  });
}
test("reject small images and invalid inputs", async () => {
  const tiny = await source().resize(127, 1).png().toBuffer();
  await assert.rejects(markCopy(tiny));
  assert.equal(await extractCandidate(tiny), null);
  assert.equal(await extractCandidate(Buffer.from("not a PNG")), null);
  assert.equal(await extractCandidate(await source().jpeg().toBuffer()), null);
  assert.equal(await extractCandidate(await source().png().toBuffer()), null);
});
