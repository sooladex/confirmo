// Fonctions métier « Pro » (pures, partagées serveur / navigateur) :
// lecture d'un message client, rapprochement des relevés livreurs, code-barres des étiquettes.
import { normPhone, validPhone, type Order } from "./domain";

/* ——————————————————————————— Villes ——————————————————————————— */

/** Villes marocaines et leurs variantes courantes (darija latine, arabe, abréviations). */
const CITY_VARIANTS: Record<string, string[]> = {
  Casablanca: ["casablanca", "casa", "dar el beida", "dar lbida", "dar beida", "الدار البيضاء", "البيضاء", "كازا"],
  Rabat: ["rabat", "rbat", "الرباط"],
  "Salé": ["sale", "sla", "سلا"],
  "Témara": ["temara", "tmara", "تمارة"],
  "Kénitra": ["kenitra", "knitra", "القنيطرة"],
  "Fès": ["fes", "fez", "fas", "فاس"],
  "Meknès": ["meknes", "mknas", "مكناس"],
  Marrakech: ["marrakech", "marrakesh", "mrrakch", "marakech", "مراكش"],
  Agadir: ["agadir", "أكادير", "اكادير"],
  Tanger: ["tanger", "tangier", "tanja", "طنجة"],
  "Tétouan": ["tetouan", "tetuan", "titwan", "تطوان"],
  Oujda: ["oujda", "wjda", "وجدة"],
  Nador: ["nador", "الناظور"],
  "Al Hoceïma": ["al hoceima", "hoceima", "lhoceima", "الحسيمة"],
  "El Jadida": ["el jadida", "jadida", "ljadida", "الجديدة"],
  Safi: ["safi", "asfi", "آسفي", "اسفي"],
  Essaouira: ["essaouira", "souira", "الصويرة"],
  "Béni Mellal": ["beni mellal", "bni mellal", "بني ملال"],
  Khouribga: ["khouribga", "خريبكة"],
  Settat: ["settat", "سطات"],
  Berrechid: ["berrechid", "برشيد"],
  Mohammedia: ["mohammedia", "mohamedia", "lmohammedia", "المحمدية"],
  "Khémisset": ["khemisset", "الخميسات"],
  Taza: ["taza", "تازة"],
  Larache: ["larache", "laarache", "العرائش"],
  "Ksar El Kébir": ["ksar el kebir", "ksar lkbir", "القصر الكبير"],
  Guelmim: ["guelmim", "كلميم"],
  "Laâyoune": ["laayoune", "layoune", "العيون"],
  Dakhla: ["dakhla", "الداخلة"],
  Errachidia: ["errachidia", "rachidia", "الراشيدية"],
  Ouarzazate: ["ouarzazate", "ورزازات"],
  Tiznit: ["tiznit", "تزنيت"],
  Taroudant: ["taroudant", "تارودانت"],
  Inezgane: ["inezgane", "انزكان"],
  "Aït Melloul": ["ait melloul", "ايت ملول"],
  Berkane: ["berkane", "بركان"],
  Taourirt: ["taourirt", "تاوريرت"],
  Guercif: ["guercif", "جرسيف"],
  "Sidi Kacem": ["sidi kacem", "سيدي قاسم"],
  "Sidi Slimane": ["sidi slimane", "سيدي سليمان"],
  "Souk El Arbaa": ["souk el arbaa", "souk larbaa", "سوق الأربعاء"],
  Fnideq: ["fnideq", "الفنيدق"],
  "M'diq": ["mdiq", "m diq", "المضيق"],
  Martil: ["martil", "مرتيل"],
  Chefchaouen: ["chefchaouen", "chaouen", "شفشاون"],
  Ifrane: ["ifrane", "إفران", "افران"],
  Azrou: ["azrou", "أزرو"],
  Midelt: ["midelt", "ميدلت"],
  "Khénifra": ["khenifra", "خنيفرة"],
  "Fquih Ben Salah": ["fquih ben salah", "fkih ben salah", "الفقيه بن صالح"],
  "Kelâat Sraghna": ["kelaat sraghna", "kalaat sraghna", "قلعة السراغنة"],
  Youssoufia: ["youssoufia", "اليوسفية"],
  Benguerir: ["benguerir", "ben guerir", "بنجرير"],
  "Sidi Bennour": ["sidi bennour", "سيدي بنور"],
  Azemmour: ["azemmour", "أزمور"],
  Bouznika: ["bouznika", "بوزنيقة"],
  Skhirat: ["skhirat", "الصخيرات"],
  Tiflet: ["tiflet", "تيفلت"],
  Sefrou: ["sefrou", "صفرو"],
  Zagora: ["zagora", "زاكورة"],
  "Tan-Tan": ["tan tan", "tantan", "طانطان"],
  Ouazzane: ["ouazzane", "وزان"],
  Asilah: ["asilah", "assilah", "أصيلة"],
  "Dar Bouazza": ["dar bouazza", "دار بوعزة"],
  Bouskoura: ["bouskoura", "بوسكورة"],
  "Had Soualem": ["had soualem", "حد السوالم"],
};

