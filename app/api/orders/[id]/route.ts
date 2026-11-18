import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { NEXT, STATUSES, type Status } from "@/lib/domain";
import { bad, body, sameOrigin } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Mise à jour d'une commande :
 *  - { status }                        changement de statut, limité aux transitions autorisées ;
 *  - { courier?, tracking? }           informations d'expédition ;
 *  - { paid_amount, courier_fee? }     encaissement saisi à la main (livreur sans relevé) ;
 *  - { unpaid: true }                  annule un encaissement saisi par erreur.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const { id } = await params;
  if (!UUID.test(id)) return bad("Commande introuvable.", 404);
  const b = (await body<any>(req)) ?? {};
  const cur = await one<{ status: Status; paid_at: string | null }>("select status, paid_at from orders where id = $1 and shop_id = $2", [id, s.shop.id]);
  if (!cur) return bad("Commande introuvable.", 404);

  if (b.status != null) {
    const to = b.status as Status;
    if (!(to in STATUSES)) return bad("Statut inconnu.");
    if (!NEXT[cur.status].includes(to)) return bad(`Impossible de passer de « ${STATUSES[cur.status].label} » à « ${STATUSES[to].label} ».`, 409);
    await q(
      `with u as (update orders set status = $3, updated_at = now(),
                    shipped_at = case when $3 = 'expediee' then coalesce(shipped_at, now()) else shipped_at end
                  where id = $1 and shop_id = $2 and status = $4 returning id)
       insert into order_events (order_id, status) select id, $3 from u`,
      [id, s.shop.id, to, cur.status],
    );
    return NextResponse.json({ ok: true });
  }

  if (b.courier != null || b.tracking != null) {
    await q(
      `update orders set courier = coalesce($3, courier), tracking = coalesce($4, tracking), updated_at = now() where id = $1 and shop_id = $2`,
      [id, s.shop.id, b.courier != null ? String(b.courier).trim().slice(0, 60) : null, b.tracking != null ? String(b.tracking).trim().slice(0, 80) : null],
    );
    return NextResponse.json({ ok: true });
  }

  if (b.paid_amount != null) {
    const amt = Math.round(Number(b.paid_amount)), fee = Math.round(Number(b.courier_fee ?? 0));
    if (!Number.isFinite(amt) || amt < 0 || amt > 1_000_000 || !Number.isFinite(fee) || fee < 0 || fee > 100_000)
      return bad("Montants invalides.");
    if (!["expediee", "livree"].includes(cur.status)) return bad("Seule une commande expédiée ou livrée peut être encaissée.", 409);
    await q(
      `with u as (update orders set paid_amount = $3, courier_fee = $4, paid_at = now(), updated_at = now(),
                    status = 'livree' where id = $1 and shop_id = $2 returning id, $5::text as prev)
       insert into order_events (order_id, status) select id, 'livree' from u where prev <> 'livree'`,
      [id, s.shop.id, amt, fee, cur.status],
    );
    return NextResponse.json({ ok: true });
  }

  if (b.unpaid === true) {
    await q(`update orders set paid_amount = null, courier_fee = null, paid_at = null, remittance_id = null, updated_at = now() where id = $1 and shop_id = $2`, [id, s.shop.id]);
    return NextResponse.json({ ok: true });
  }

  return bad("Rien à mettre à jour.");
}

export async function DELETE(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const { id } = await params;
  if (!UUID.test(id)) return bad("Commande introuvable.", 404);
  await q("delete from orders where id = $1 and shop_id = $2", [id, s.shop.id]);
  return NextResponse.json({ ok: true });
}
