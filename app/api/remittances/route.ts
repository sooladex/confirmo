import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { bad, body, sameOrigin } from "@/lib/http";
import { applyStatement, cleanRows } from "@/lib/remit";

/** Valide un relevé de livreur : met à jour les commandes et enregistre le relevé. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const b = await body<{ rows?: unknown; courier?: string; label?: string }>(req);
  const rows = cleanRows(b?.rows);
  if (!rows) return bad("Relevé illisible.");
  const courier = String(b?.courier ?? "").trim().slice(0, 60);
  const label = String(b?.label ?? "").trim().slice(0, 120) || `Relevé ${courier} du ${new Date().toLocaleDateString("fr-MA")}`;
  const r = await applyStatement(s.shop.id, rows, courier, label);
  if ("error" in r) return bad(r.error!);
  return NextResponse.json(r);
}
