"use client";
// Onglets « Pro » : commande depuis un message, expédition, encaissements, analyse.
import { useMemo, useState } from "react";
import type { Order } from "@/lib/domain";
import { COURIERS, parseMessage, summarize, type MatchKind, type MatchResult } from "@/lib/pro";
import { api, copy, csvCell, dt, fmt, parseCSV, type Act, type State } from "./ui";

const DAY = 86400e3;
const days = (iso: string | null) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / DAY) : 0);

/** Argent attendu des livreurs : colis livrés non réglés + colis en route. */
export function cashAtCouriers(orders: Order[]) {
  const delivered = orders.filter((o) => o.status === "livree" && !o.paid_at);
  const transit = orders.filter((o) => o.status === "expediee" && !o.paid_at);
  return {
    delivered, transit,
    deliveredAmount: delivered.reduce((s, o) => s + o.amount, 0),
    transitAmount: transit.reduce((s, o) => s + o.amount, 0),
    oldest: Math.max(0, ...delivered.map((o) => days(o.events.find((e) => e.status === "livree")?.at ?? o.shipped_at ?? o.created_at))),
  };
}

/* ———————————————————— Commande depuis un message ———————————————————— */

const SAMPLE_MSG = `Salam, bghit nkhd lmontre noir
Smiti Hamza Benali
0661 23 45 67
Hay Salam, rue 7, n° 23, Salé
Taman 349 dh`;

export function PasteMessage({ act, done }: { act: Act; done: () => void }) {
  const [text, setText] = useState("");
  const [source, setSource] = useState("whatsapp");
  const parsed = useMemo(() => (text.trim() ? parseMessage(text) : null), [text]);
  const missing = parsed ? (["name", "phone", "city", "address", "amount"] as const).filter((k) => !parsed.found.includes(k)) : [];
  const LABELS = { name: "nom", phone: "téléphone", city: "ville", address: "adresse", amount: "montant" };

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    const r = await act(() => api("/api/orders", "POST", { ...data, source }), "Commande ajoutée");
    if (r) { setText(""); done(); }
  }

  return (
    <div className="card">
      <h2>Coller un message client</h2>
      <p className="hint">Copiez la conversation WhatsApp, Instagram ou Facebook telle quelle, en darija, en français ou en arabe. Confirmo repère le numéro, la ville, l'adresse, le nom et le montant : vous vérifiez, puis vous ajoutez.</p>
      <div className="seg" role="group" aria-label="Provenance">
        {[["whatsapp", "WhatsApp"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["tiktok", "TikTok"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={source === k} onClick={() => setSource(k)}>{l}</button>
        ))}
      </div>
      <textarea id="paste" className="input" placeholder={SAMPLE_MSG} value={text} onChange={(e) => setText(e.target.value)} aria-label="Message du client" />
      {!text && <button type="button" className="btn" onClick={() => setText(SAMPLE_MSG)}>Essayer avec un exemple</button>}
      {parsed && (
        <form onSubmit={add} key={text} className="grid2" style={{ alignItems: "end" }}>
          <label className="field">Nom du client<input name="name" defaultValue={parsed.name} required /></label>
          <label className="field">Téléphone<input name="phone" defaultValue={parsed.phone} inputMode="tel" required /></label>
          <label className="field">Ville<input name="city" defaultValue={parsed.city} /></label>
          <label className="field">Adresse<input name="address" defaultValue={parsed.address} /></label>
          <label className="field">Produit<input name="product" defaultValue={parsed.product} /></label>
          <label className="field">Montant à encaisser (DH)<input name="amount" type="number" min={0} defaultValue={parsed.amount ?? ""} /></label>
          <div style={{ gridColumn: "1 / -1", display: "grid", gap: 8 }}>
            {missing.length > 0 && <p className="hint" role="status">À compléter : {missing.map((k) => LABELS[k]).join(", ")}.</p>}
            <div className="actions"><button className="btn primary">Ajouter la commande</button></div>
          </div>
        </form>
      )}
    </div>
  );
}

/* ———————————————————— Expédition ———————————————————— */

