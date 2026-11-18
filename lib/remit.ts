import "server-only";
import { q } from "./db";
import { loadOrders } from "./orders";
import { readStatement, reconcile, summarize, type MatchResult } from "./pro";

/** Analyse un relevé sans rien écrire. */
export async function previewStatement(shopId: string, rows: string[][]) {
  const st = readStatement(rows);
  if (st.error) return { error: st.error };
  const orders = await loadOrders(shopId);
  const results = reconcile(st.lines, orders);
  return { columns: st.columns, results, summary: summarize(results) };
}

/** Applique un relevé : encaissements, retours, frais ; enregistre le relevé et son rapport. */
export async function applyStatement(shopId: string, rows: string[][], courier: string, label: string) {
  const p = await previewStatement(shopId, rows);
  if ("error" in p) return p;
  const { results, summary } = p;
  const apply = results
    .filter((r): r is MatchResult & { orderId: string } => !!r.orderId && (r.kind === "ok" || r.kind === "ecart" || r.kind === "retour"))
    .map((r) => ({ id: r.orderId, kind: r.kind, collected: r.kind === "retour" ? 0 : r.collected, fee: r.fee }));

  if (!apply.length) return { error: "Rien de nouveau dans ce relevé : aucun colis à marquer payé ou retourné." };
  const issues = summary.ecart + summary.inconnu + summary.deja;
  const report = results.map((r) => ({ line: r.line.line, kind: r.kind, ref: r.ref, expected: r.expected, collected: r.collected, fee: r.fee, note: r.note, raw: r.line.raw }));
  const out = await q<{ id: string; changed: number }>(
    `with rem as (
       insert into remittances (shop_id, courier, label, lines, matched, collected, fees, net, issues, report)
       values ($1, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb) returning id),
     src as (select * from jsonb_to_recordset($2::jsonb) as x(id uuid, kind text, collected int, fee int)),
     u as (
       update orders o set
         paid_amount = src.collected,
         courier_fee = src.fee,
         paid_at = now(),
         remittance_id = (select id from rem),
         courier = case when o.courier = '' then $3 else o.courier end,
         status = case
           when src.kind = 'retour' then 'retournee'
           when o.status in ('confirmee', 'expediee') then 'livree'
           else o.status end,
         updated_at = now()
       from src
       where o.id = src.id and o.shop_id = $1 and o.paid_at is null
       returning o.id, o.status, src.kind),
     ev as (
       insert into order_events (order_id, status)
       select id, status from u
        where not exists (select 1 from order_events e where e.order_id = u.id and e.status = u.status)
       returning 1)
     select (select id from rem) as id, (select count(*)::int from u) as changed`,
    [shopId, JSON.stringify(apply), courier, label, summary.lines, summary.matched, summary.collected, summary.fees, summary.net, issues, JSON.stringify(report)],
  );
  return { id: out[0]?.id, changed: out[0]?.changed ?? 0, summary };
}

/** Valide la forme d'un tableau de lignes envoyé par le navigateur. */
export function cleanRows(v: unknown): string[][] | null {
  if (!Array.isArray(v) || v.length > 3001) return null;
  return v.map((r) => (Array.isArray(r) ? r.slice(0, 40).map((c) => String(c ?? "").slice(0, 200)) : []));
}
