import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { one } from "@/lib/db";
import { bad } from "@/lib/http";

/** Rapport détaillé d'un relevé déjà validé. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return bad("Relevé introuvable.", 404);
  const r = await one<{ report: unknown }>("select report from remittances where id = $1 and shop_id = $2", [id, s.shop.id]);
  if (!r) return bad("Relevé introuvable.", 404);
  return NextResponse.json({ report: typeof r.report === "string" ? JSON.parse(r.report) : r.report });
}
