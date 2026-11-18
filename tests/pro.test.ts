import { describe, expect, it } from "vitest";
import { code128, findCity, parseMessage, readStatement, reconcile, statusOf, summarize } from "../lib/pro";

describe("findCity", () => {
  it("reconnaît les variantes", () => {
    expect(findCity("livraison casa maarif")).toBe("Casablanca");
    expect(findCity("ana f sla")).toBe("Salé");
    expect(findCity("Fès")).toBe("Fès");
    expect(findCity("مراكش")).toBe("Marrakech");
    expect(findCity("Sidi Kacem centre")).toBe("Sidi Kacem");
    expect(findCity("rien ici")).toBe("");
  });
  it("ne confond pas un mot qui contient une ville", () => {
    expect(findCity("casablancaise")).toBe("");
  });
});

describe("parseMessage", () => {
  it("lit un message darija sans étiquettes", () => {
    const p = parseMessage("Salam, bghit nkhd lmontre noir\nHamza Benali\n0661 23 45 67\nHay Salam, rue 7, n° 23, Salé\nTaman 349 dh");
    expect(p.phone).toBe("0661234567");
    expect(p.city).toBe("Salé");
    expect(p.amount).toBe(349);
    expect(p.name).toBe("Hamza Benali");
    expect(p.address).toContain("Hay Salam");
    expect(p.product).toBe("montre noir");
  });
  it("lit le produit d'une demande en français sans casser les mots en l", () => {
    expect(parseMessage("Bonjour je veux les lunettes noires").product).toBe("les lunettes noires");
    expect(parseMessage("bghit lsac lkahl 0661234567").product).toBe("sac lkahl");
  });
  it("lit un message étiqueté en français", () => {
    const p = parseMessage("Nom : Salma Idrissi\nTél : +212 7 12 34 56 78\nVille : Fes\nAdresse : Saiss, lot 4\nProduit : Sac cuir\nPrix : 290");
    expect(p).toMatchObject({ name: "Salma Idrissi", phone: "0712345678", city: "Fès", address: "Saiss, lot 4", product: "Sac cuir", amount: 290 });
  });
  it("ne prend pas le téléphone pour un montant", () => {
    const p = parseMessage("0661234567\nAgadir");
    expect(p.amount).toBeNull();
    expect(p.found).not.toContain("amount");
  });
  it("lit l'arabe", () => {
    const p = parseMessage("الاسم: يوسف العلمي\n0677889900\nحي النهضة زنقة 5 الرباط\n450 درهم");
    expect(p.name).toBe("يوسف العلمي");
    expect(p.city).toBe("Rabat");
    expect(p.amount).toBe(450);
    expect(p.phone).toBe("0677889900");
  });
  it("gère les montants avec séparateur de milliers", () => {
    expect(parseMessage("total 1 250 DH").amount).toBe(1250);
    expect(parseMessage("1.250 dh").amount).toBe(1250);
  });
});

describe("statusOf", () => {
  it("classe les statuts", () => {
    expect(statusOf("Livré")).toBe("livre");
    expect(statusOf("DELIVERED")).toBe("livre");
    expect(statusOf("Retourné")).toBe("retour");
    expect(statusOf("Non livré")).toBe("retour");
    expect(statusOf("Refusé par le client")).toBe("retour");
    expect(statusOf("En cours")).toBe("");
    expect(statusOf("book")).toBe("");
  });
});

const order = (o: Partial<any>) => ({ id: o.ref, ref: "CM-1", phone_norm: "212661234567", amount: 300, status: "expediee", tracking: "", paid_at: null, ...o });

describe("readStatement + reconcile", () => {
  const orders = [
    order({ ref: "CM-1001", amount: 349, tracking: "AB1MA" }),
    order({ ref: "CM-1002", amount: 290, phone_norm: "212712345678" }),
    order({ ref: "CM-1003", amount: 500, phone_norm: "212600000003" }),
    order({ ref: "CM-1004", amount: 120, paid_at: "2026-01-01T00:00:00Z" }),
    order({ ref: "CM-1005", amount: 199, phone_norm: "212655555555", status: "livree" }),
  ];

  it("reconnaît les colonnes de n'importe quel livreur", () => {
    const st = readStatement([["Code envoi", "Référence", "Téléphone", "Statut", "Montant encaissé", "Frais"], ["X", "CM-1001", "", "Livré", "349", "35"]]);
    expect(st.columns).toEqual({ ref: "Référence", tracking: "Code envoi", phone: "Téléphone", collected: "Montant encaissé", fee: "Frais", status: "Statut" });
    expect(st.lines[0]).toMatchObject({ ref: "CM-1001", collected: 349, fee: 35, status: "livre" });
  });

  it("refuse un relevé sans colonne d'identification", () => {
    expect(readStatement([["Montant"], ["10"]]).error).toBeTruthy();
  });

  it("classe chaque ligne", () => {
    const st = readStatement([
      ["Tracking", "Reference", "Tel", "Statut", "CRBT", "Frais"],
      ["AB1MA", "", "", "Livré", "349", "35"], // par suivi → conforme
      ["", "", "0712345678", "Retourné", "0", "20"], // par téléphone → retour
      ["", "cm1003", "", "Livré", "450", "35"], // référence sans tiret → écart -50
      ["", "CM-1004", "", "Livré", "120", "35"], // déjà payé
      ["", "CM-9999", "", "Livré", "100", "35"], // inconnu
      ["", "CM-1001", "", "Livré", "349", "35"], // doublon dans le relevé
      ["", "", "0655555555", "Livré", "", "30"], // montant absent → montant de la commande
    ]);
    const res = reconcile(st.lines, orders as any);
    expect(res.map((r) => r.kind)).toEqual(["ok", "retour", "ecart", "deja", "inconnu", "deja", "ok"]);
    expect(res[2].note).toContain("-50");
    expect(res[6].collected).toBe(199);
    const s = summarize(res);
    expect(s).toMatchObject({ lines: 7, matched: 4, ok: 2, ecart: 1, retour: 1, deja: 2, inconnu: 1 });
    expect(s.collected).toBe(349 + 450 + 199);
    expect(s.fees).toBe(35 + 20 + 35 + 30);
    expect(s.net).toBe(s.collected - s.fees);
  });

  it("départage deux colis du même client par le montant", () => {
    const os = [order({ ref: "CM-1", id: "a", amount: 100 }), order({ ref: "CM-2", id: "b", amount: 250 })];
    const st = readStatement([["Tel", "Montant"], ["0661234567", "250"]]);
    expect(reconcile(st.lines, os as any)[0].ref).toBe("CM-2");
  });
});

describe("code128", () => {
  it("commence par Start B et finit par Stop", () => {
    const w = code128("CM-1001");
    expect(w.slice(0, 6)).toEqual([2, 1, 1, 2, 1, 4]);
    expect(w.slice(-7)).toEqual([2, 3, 3, 1, 1, 1, 2]);
    expect(w.reduce((a, b) => a + b, 0)).toBe(11 * (1 + 7 + 1) + 13);
  });
});
