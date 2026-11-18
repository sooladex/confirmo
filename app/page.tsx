import Link from "next/link";
import { getSession } from "@/lib/auth";
import Stage from "./Stage";
import "./landing.css";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getSession().catch(() => null);

  return (
    <div className="lp">
      <nav className="lp-nav">
        <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true" />Confirmo</Link>
        <div className="links">
          {session ? (
            <Link className="btn primary" href="/app">Ouvrir mon tableau de bord</Link>
          ) : (
            <>
              <Link className="btn" href="/login">Se connecter</Link>
              <Link className="btn primary" href="/signup">Créer un compte</Link>
            </>
          )}
        </div>
      </nav>

      <header className="hero">
        <div>
          <span className="eyebrow reveal">Paiement à la livraison · Maroc</span>
          <h1 className="reveal d1">Expédiez les colis qui seront <em>vraiment payés</em>. Récupérez chaque dirham.</h1>
          <p className="lede reveal d2">
            Confirmo gère vos commandes en paiement à la livraison de bout en bout : il les récupère depuis WhatsApp ou
            Instagram, les confirme, imprime les étiquettes, puis vérifie que le livreur vous a reversé le bon montant.
          </p>
          <div className="cta reveal d3">
            <Link className="btn primary lg" href={session ? "/app" : "/signup"}>{session ? "Voir mes commandes" : "Commencer gratuitement"}</Link>
            <a className="btn lg" href="#comment">Comment ça marche</a>
          </div>
        </div>
        <Stage />
      </header>

      <section className="band" id="comment">
        <div className="band-in">
          <h2>De la commande à l'argent sur votre compte.</h2>
          <ol className="steps">
            <li><h3>La commande arrive</h3><p>Collez le message WhatsApp ou Instagram du client : nom, téléphone, ville, adresse et montant sont remplis seuls. Shopify, formulaires et CSV aussi.</p></li>
            <li><h3>Elle reçoit un score</h3><p>Numéro invalide, refus passés, adresse vague, doublon, liste noire : chaque signal est expliqué.</p></li>
            <li><h3>Le client confirme</h3><p>Un clic ouvre WhatsApp avec le message prêt, en darija ou en français.</p></li>
            <li><h3>Le colis part</h3><p>Étiquettes A6 avec code-barres et montant à encaisser, bordereau pour Amana, Ozon, Sendit ou Cathedis.</p></li>
            <li><h3>L'argent revient</h3><p>Collez le relevé du livreur : chaque colis payé, retourné ou payé au mauvais montant est repéré.</p></li>
          </ol>
        </div>
      </section>

      <section>
        <div className="sec-in">
          <h2>Ce que vous suivez enfin</h2>
          <div className="feats">
            <div className="feat"><span className="tag">Rentabilité</span><h3>Coût par commande livrée</h3><p>Pub, livraison et retours ramenés aux colis réellement encaissés, pas aux commandes reçues.</p></div>
            <div className="feat"><span className="tag">Risque</span><h3>Score de 0 à 100</h3><p>Les commandes à risque élevé remontent en tête de liste, avec la raison de chaque point.</p></div>
            <div className="feat"><span className="tag">Clients</span><h3>Liste noire</h3><p>Les numéros qui refusent plusieurs colis sont repérés et signalés sur chaque nouvelle commande.</p></div>
            <div className="feat"><span className="tag">Encaissements</span><h3>L'argent chez les livreurs</h3><p>Combien chaque livreur vous doit, depuis combien de jours, et les écarts entre le montant du colis et ce qui vous a été versé.</p></div>
            <div className="feat"><span className="tag">Analyse</span><h3>Marge par produit et par ville</h3><p>Les produits et les villes qui rapportent, et ceux qui vous font perdre de l'argent en retours.</p></div>
            <div className="feat"><span className="tag">Expédition</span><h3>Étiquettes prêtes à coller</h3><p>4 étiquettes par feuille A4, avec code-barres, ville en gros et montant à encaisser.</p></div>
            <div className="feat"><span className="tag">Compte</span><h3>Accessible partout</h3><p>Vos commandes sont enregistrées sur votre compte, sur ordinateur comme sur téléphone.</p></div>
          </div>
        </div>
      </section>

      <section>
        <div className="sec-in final">
          <h2>Moins de colis qui reviennent, dès cette semaine.</h2>
          <p>Créez votre compte, importez vos commandes en cours et confirmez les premières en quelques minutes.</p>
          <Link className="btn primary lg" href={session ? "/app" : "/signup"}>{session ? "Ouvrir Confirmo" : "Créer mon compte"}</Link>
        </div>
      </section>

      <footer className="foot"><div className="sec-in"><span>Confirmo</span><span>Fait au Maroc pour les vendeurs en paiement à la livraison.</span></div></footer>
    </div>
  );
}
