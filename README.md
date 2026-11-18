# Confirmo V2

SaaS anti-retours pour les vendeurs en paiement à la livraison (Maroc).

- Comptes vendeurs (e-mail + mot de passe), une boutique par compte
- Commandes enregistrées en base Neon : ajout manuel, import CSV, réception automatique (Shopify, formulaire de landing page, API JSON)
- Score de risque expliqué (liste noire, refus passés, numéro invalide, adresse vague, doublon 24 h, montant, heure, ville)
- Message WhatsApp de confirmation en darija ou en français, statuts avec historique
- Liste noire, export CSV livreur (Amana, Ozon, Sendit, Cathedis), indicateurs de rentabilité

Stack : Next.js 16, PostgreSQL Neon (driver HTTP serverless), sessions JWT en cookie httpOnly, bcrypt.

## Variables d'environnement

| Nom | Valeur |
| --- | --- |
| `DATABASE_URL` | Chaîne de connexion Neon du projet **confirmo** (console Neon → Connect) |
| `AUTH_SECRET` | Chaîne aléatoire de 32 caractères minimum (`openssl rand -hex 32`) |

## Base de données

Le schéma est dans `db/schema.sql` (déjà appliqué sur le projet Neon « confirmo »).
Pour une nouvelle base : `npm run db:migrate` avec `DATABASE_URL` défini.

## Lancer en local

```bash
npm install
cp .env.example .env.local   # puis remplir les deux valeurs
npm run dev
```

Pour tester sans Neon : `DATABASE_URL=pglite:./.pglite` (Postgres embarqué, développement uniquement).

## Réception automatique

Chaque boutique a une adresse secrète `POST /api/hooks/<jeton>` (onglet « Réception automatique »).
Elle accepte un JSON `{ name, phone, city, address, product, amount, id? }`, un tableau de ces objets,
une commande Shopify (webhook « Création de commande ») ou un formulaire HTML.
Le champ `id` évite les doublons si la même commande est renvoyée.

## V3 « Pro » (novembre 2026)

- **Coller un message** : une conversation WhatsApp / Instagram / Facebook collée telle quelle devient une commande (téléphone, ville, adresse, nom, montant, produit détectés en darija, français ou arabe).
- **Expédition** : livreur et numéro de suivi par colis, import des numéros de suivi, étiquettes A6 imprimables (4 par A4) avec code-barres Code 128 (`/app/etiquettes`).
- **Encaissements** : rapprochement des relevés de paiement des livreurs (CSV ou copier-coller Excel) par référence, numéro de suivi ou téléphone ; payé conforme, écart de montant, retour, ligne inconnue ; argent dû par livreur et ancienneté ; historique des relevés ; encaissement manuel.
- **Analyse** : encaissé, coûts et marge par produit, ville, livreur et provenance.

Migration : `db/schema.sql` contient les ajouts (colonnes de `orders`, table `remittances`), tous idempotents.
À appliquer **avant** de déployer ce code : `npm run db:migrate`.

Tests : `npm test` (lecture des messages, relevés, rapprochement, code-barres).
