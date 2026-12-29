import { readVariantImage } from "@/lib/variant-image-storage";

const FILE_NAME = /^[0-9a-f-]{36}-\d+\.(jpg|png|webp)$/i;
const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const { name } = await params;
  const match = FILE_NAME.exec(name);

  if (!match) return new Response("Not found", { status: 404 });

  const buf = await readVariantImage(name);

  if (!buf) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": TYPES[match[1].toLowerCase()],
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