export function Shipping({ st, act, toast }: { st: State; act: Act; toast: (m: string) => void }) {
  const [courier, setCourier] = useState<string>(COURIERS[0]);
  const [trk, setTrk] = useState("");
  const list = st.orders.filter((o) => o.status === "confirmee");
  const noTracking = st.orders.filter((o) => o.status === "expediee" && !o.tracking);
  const head = ["Reference", "Destinataire", "Telephone", "Ville", "Adresse", "Produit", "Montant_COD_DH", "Livreur"];
  const text = list.length
    ? [head.join(";"), ...list.map((o) => [o.ref, o.name, /^212\d{9}$/.test(o.phone_norm) ? "0" + o.phone_norm.slice(3) : o.phone, o.city, o.address, o.product, o.amount, courier].map(csvCell).join(";"))].join("\n")
    : "Aucune commande confirmée pour l'instant.";

  async function importTracking() {
    const rows = parseCSV(trk);
    const data = rows
      .map((r) => {
        const ref = r.find((c) => /^\s*CM-?\d+\s*$/i.test(c));
        const tracking = r.find((c) => c !== ref && c.trim().length >= 4 && !/^(ref|reference|référence|suivi|tracking)/i.test(c.trim()));
        return ref && tracking ? { ref, tracking } : null;
      })
      .filter(Boolean);
    if (!data.length) return toast("Aucune ligne reconnue : une référence CM-xxxx et un numéro de suivi par ligne.");
    const r = await act(() => api("/api/orders/tracking", "POST", { rows: data }), (r) => `${r.updated} numéro(s) de suivi enregistré(s)`);
    if (r) setTrk("");
  }

  return (
    <section className="panel">
      <div className="card">
        <h2>Colis à expédier ({list.length})</h2>
        <p className="hint">Toutes les commandes <strong>confirmées</strong>. Choisissez le livreur, imprimez les étiquettes ou copiez le bordereau CSV pour son outil d'import, puis marquez les colis comme expédiés.</p>
        <label className="field" style={{ maxWidth: 260 }}>Société de livraison
          <select id="courier" value={courier} onChange={(e) => setCourier(e.target.value)}>
            {COURIERS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="actions">
          <a className={`btn primary${list.length ? "" : " disabled"}`} aria-disabled={!list.length}
            href={list.length ? `/app/etiquettes?courier=${encodeURIComponent(courier)}` : undefined} target="_blank" rel="noopener">
            Imprimer les étiquettes</a>
          <button className="btn" disabled={!list.length} onClick={() => copy(text, toast, "CSV copié")}>Copier le bordereau CSV</button>
          <button className="btn" disabled={!list.length}
            onClick={() => act(() => api("/api/orders/ship", "POST", { courier }), (r) => `${r.shipped} colis marqué(s) expédié(s) chez ${courier}`)}>
            Marquer comme expédiés</button>
        </div>
        <details>
          <summary className="hint" style={{ cursor: "pointer" }}>Voir le bordereau CSV</summary>
          <textarea id="csvOut" className="input" readOnly value={text} aria-label="CSV à copier" />
        </details>
      </div>
      <div className="card">
        <h2>Numéros de suivi</h2>
        <p className="hint">Collez les numéros donnés par le livreur, une ligne par colis : <span className="mono">CM-1001;AB123456789MA</span>. Un copier-coller depuis Excel fonctionne aussi. Ils servent à reconnaître les colis dans les relevés de paiement.</p>
        {noTracking.length > 0 && <p className="hint">{noTracking.length} colis expédié(s) sans numéro de suivi.</p>}
        <textarea id="trk" className="input" value={trk} onChange={(e) => setTrk(e.target.value)} placeholder={"CM-1001;AB123456789MA\nCM-1002;AB123456790MA"} aria-label="Numéros de suivi" />
        <div className="actions"><button className="btn primary" disabled={!trk.trim()} onClick={importTracking}>Enregistrer les numéros</button></div>
      </div>
    </section>
  );
}

/* ———————————————————— Encaissements ———————————————————— */

const KIND: Record<MatchKind, { label: string; color: string }> = {
  ok: { label: "Payé", color: "var(--ok)" },
  ecart: { label: "Écart", color: "var(--bad)" },
  retour: { label: "Retour", color: "var(--warn)" },
  deja: { label: "Déjà traité", color: "var(--muted)" },
  inconnu: { label: "Inconnu", color: "var(--info)" },
};

const SAMPLE_STATEMENT = `Code envoi;Référence;Téléphone;Statut;Montant encaissé;Frais
AB100200300MA;CM-1001;0661234567;Livré;349;35
AB100200301MA;CM-1002;0712345678;Retourné;0;20`;

type Preview = { columns: Record<string, string>; results: MatchResult[]; summary: ReturnType<typeof summarize> };

export function Cash({ st, act, toast }: { st: State; act: Act; toast: (m: string) => void }) {
  const [courier, setCourier] = useState<string>(COURIERS[0]);
  const [csv, setCsv] = useState("");
  const [prev, setPrev] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ id: string; rows: any[] } | null>(null);
  const c = cashAtCouriers(st.orders);
  const month = Date.now() - 30 * DAY;
  const paid30 = st.orders.filter((o) => o.paid_at && Date.parse(o.paid_at) >= month);
  const collected30 = paid30.reduce((s, o) => s + (o.paid_amount ?? 0), 0);
  const fees30 = paid30.reduce((s, o) => s + (o.courier_fee ?? 0), 0);
  const gaps = st.orders.filter((o) => o.paid_at && o.paid_amount != null && o.status === "livree" && o.paid_amount !== o.amount);

  const perCourier = useMemo(() => {
    const m = new Map<string, { n: number; amount: number; oldest: number; transit: number }>();
    for (const o of [...c.delivered, ...c.transit]) {
      const k = o.courier || "Non précisé";
      const e = m.get(k) ?? { n: 0, amount: 0, oldest: 0, transit: 0 };
      if (o.status === "livree") { e.n++; e.amount += o.amount; e.oldest = Math.max(e.oldest, days(o.events.find((x) => x.status === "livree")?.at ?? o.shipped_at)); }
      else e.transit++;
      m.set(k, e);
    }
    return [...m].sort((a, b) => b[1].amount - a[1].amount);
  }, [c]);

  async function analyse(text = csv) {
    const rows = parseCSV(text);
    setBusy(true);
    try { setPrev(await api("/api/remittances/preview", "POST", { rows })); }
    catch (e: any) { toast(e.message); setPrev(null); }
    setBusy(false);
  }

  async function validate() {
    setBusy(true);
    const r = await act(() => api("/api/remittances", "POST", { rows: parseCSV(csv), courier }),
      (r) => `Relevé validé : ${r.changed} commande(s) mises à jour, ${fmt(r.summary.net)} DH nets`);
    setBusy(false);
    if (r) { setCsv(""); setPrev(null); }
  }

  async function openReport(id: string) {
    if (report?.id === id) return setReport(null);
    try { setReport({ id, rows: (await api(`/api/remittances/${id}`)).report }); } catch (e: any) { toast(e.message); }
  }

  return (
    <section className="panel">
      <div className="kpis">
        <div className={`kpi${c.oldest > 10 ? " alert" : ""}`}><span className="lab">Chez les livreurs</span><span className="val">{fmt(c.deliveredAmount)} DH</span><span className="sub">{c.delivered.length} colis livrés pas encore payés{c.oldest ? ` · le plus ancien : ${c.oldest} j` : ""}</span></div>
        <div className="kpi"><span className="lab">En route</span><span className="val">{fmt(c.transitAmount)} DH</span><span className="sub">{c.transit.length} colis expédiés</span></div>
        <div className="kpi"><span className="lab">Encaissé sur 30 jours</span><span className="val">{fmt(collected30 - fees30)} DH</span><span className="sub">{fmt(collected30)} DH encaissés − {fmt(fees30)} DH de frais</span></div>
        <div className={`kpi${gaps.length ? " alert" : ""}`}><span className="lab">Écarts de montant</span><span className="val">{gaps.length}</span><span className="sub">{gaps.length ? `${fmt(gaps.reduce((s, o) => s + (o.paid_amount! - o.amount), 0))} DH de différence` : "aucun colis payé au mauvais montant"}</span></div>
      </div>

      {perCourier.length > 0 && (
        <div className="tablebox">
          <table style={{ minWidth: 520 }}>
            <thead><tr><th>Livreur</th><th className="num">Livrés non payés</th><th className="num">Montant dû</th><th className="num">Plus ancien</th><th className="num">En route</th></tr></thead>
            <tbody>{perCourier.map(([k, e]) => (
              <tr key={k}><td><strong>{k}</strong></td><td className="num">{e.n}</td><td className="num">{fmt(e.amount)} DH</td>
                <td className="num" style={{ color: e.oldest > 10 ? "var(--bad)" : undefined }}>{e.n ? `${e.oldest} j` : "—"}</td><td className="num">{e.transit}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <div className="card">
        <h2>Rapprocher un relevé de paiement</h2>
        <p className="hint">Quand le livreur vous verse l'argent, il envoie un relevé (Excel ou CSV). Collez-le ici : Confirmo retrouve chaque colis par sa référence, son numéro de suivi ou le téléphone, vérifie le montant, marque les colis payés et les retours, et vous montre les écarts.</p>
        <div className="toolbar">
          <label className="field" style={{ minWidth: 220 }}>Livreur
            <select id="cash_courier" value={courier} onChange={(e) => setCourier(e.target.value)}>{COURIERS.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
        </div>
        <textarea id="statement" className="input" value={csv} onChange={(e) => { setCsv(e.target.value); setPrev(null); }} placeholder={SAMPLE_STATEMENT} aria-label="Relevé du livreur" />
        <div className="actions">
          <button className="btn primary" disabled={!csv.trim() || busy} onClick={() => analyse()}>{busy && !prev ? "Analyse…" : "Analyser le relevé"}</button>
          <label className="btn">Choisir un fichier .csv
            <input type="file" accept=".csv,.txt,text/csv" hidden onChange={(e) => {
              const f = e.target.files?.[0]; if (!f) return;
              const rd = new FileReader();
              rd.onload = () => { const t = String(rd.result); setCsv(t); analyse(t); };
              rd.readAsText(f);
            }} />
          </label>
          {!csv && <button className="btn" onClick={() => setCsv(SAMPLE_STATEMENT)}>Voir un exemple</button>}
        </div>
        <p className="hint">Fichier Excel : ouvrez-le, sélectionnez tout le tableau (Ctrl + A), copiez et collez ici.</p>

        {prev && (
          <div className="panel">
            <p className="hint">Colonnes reconnues : {Object.entries(prev.columns).map(([k, v]) => `${({ ref: "référence", tracking: "suivi", phone: "téléphone", collected: "montant", fee: "frais", status: "statut" } as any)[k]} = « ${v} »`).join(", ")}.</p>
            <div className="legend" style={{ fontSize: 14 }}>
              {(Object.keys(KIND) as MatchKind[]).filter((k) => prev.summary[k]).map((k) => (
                <span key={k}><i style={{ background: KIND[k].color }} />{KIND[k].label} <b className="mono">{prev.summary[k]}</b></span>
              ))}
              <span>Net à recevoir <b className="mono">{fmt(prev.summary.net)} DH</b> ({fmt(prev.summary.collected)} − {fmt(prev.summary.fees)} de frais)</span>
            </div>
            <div className="tablebox">
              <table>
                <thead><tr><th>Ligne</th><th>Commande</th><th>Résultat</th><th className="num">Attendu</th><th className="num">Encaissé</th><th className="num">Frais</th><th>Détail</th></tr></thead>
                <tbody>{prev.results.map((r) => (
                  <tr key={r.line.line}>
                    <td className="mono">{r.line.line}</td><td className="mono">{r.ref ?? r.line.ref ?? "—"}</td>
                    <td><span className="pill" style={{ color: KIND[r.kind].color }}>{KIND[r.kind].label}</span></td>
                    <td className="num">{r.expected != null ? fmt(r.expected) : "—"}</td><td className="num">{fmt(r.collected)}</td><td className="num">{fmt(r.fee)}</td>
                    <td className="hint" style={{ fontSize: 12.5 }}>{r.note}{r.kind === "inconnu" ? <><br /><span className="mono">{r.line.raw}</span></> : null}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="actions">
              <button className="btn primary" disabled={busy || !prev.summary.matched} onClick={validate}>Valider : {prev.summary.ok + prev.summary.ecart} payé(s), {prev.summary.retour} retour(s)</button>
              <button className="btn" onClick={() => setPrev(null)}>Annuler</button>
            </div>
            {prev.summary.ecart > 0 && <p className="hint">Les écarts sont enregistrés avec le montant réellement versé : réclamez la différence au livreur avec la référence du colis.</p>}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Relevés validés</h2>
        {st.remittances.length ? (
          <div className="tablebox">
            <table style={{ minWidth: 620 }}>
              <thead><tr><th>Date</th><th>Relevé</th><th className="num">Colis</th><th className="num">Encaissé</th><th className="num">Frais</th><th className="num">Net</th><th>Écarts</th></tr></thead>
              <tbody>{st.remittances.map((r) => (
                <tr key={r.id} className="row" tabIndex={0} onClick={() => openReport(r.id)} onKeyDown={(e) => e.key === "Enter" && openReport(r.id)}>
                  <td>{dt(r.created_at)}</td><td>{r.label}</td><td className="num">{r.matched}/{r.lines}</td>
                  <td className="num">{fmt(r.collected)}</td><td className="num">{fmt(r.fees)}</td><td className="num"><strong>{fmt(r.net)}</strong></td>
                  <td>{r.issues ? <span className="pill" style={{ color: "var(--bad)" }}>{r.issues} à vérifier</span> : <span className="pill" style={{ color: "var(--ok)" }}>Aucun</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="hint">Aucun relevé pour l'instant. Le premier relevé que vous validez apparaîtra ici.</p>}
        {report && (
          <div className="tablebox">
            <table>
              <thead><tr><th>Ligne</th><th>Commande</th><th>Résultat</th><th className="num">Encaissé</th><th>Détail</th></tr></thead>
              <tbody>{report.rows.map((r: any) => (
                <tr key={r.line}><td className="mono">{r.line}</td><td className="mono">{r.ref ?? "—"}</td>
                  <td><span className="pill" style={{ color: KIND[r.kind as MatchKind].color }}>{KIND[r.kind as MatchKind].label}</span></td>
                  <td className="num">{fmt(r.collected)}</td><td className="hint" style={{ fontSize: 12.5 }}>{r.note}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

/* ———————————————————— Analyse ———————————————————— */

type Agg = { key: string; orders: number; confirmed: number; delivered: number; returned: number; revenue: number; cost: number };

export function Stats({ st }: { st: State }) {
  const [dim, setDim] = useState<"product" | "city" | "courier" | "source">("product");
  const { ship_fee, return_fee, ad_cost } = st.shop;
  const rows = useMemo(() => {
    const m = new Map<string, Agg>();
    for (const o of st.orders) {
      const key = (dim === "courier" ? o.courier || "Non expédié" : (o as any)[dim]) || "—";
      const a = m.get(key) ?? { key, orders: 0, confirmed: 0, delivered: 0, returned: 0, revenue: 0, cost: 0 };
      a.orders++;
      if (["confirmee", "expediee", "livree", "retournee"].includes(o.status)) a.confirmed++;
      a.cost += ad_cost;
      if (o.status === "livree") {
        a.delivered++;
        a.revenue += o.paid_amount ?? o.amount;
        a.cost += o.courier_fee ?? ship_fee;
      }
      if (o.status === "retournee") { a.returned++; a.cost += o.courier_fee ?? ship_fee + return_fee; }
      if (o.status === "expediee") a.cost += ship_fee;
      m.set(key, a);
    }
    return [...m.values()].sort((a, b) => b.orders - a.orders);
  }, [st, dim, ship_fee, return_fee, ad_cost]);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");

  if (!st.orders.length) return <div className="card empty"><h2>Pas encore de données</h2><p className="hint">L'analyse apparaît dès vos premières commandes.</p></div>;
  return (
    <section className="panel">
      <div className="card">
        <h2>Ce qui rapporte, et ce qui coûte</h2>
        <p className="hint">Marge avant coût du produit = montants encaissés − pub (coût moyen × commandes) − frais de livraison et de retour. Les frais réels des relevés remplacent vos frais par défaut quand ils existent. Réglez vos coûts dans « Réglages ».</p>
        <div className="seg" role="group" aria-label="Regrouper par">
          {([["product", "Produit"], ["city", "Ville"], ["courier", "Livreur"], ["source", "Provenance"]] as const).map(([k, l]) => (
            <button key={k} aria-pressed={dim === k} onClick={() => setDim(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="tablebox">
        <table>
          <thead><tr><th>{({ product: "Produit", city: "Ville", courier: "Livreur", source: "Provenance" })[dim]}</th><th className="num">Commandes</th><th className="num">Confirmation</th><th className="num">Livraison</th><th className="num">Encaissé</th><th className="num">Coûts</th><th className="num">Marge</th></tr></thead>
          <tbody>{rows.map((a) => {
            const margin = a.revenue - a.cost;
            return (
              <tr key={a.key}>
                <td><strong>{a.key}</strong></td><td className="num">{a.orders}</td>
                <td className="num">{pct(a.confirmed, a.orders)}</td><td className="num">{pct(a.delivered, a.delivered + a.returned)}</td>
                <td className="num">{fmt(a.revenue)}</td><td className="num">{fmt(a.cost)}</td>
                <td className="num" style={{ color: margin < 0 ? "var(--bad)" : "var(--ok)", fontWeight: 600 }}>{fmt(margin)} DH</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

/* ———————————————————— Sections du panneau de commande ———————————————————— */

export function ShipPaySections({ o, act }: { o: Order; act: Act }) {
  const shippedOrLater = ["expediee", "livree", "retournee"].includes(o.status);
  const canPay = ["expediee", "livree"].includes(o.status) && !o.paid_at;

  async function saveShip(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    await act(() => api(`/api/orders/${o.id}`, "PATCH", d), "Expédition enregistrée");
  }
  async function pay(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    await act(() => api(`/api/orders/${o.id}`, "PATCH", d), "Encaissement enregistré");
  }

  return (
    <>
      {(shippedOrLater || o.status === "confirmee") && (
        <form className="sec" onSubmit={saveShip} key={`s${o.courier}${o.tracking}`}>
          <h3>Expédition</h3>
          <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="field">Livreur
              <select name="courier" defaultValue={o.courier}>
                <option value="">—</option>{COURIERS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="field">N° de suivi<input name="tracking" defaultValue={o.tracking} /></label>
          </div>
          <div className="actions">
            <button className="btn">Enregistrer</button>
            {o.status === "confirmee" && <a className="btn" href={`/app/etiquettes?ids=${o.id}`} target="_blank" rel="noopener">Imprimer l'étiquette</a>}
          </div>
          {o.shipped_at && <p className="hint">Expédiée il y a {days(o.shipped_at)} jour(s).</p>}
        </form>
      )}
      {shippedOrLater && (
        <div className="sec">
          <h3>Encaissement</h3>
          {o.paid_at ? (
            <>
              <p>
                {o.status === "retournee" ? "Retour réglé" : <>Payé <strong className="mono">{fmt(o.paid_amount ?? 0)} DH</strong></>}
                {o.courier_fee ? <> · frais {fmt(o.courier_fee)} DH</> : null} · {dt(o.paid_at)}
              </p>
              {o.paid_amount != null && o.status === "livree" && o.paid_amount !== o.amount && (
                <p className="err">Écart de {fmt(o.paid_amount - o.amount)} DH avec la commande ({fmt(o.amount)} DH).</p>
              )}
              <div className="actions"><button className="btn" onClick={() => act(() => api(`/api/orders/${o.id}`, "PATCH", { unpaid: true }), "Encaissement annulé")}>Annuler l'encaissement</button></div>
            </>
          ) : canPay ? (
            <form onSubmit={pay} className="grid2" style={{ gridTemplateColumns: "1fr 1fr auto", alignItems: "end" }}>
              <label className="field">Montant reçu (DH)<input name="paid_amount" type="number" min={0} defaultValue={o.amount} required /></label>
              <label className="field">Frais livreur (DH)<input name="courier_fee" type="number" min={0} defaultValue={0} /></label>
              <button className="btn primary">Marquer payé</button>
            </form>
          ) : <p className="hint">Pas d'encaissement pour ce colis.</p>}
          {!o.paid_at && o.status === "livree" && <p className="hint">Livré il y a {days(o.events.find((e) => e.status === "livree")?.at ?? o.shipped_at)} jour(s), toujours pas payé par le livreur.</p>}
        </div>
      )}
    </>
  );
}