const strip = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[''`’\-_.]/g, " ").replace(/\s+/g, " ").trim();

const CITY_INDEX: [string, string][] = Object.entries(CITY_VARIANTS)
  .flatMap(([city, vs]) => vs.map((v) => [strip(v), city] as [string, string]))
  .sort((a, b) => b[0].length - a[0].length); // les variantes longues d'abord (« sidi kacem » avant « sale »)

/** Trouve une ville marocaine dans un texte libre ; renvoie son nom officiel. */
export function findCity(text: string): string {
  const t = ` ${strip(text)} `;
  for (const [v, city] of CITY_INDEX) {
    const isArabic = /[؀-ۿ]/.test(v);
    if (isArabic ? t.includes(v) : new RegExp(`(^|[^a-z0-9])${v.replace(/ /g, "\\s+")}([^a-z0-9]|$)`).test(t)) return city;
  }
  return "";
}

/* ———————————————————— Lecture d'un message client ———————————————————— */

export type ParsedMessage = {
  name: string; phone: string; city: string; address: string; product: string; amount: number | null;
  found: string[];
};

const LABEL = {
  name: /^(?:nom(?:\s+complet)?|name|smiti|smia|ism|الاسم|الإسم|سميتي|client(?:e)?)\s*[:=\-–]?\s*/i,
  address: /^(?:adresse|address|adr|l?3onwan|l?3nwan|العنوان|عنوان)\s*[:=\-–]?\s*/i,
  city: /^(?:ville|city|mdina|lmdina|المدينة)\s*[:=\-–]?\s*/i,
  phone: /^(?:t[ée]l(?:[ée]phone)?|phone|gsm|num(?:[ée]ro)?|nmra|الهاتف|رقم)\s*[:=\-–]?\s*/i,
  product: /^(?:produit|article|product|produits|lmontaj|السلعة|المنتج)\s*[:=\-–]?\s*/i,
  amount: /^(?:prix|montant|total|amount|taman|thaman|الثمن|المبلغ)\s*[:=\-–]?\s*/i,
};
const ADDRESS_HINT = /\b(hay|rue|derb|lot|lotissement|imm(?:euble)?|appt|appartement|avenue|av\.?|bd|boulevard|quartier|qu|res(?:idence)?|cité|cite|douar|n°|num|zanqa|zenka)\b|حي|زنقة|درب|شارع|إقامة|اقامة|عمارة|رقم/i;
const PHONE_RE = /(?:\+|00)?(?:212[\s.\-]*|0)[\s.\-]*([5-7])(?:[\s.\-]*\d){8}/g;

/**
 * Extrait une commande d'un message WhatsApp / Instagram / Facebook collé tel quel.
 * Lignes étiquetées (« Nom : … ») d'abord, puis indices (numéro marocain, montant suivi de DH, ville connue,
 * mots d'adresse). Ce qui n'est pas trouvé reste vide pour que le vendeur le complète.
 */
export function parseMessage(text: string): ParsedMessage {
  const out: ParsedMessage = { name: "", phone: "", city: "", address: "", product: "", amount: null, found: [] };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^[\s>*•\-–]+/, "").trim()).filter(Boolean);

  // 1) lignes étiquetées
  for (const l of lines) {
    for (const [k, re] of Object.entries(LABEL) as [keyof typeof LABEL, RegExp][]) {
      if (!re.test(l)) continue;
      const v = l.replace(re, "").trim();
      if (!v) continue;
      if (k === "amount") { const n = amountIn(v, true); if (n != null && out.amount == null) out.amount = n; }
      else if (k === "phone") { const p = phonesIn(v)[0]; if (p && !out.phone) out.phone = p; }
      else if (k === "city") { if (!out.city) out.city = findCity(v) || v.slice(0, 80); }
      else if (!out[k]) out[k] = v.slice(0, k === "address" ? 300 : 120);
    }
  }

  // 2) indices dans tout le texte
  if (!out.phone) out.phone = phonesIn(text)[0] ?? "";
  if (out.amount == null) out.amount = amountIn(text, false);
  if (!out.city) out.city = findCity(text);
  if (!out.address) {
    const l = lines.find((x) => ADDRESS_HINT.test(x) && !LABEL.name.test(x) && !LABEL.product.test(x));
    if (l) out.address = l.replace(LABEL.address, "").slice(0, 300);
  }
  if (!out.product) {
    // « bghit nkhd lmontre noir », « je veux 2 sacs », « 3afak wa7d robe »…
    const l = lines.map((x) => x.match(/(?:bghit|bghina|baghi|nbghi|bghiti|je veux|je voudrais|je commande|commander|3afak|عافاك|بغيت)\s+(?:nkhd|nakhd|nchri|ntlb|nakhod|ndir|commander|acheter|prendre|wa7d|wahd|واحد|ناخد|نشري)?\s*(.{2,80})/i)).find(Boolean);
    if (l) out.product = l[1].replace(PHONE_RE, " ").replace(/^l(?=[bcdfghjklmnpqrstvwxz])/i, "").replace(/[\s.!?,;]+$/, "").trim();
  }
  if (!out.name) {
    // une ligne courte faite uniquement de lettres (2 à 4 mots) est très probablement le nom
    const l = lines.find((x) => /^[\p{L}' ]{3,60}$/u.test(x) && x.split(/\s+/).length >= 2 && x.split(/\s+/).length <= 4
      && !findCity(x) && !ADDRESS_HINT.test(x) && !/^(salam|slm|bonjour|bonsoir|merci|choukran|wa ?3alaykom|salut|hello|hi)\b/i.test(x));
    if (l) out.name = l;
  }

  out.found = (["name", "phone", "city", "address", "product"] as const).filter((k) => out[k]) as string[];
  if (out.amount != null) out.found.push("amount");
  return out;
}

function phonesIn(text: string): string[] {
  const res: string[] = [];
  for (const m of text.matchAll(PHONE_RE)) {
    const n = normPhone(m[0]);
    if (validPhone(n) && !res.includes(n)) res.push(n);
  }
  return res.map((n) => "0" + n.slice(3));
}

/** Montant : nombre suivi de DH/MAD/درهم (ou n'importe quel nombre si la ligne est étiquetée « prix »). */
function amountIn(text: string, labelled: boolean): number | null {
  const noPhones = text.replace(PHONE_RE, " ");
  const withUnit = [...noPhones.matchAll(/(\d[\d\s.,]{0,8})\s*(?:dhs|dh|mad|drh|dirhams?|درهم|دراهم)(?![a-z])/gi)];
  const pick = withUnit.length ? withUnit[withUnit.length - 1][1] : labelled ? noPhones.match(/\d[\d\s.,]{0,8}/)?.[0] : undefined;
  if (!pick) return null;
  const n = Math.round(parseFloat(pick.replace(/\s/g, "").replace(/[.,](?=\d{3}\b)/g, "").replace(",", ".")));
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? n : null;
}

/* ———————————————————— Relevés des sociétés de livraison ———————————————————— */

export const COURIERS = ["Amana", "Ozon Express", "Sendit", "Cathedis", "Speedaf", "Forcelog", "Livreur perso", "Autre"] as const;

export type StatementLine = {
  line: number; ref: string; tracking: string; phone: string; collected: number | null; fee: number | null; status: "livre" | "retour" | "";
  raw: string;
};

const HEAD: Record<"ref" | "tracking" | "phone" | "collected" | "fee" | "status", string[]> = {
  ref: ["reference", "référence", "ref", "ref commande", "référence commande", "order", "commande", "n commande", "num commande", "code commande", "id commande"],
  tracking: ["tracking", "suivi", "numero de suivi", "numéro de suivi", "n suivi", "code envoi", "code d'envoi", "code colis", "colis", "awb", "barcode", "code barre", "code"],
  phone: ["telephone", "téléphone", "tel", "gsm", "phone", "destinataire tel", "mobile"],
  collected: ["montant encaisse", "montant encaissé", "encaisse", "encaissé", "crbt", "cod", "montant cod", "montant", "prix", "total", "collected", "amount"],
  fee: ["frais", "frais livraison", "frais de livraison", "fees", "fee", "tarif", "commission", "frais retour"],
  status: ["statut", "status", "etat", "état", "resultat", "résultat"],
};

const norm = (s: string) => strip(s).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const num = (v: string) => {
  const t = String(v ?? "").replace(/\s/g, "").replace(/(dh|mad|dhs)$/i, "").replace(",", ".");
  if (!t) return null;
  const n = Math.round(parseFloat(t));
  return Number.isFinite(n) ? n : null;
};
export const statusOf = (v: string): StatementLine["status"] => {
  const s = norm(v ?? "");
  if (/(retour|refus|return|annul|rejet|echec|non livre|injoignable)/.test(s)) return "retour";
  if (/(^| )(livr|deliver|paye|encaiss|regle|succes)|(^| )ok( |$)/.test(s)) return "livre";
  return "";
};

/** Repère les colonnes d'un relevé (tableau CSV déjà découpé), quel que soit le livreur. */
export function readStatement(rows: string[][]): { lines: StatementLine[]; columns: Record<string, string>; error?: string } {
  if (rows.length < 2) return { lines: [], columns: {}, error: "Le relevé doit contenir une ligne d'en-têtes puis au moins une ligne." };
  const head = rows[0].map(norm);
  const idx: Record<string, number> = {};
  const used = new Set<number>();
  // les noms exacts d'abord, puis les correspondances partielles
  for (const pass of ["exact", "partial"] as const) {
    for (const [k, al] of Object.entries(HEAD)) {
      if (idx[k] != null) continue;
      const i = head.findIndex((h, j) => !used.has(j) && al.some((a) => (pass === "exact" ? h === norm(a) : h.includes(norm(a)))));
      if (i >= 0) { idx[k] = i; used.add(i); }
    }
  }
  if (idx.ref == null && idx.tracking == null && idx.phone == null)
    return { lines: [], columns: {}, error: "Colonne introuvable : il faut une référence, un numéro de suivi ou un téléphone pour reconnaître les colis." };
  const get = (r: string[], k: string) => (idx[k] != null ? String(r[idx[k]] ?? "").trim() : "");
  const lines = rows.slice(1).map((r, i) => ({
    line: i + 2,
    ref: get(r, "ref"),
    tracking: get(r, "tracking"),
    phone: get(r, "phone"),
    collected: num(get(r, "collected")),
    fee: num(get(r, "fee")),
    status: statusOf(get(r, "status")),
    raw: r.join(" | ").slice(0, 300),
  }));
  const columns = Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, rows[0][i]]));
  return { lines, columns };
}

export type MatchKind = "ok" | "ecart" | "retour" | "deja" | "inconnu";
export type MatchResult = {
  line: StatementLine; kind: MatchKind; orderId: string | null; ref: string | null;
  expected: number | null; collected: number; fee: number; note: string;
};

const REF_RE = /\bCM-?\d{3,}\b/i;
const OPEN_FOR_PAYMENT = new Set(["expediee", "livree", "retournee", "confirmee"]);

/**
 * Rapproche chaque ligne du relevé d'une commande :
 * référence CM-xxxx (n'importe où dans la ligne) → numéro de suivi → téléphone (+ montant s'il y a plusieurs colis).
 * Une commande n'est utilisée qu'une fois par relevé.
 */
export function reconcile(lines: StatementLine[], orders: Pick<Order, "id" | "ref" | "phone_norm" | "amount" | "status" | "tracking" | "paid_at">[]): MatchResult[] {
  const byRef = new Map(orders.map((o) => [o.ref.toUpperCase(), o]));
  const byTracking = new Map(orders.filter((o) => o.tracking).map((o) => [o.tracking.trim().toUpperCase(), o]));
  const taken = new Set<string>();

  return lines.map((l) => {
    let o: (typeof orders)[number] | undefined;
    const refHit = (l.ref.match(REF_RE) || l.raw.match(REF_RE))?.[0].toUpperCase().replace(/^CM-?/, "CM-");
    if (refHit) o = byRef.get(refHit);
    if (!o && l.tracking) o = byTracking.get(l.tracking.toUpperCase());
    if (!o && l.ref) o = byTracking.get(l.ref.toUpperCase()) ?? byRef.get(l.ref.toUpperCase());
    if (!o && l.phone) {
      const p = normPhone(l.phone);
      const cands = orders.filter((x) => x.phone_norm === p && !taken.has(x.id) && OPEN_FOR_PAYMENT.has(x.status) && !x.paid_at);
      o = cands.length === 1 ? cands[0] : cands.find((x) => l.collected != null && x.amount === l.collected) ?? cands[0];
    }

    const collected = l.collected ?? 0;
    const fee = Math.max(0, l.fee ?? 0);
    if (!o) return { line: l, kind: "inconnu" as const, orderId: null, ref: null, expected: null, collected, fee, note: "Aucune commande ne correspond à cette ligne." };
    if (taken.has(o.id)) return { line: l, kind: "deja" as const, orderId: null, ref: o.ref, expected: o.amount, collected, fee, note: "Ce colis apparaît deux fois dans le relevé." };
    taken.add(o.id);
    if (o.paid_at) return { line: l, kind: "deja" as const, orderId: o.id, ref: o.ref, expected: o.amount, collected, fee, note: "Déjà encaissé dans un relevé précédent." };

    const returned = l.status === "retour" || (l.status === "" && l.collected === 0);
    if (returned) return { line: l, kind: "retour" as const, orderId: o.id, ref: o.ref, expected: o.amount, collected: 0, fee, note: fee ? `Retour, ${fee} DH de frais facturés.` : "Colis retourné." };
    if (l.collected == null) return { line: l, kind: "ok" as const, orderId: o.id, ref: o.ref, expected: o.amount, collected: o.amount, fee, note: "Livré (montant absent du relevé : montant de la commande retenu)." };
    if (collected !== o.amount) {
      const d = collected - o.amount;
      return { line: l, kind: "ecart" as const, orderId: o.id, ref: o.ref, expected: o.amount, collected, fee, note: `${d > 0 ? "+" : ""}${d} DH par rapport à la commande.` };
    }
    return { line: l, kind: "ok" as const, orderId: o.id, ref: o.ref, expected: o.amount, collected, fee, note: "Montant conforme." };
  });
}

export function summarize(res: MatchResult[]) {
  const s = { lines: res.length, matched: 0, ok: 0, ecart: 0, retour: 0, deja: 0, inconnu: 0, collected: 0, fees: 0, diff: 0 };
  for (const r of res) {
    s[r.kind]++;
    if (r.orderId && r.kind !== "deja") s.matched++;
    if (r.kind === "ok" || r.kind === "ecart") s.collected += r.collected;
    if (r.kind !== "deja" && r.kind !== "inconnu") s.fees += r.fee;
    if (r.kind === "ecart") s.diff += r.collected - (r.expected ?? 0);
  }
  return { ...s, net: s.collected - s.fees };
}

/* ———————————————————— Code-barres Code 128 (jeu B) ———————————————————— */

const C128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
  "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 " +
  "232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 " +
  "313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 " +
  "111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 " +
  "114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112"
).split(" ");

/** Largeurs des barres et espaces (alternés, en commençant par une barre) pour un texte ASCII imprimable. */
export function code128(text: string): number[] {
  const vals = [104]; // Start B
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error("Code 128-B : caractère non pris en charge");
    vals.push(c - 32);
  }
  const check = vals.reduce((s, v, i) => s + v * (i === 0 ? 1 : i), 0) % 103;
  vals.push(check, 106);
  return vals.flatMap((v) => C128[v].split("").map(Number));
}
