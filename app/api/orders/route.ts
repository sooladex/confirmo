import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { cleanIncoming } from "@/lib/domain";
import { bad, body, sameOrigin } from "@/lib/http";
import { insertOrders } from "@/lib/orders";

/** Ajout manuel d'une commande. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const b = (await body<any>(req)) ?? {};
  const o = cleanIncoming(b);
  if (!o) return bad("Indiquez au moins un nom ou un téléphone.");
  const source = ["whatsapp", "instagram", "facebook", "tiktok", "telephone"].includes(b.source) ? b.source : "manuel";
  const n = await insertOrders(s.shop.id, [o], source);
  return NextResponse.json({ inserted: n });
}
