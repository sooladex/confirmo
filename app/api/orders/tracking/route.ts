import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { q } from "@/lib/db";
import { bad, body, sameOrigin } from "@/lib/http";

/** Associe des numéros de suivi aux commandes, par référence : [{ ref: "CM-1001", tracking: "AB123…" }]. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const b = await body<{ rows?: { ref?: unknown; tracking?: unknown }[] }>(req);
  if (!Array.isArray(b?.rows) || !b.rows.length) return bad("Aucune ligne reçue.");
  if (b.rows.length > 2000) return bad("2 000 lignes maximum.");
  const rows = b.rows
    .map((r) => ({ ref: String(r?.ref ?? "").trim().toUpperCase().replace(/^CM-?/, "CM-"), tracking: String(r?.tracking ?? "").trim().slice(0, 80) }))
    .filter((r) => /^CM-\d+$/.test(r.ref) && r.tracking);
  if (!rows.length) return bad("Aucune ligne valide : il faut une référence CM-xxxx et un numéro de suivi par ligne.");
  const r = await q<{ n: number }>(
    `with src as (select * from jsonb_to_recordset($2::jsonb) as x(ref text, tracking text)),
          u as (update orders o set tracking = src.tracking, updated_at = now()
                  from src where o.shop_id = $1 and o.ref = src.ref returning o.id)
     select count(*)::int as n from u`,
    [s.shop.id, JSON.stringify(rows)],
  );
  const n = r[0]?.n ?? 0;
  return NextResponse.json({ updated: n, ignored: b.rows.length - n });
}
