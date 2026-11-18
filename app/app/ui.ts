"use client";
// Petits utilitaires partagés par les onglets du tableau de bord.
import type { BlacklistEntry, Order, Remittance, Shop } from "@/lib/domain";

export type State = { email: string; shop: Shop; orders: Order[]; blacklist: BlacklistEntry[]; remittances: Remittance[] };
export type Act = (fn: () => Promise<any>, ok?: string | ((r: any) => string)) => Promise<any>;

export const fmt = (n: number) => new Intl.NumberFormat("fr-MA").format(Math.round(n));
export const dt = (s: string) => new Date(s).toLocaleString("fr-MA", { dateStyle: "short", timeStyle: "short" });
export const LEVEL = {
  high: { label: "Élevé", color: "var(--bad)" },
  mid: { label: "Moyen", color: "var(--warn)" },
  low: { label: "Faible", color: "var(--ok)" },
};

export async function api(path: string, method = "GET", data?: unknown) {
  const res = await fetch(path, {
    method,
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) { window.location.href = "/login"; throw new Error(j.error); }
  if (!res.ok) throw new Error(j.error || "Une erreur est survenue. Réessayez.");
  return j;
}


export async function copy(text: string, toast: (m: string) => void, ok: string) {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { toast("Copie refusée : sélectionnez le texte et copiez-le."); }
}


export function parseCSV(txt: string): string[][] {
  txt = txt.replace(/^\uFEFF/, "").trim();
  if (!txt) return [];
  const first = txt.split("\n")[0];
  // Tabulation (copier-coller depuis Excel), sinon point-virgule ou virgule selon l'en-tête
  const sep = first.includes("\t") ? "\t" : (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", inQ = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (inQ) {
      if (ch === '"' && txt[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && txt[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  row.push(cell); rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim()));
}


export const csvCell = (v: unknown) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
