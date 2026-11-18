"use client";
import { useEffect, useState } from "react";
import { prettyPhone, type Order } from "@/lib/domain";
import { code128 } from "@/lib/pro";
import { api, fmt, type State } from "../ui";

function Barcode({ value }: { value: string }) {
  const widths = code128(value);
  const total = widths.reduce((a, b) => a + b, 0);
  let x = 0;
  return (
    <svg className="bc" viewBox={`0 0 ${total} 40`} preserveAspectRatio="none" role="img" aria-label={`Code-barres ${value}`}>
      {widths.map((w, i) => {
        const r = i % 2 === 0 ? <rect key={i} x={x} y={0} width={w} height={40} /> : null;
        x += w;
        return r;
      })}
    </svg>
  );
}

/** Étiquettes A6 (4 par page A4) pour les colis confirmés, ou pour les commandes passées dans ?ids=… */
export default function Labels() {
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState("");
  const [params, setParams] = useState<{ ids: string[]; courier: string }>({ ids: [], courier: "" });

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setParams({ ids: (p.get("ids") ?? "").split(",").filter(Boolean), courier: p.get("courier") ?? "" });
    api("/api/state").then(setSt).catch((e) => setErr(e.message));
  }, []);

  if (err) return <p className="lb-msg">{err}</p>;
  if (!st) return <p className="lb-msg">Préparation des étiquettes…</p>;

  const list: Order[] = params.ids.length
    ? st.orders.filter((o) => params.ids.includes(o.id))
    : st.orders.filter((o) => o.status === "confirmee");

  return (
    <>
      <div className="lb-bar">
        <a href="/app" className="lb-back">← Retour</a>
        <span>{list.length} étiquette{list.length > 1 ? "s" : ""}{params.courier ? ` · ${params.courier}` : ""} · format A6, 4 par page A4</span>
        <button className="btn primary" onClick={() => window.print()} disabled={!list.length}>Imprimer</button>
      </div>
      {!list.length && <p className="lb-msg">Aucune commande confirmée à étiqueter.</p>}
      <main className="sheet">
        {list.map((o) => (
          <article className="label" key={o.id}>
            <header>
              <strong>{st.shop.name}</strong>
              <span>{params.courier || o.courier || "Livreur"}</span>
            </header>
            <div className="to">
              <span className="k">Destinataire</span>
              <p className="name">{o.name}</p>
              <p className="phone">{prettyPhone(o.phone)}</p>
              <p className="city">{o.city || "Ville à préciser"}</p>
              <p className="addr">{o.address || "—"}</p>
            </div>
            <div className="cod">
              <span className="k">À encaisser</span>
              <span className="amt">{fmt(o.amount)} DH</span>
            </div>
            <p className="prod"><span className="k">Contenu</span> {o.product}</p>
            <footer>
              <Barcode value={o.ref} />
              <span className="ref">{o.ref}{o.tracking ? ` · ${o.tracking}` : ""}</span>
            </footer>
          </article>
        ))}
      </main>
    </>
  );
}
