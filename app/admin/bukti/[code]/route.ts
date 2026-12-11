import { getAdmin, pool } from "../../lib";
import { readProof } from "@/lib/proof-storage";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
};

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  const { code } = await params;

  const r = await pool.query(
    `SELECT p.proof_url FROM payments p JOIN orders o ON o.id=p.order_id
     WHERE o.order_code=$1 ORDER BY p.created_at DESC LIMIT 1`,
    [code]
  );
  const proof: string | undefined = r.rows[0]?.proof_url;
  if (!proof) return new Response("Not found", { status: 404 });

  try {
    const buf = await readProof(proof);
    if (!buf) return new Response("File tidak ditemukan", { status: 404 });
    const type = TYPES[proof.slice(proof.lastIndexOf(".")).toLowerCase()] ?? "application/octet-stream";
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": type, "Cache-Control": "private, no-store" } });
  } catch {
    return new Response("File tidak ditemukan", { status: 404 });
  }
}