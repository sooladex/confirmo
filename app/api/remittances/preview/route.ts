import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { bad, body, sameOrigin } from "@/lib/http";
import { cleanRows, previewStatement } from "@/lib/remit";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Origine refusée", 403);
  const s = await requireApi();
  if (s instanceof NextResponse) return s;
  const b = await body<{ rows?: unknown }>(req);
  const rows = cleanRows(b?.rows);
  if (!rows) return bad("Relevé illisible.");
  const r = await previewStatement(s.shop.id, rows);
  if ("error" in r) return bad(r.error!);
  return NextResponse.json(r);
}
