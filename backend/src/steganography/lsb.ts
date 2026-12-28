import { BadRequestException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const bitCount = 128;
const options = { limitInputPixels: 60_000_000, failOn: "error" as const };
const uuid4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// One UUID, most significant bit first. Only the blue channel changes.
export async function markCopy(original: Buffer) {
  if (!original.length || original.length > 25 * 1024 * 1024)
    throw new BadRequestException("imageSize");
  const image = sharp(original, options);
  const info = await image.metadata();
  if (
    !["png", "webp", "jpeg"].includes(info.format) ||
    (info.pages ?? 1) !== 1 ||
    info.width * info.height < bitCount
  )
    throw new BadRequestException("unsupportedImage");
  const {
    data,
    info: { width, height },
  } = await image
    .rotate()
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const trackingId = randomUUID();
  const payload = Buffer.from(trackingId.replaceAll("-", ""), "hex");
  for (let i = 0; i < bitCount; i++) {
    const offset = 4 * i + 2;
    const bit = (payload[i >> 3] >> (7 - (i & 7))) & 1;
    data[offset] = (data[offset] & 254) | bit;
  }
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png({ palette: false })
    .toBuffer();
  return { trackingId, png };
}

// A candidate is not a match until it resolves in the designer's database scope.
export async function extractCandidate(input: Buffer): Promise<string | null> {
  if (!input.length || input.length > 256 * 1024 * 1024) return null;
  try {
    const image = sharp(input, options);
    const { format, width, height, pages } = await image.metadata();
    if (format !== "png" || (pages ?? 1) !== 1 || width * height < bitCount)
      return null;
    const data = await image
      .extract({
        left: 0,
        top: 0,
        width: Math.min(width, bitCount),
        height: Math.ceil(bitCount / width),
      })
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer();
    const payload = Buffer.alloc(16);
    for (let i = 0; i < bitCount; i++)
      payload[i >> 3] |= (data[4 * i + 2] & 1) << (7 - (i & 7));
    const hex = payload.toString("hex");
    const id = [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join("-");
    return uuid4.test(id) ? id : null;
  } catch {
    return null;
  }
}
