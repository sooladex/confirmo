import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { q } from "@/lib/db";
import { bad, body, sameOrigin } from "@/lib/http";

const UUID = /^[0-9a-f-]{36}$/i;

/** Passe les commandes confirmées (toutes, ou celles choisies) en « expédiée » chez un livreur. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const b = (await body<{ courier?: string; ids?: string[] }>(req)) ?? {};
  const courier = String(b.courier ?? "").trim().slice(0, 60);
  const ids = Array.isArray(b.ids) ? b.ids.filter((x) => typeof x === "string" && UUID.test(x)).slice(0, 2000) : null;
  const r = await q<{ n: number }>(
    `with u as (
       update orders set status = 'expediee', updated_at = now(), shipped_at = now(),
              courier = case when $2 <> '' then $2 else courier end
        where shop_id = $1 and status = 'confirmee' and ($3::uuid[] is null or id = any($3::uuid[]))
        returning id),
          e as (insert into order_events (order_id, status) select id, 'expediee' from u returning 1)
     select count(*)::int as n from u`,
    [s.shop.id, courier, ids],
  );
  return NextResponse.json({ shipped: r[0]?.n ?? 0 });
}
