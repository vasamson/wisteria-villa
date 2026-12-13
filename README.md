# Wisteria Villa : site de réservation

Site des chambres d'hôtes Wisteria Villa (Écully), avec réservation et paiement en ligne, espace propriétaire et messagerie voyageur.

> **Statut : brouillon local.** Rien n'est en ligne. Sans configuration, le site tourne en **mode démo** : les réservations et paiements sont simulés et les données restent dans le navigateur.

---

## 1. Voir le brouillon

```bash
npm install
npm run dev          # http://localhost:4321
```

- Site public : http://localhost:4321
- Espace propriétaire : http://localhost:4321/admin/ (mot de passe démo : `demo`)
- Parcours complet à tester : réserver une chambre sur le site → la réservation apparaît dans l'admin → écrire un message depuis la page « Ma réservation » → répondre depuis l'admin.

---

## 2. Architecture et coûts

| Brique | Rôle | Coût |
|---|---|---|
| **Astro** (pages HTML générées à l'avance) | Site public rapide, idéal pour Google | – |
| **GitHub Pages** | Hébergement du site | Gratuit (dépôt public) |
| **Supabase** | Base de données, connexion admin, messagerie en temps réel, photos, fonctions serveur | Gratuit (offre Free) |
| **Stripe Checkout** | Paiement par carte bancaire | ≈ 1,5 % + 0,25 € par réservation (cartes européennes standard), sans abonnement |
| **Resend** | E-mails de confirmation et de messagerie | Gratuit jusqu'à 3 000 e-mails/mois |
| **iCal** | Synchronisation avec Booking.com / Airbnb | Gratuit |

**Coût fixe : 0 €/mois.** Sur une réservation de 360 €, Stripe prend environ 5,65 €, contre 15 à 18 % (54 à 65 €) chez Booking.

Pourquoi pas une solution clé en main (Lodgify, Amenitiz, Beds24…) ? Elles coûtent 15 à 60 €/mois, imposent leur design et sont moins bien référencées. Ici, le site lui appartient.

> Supabase Free met en pause un projet inactif depuis 7 jours. La synchronisation iCal, qui tourne toutes les 30 minutes, suffit à le garder actif. Une fois en production, l'offre Pro (25 $/mois) ajoute des sauvegardes quotidiennes : c'est optionnel.

### Espace propriétaire

Tableau de bord, calendrier, réservations, messagerie, **clients**, **factures**, chambres et réglages.

- **Clients** : chaque réservation confirmée crée ou complète la fiche du client, reconnu par son e-mail (déclencheur SQL `link_guest`). La fiche garde les coordonnées, l'adresse (pour les factures), les goûts et préférences, et l'historique des séjours.
- **Factures** : préremplies depuis une réservation (détail du prix, taxe de séjour), modifiables jusqu'à l'émission, puis numérotées automatiquement (`2027-0001`, `2027-0002`…, déclencheur SQL `number_invoice`). Une facture émise ne peut ni être modifiée ni être supprimée : on la corrige par un avoir. Impression ou PDF depuis le navigateur. Les mentions légales (SIRET, TVA) se règlent dans *Réglages → Facturation*.
- **Couchage** : une chambre peut proposer plusieurs configurations au moment de réserver (Souffle de songe : un grand lit ou deux lits séparés). Réglable dans *Chambres*.

### Arborescence

```
src/
  pages/            pages du site (accueil, [room] = chaque chambre, reserver, ma-reservation, admin…)
  components/       en-tête, pied de page, photos, modules de réservation (Preact)
  admin/            application d'administration (tableau de bord, calendrier, réservations, messages, chambres, réglages)
  lib/              accès aux données (démo ou Supabase), SEO, images
  data/             contenu initial : rooms.json, settings.json, faq.ts
  assets/photos/    photos (renommées pour le référencement, optimisées en WebP au build)
supabase/
  migrations/       schéma de la base (tables, sécurité, anti-double-réservation)
  functions/        fonctions serveur : create-checkout, stripe-webhook, guest, admin-actions, ical, ical-sync
  functions/_shared/pricing.ts   calcul du prix, partagé entre le site et le serveur
.github/workflows/  publication automatique + synchronisation iCal
```

### Sécurité et fiabilité

- **Prix recalculé côté serveur** au moment du paiement : impossible de payer moins en trafiquant la page.
- **Double réservation impossible** : une contrainte en base interdit deux séjours qui se chevauchent sur la même chambre. Les dates sont réservées 30 minutes pendant le paiement.
- Les voyageurs n'accèdent jamais directement à la base : leur espace passe par un lien secret propre à chaque réservation.
- L'admin est protégée par un compte e-mail + mot de passe (table `admins`).

---

## 3. Mise en ligne (le moment venu)

### a. Supabase
1. Créer un projet sur supabase.com, **région Europe (Paris)**.
2. *SQL Editor* : exécuter `supabase/migrations/20261122000000_init.sql`, puis `supabase/seed.sql` (à régénérer au besoin avec `node scripts/seed-sql.mjs`).
3. *Authentication → Providers* : désactiver les inscriptions publiques. *Users → Add user* : créer le compte d'Evelyne.
4. Donner les droits d'admin :
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'email-evelyne@exemple.fr';
   ```
5. *Authentication → URL configuration* : indiquer l'adresse du site.
6. Déployer les fonctions et leurs secrets (Supabase CLI) :
   ```bash
   supabase link --project-ref <ref>
   supabase functions deploy create-checkout stripe-webhook guest admin-actions ical ical-sync
   supabase secrets set \
     STRIPE_SECRET_KEY=sk_live_... STRIPE_WEBHOOK_SECRET=whsec_... \
     RESEND_API_KEY=re_... EMAIL_FROM="Wisteria Villa <bienvenue@domaine.fr>" HOST_EMAIL=email-evelyne@exemple.fr \
     SITE_URL=https://www.domaine.fr ICAL_KEY=<chaine-aleatoire> CRON_SECRET=<chaine-aleatoire> \
     GITHUB_TOKEN=<jeton> GITHUB_REPO=utilisateur/wisteria-villa
   ```

### b. Stripe
1. Ouvrir le compte au nom d'Evelyne ou de sa société. Il faut une pièce d'identité, un IBAN et, une fois créé, le SIRET.
2. *Paramètres → Moyens de paiement* : ne laisser que la **carte bancaire** (désactiver Apple Pay, Google Pay, Link…). Le site demande déjà « carte uniquement » à Stripe, mais Apple Pay et Google Pay dépendent aussi de ce réglage.
3. *Développeurs → Webhooks* : ajouter `https://<ref>.supabase.co/functions/v1/stripe-webhook`, avec les événements `checkout.session.completed` et `checkout.session.expired`.
4. Tester d'abord avec les clés **test** (`sk_test_...`) et la carte `4242 4242 4242 4242`.

### c. Resend (e-mails)
Ajouter le domaine du site et ses enregistrements DNS, pour que les e-mails partent de `bienvenue@domaine.fr` sans finir en spam.

### d. GitHub Pages
1. Créer le dépôt et pousser le code.
2. *Settings → Pages → Source : GitHub Actions*. Ajouter le nom de domaine personnalisé.
3. *Settings → Secrets and variables → Actions* :
   - Variables : `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SITE_URL`, `BASE_PATH` (`/` avec un nom de domaine).
   - Secret : `CRON_SECRET` (le même que dans Supabase).
4. `GITHUB_TOKEN` côté Supabase : jeton *fine-grained* limité au dépôt, avec la permission « Contents : read and write ». C'est lui qui fait fonctionner le bouton « Publier le site » de l'admin.

### e. Booking.com / Airbnb
Dans l'admin, *Réglages → Synchronisation* :
- copier le lien d'export de chaque chambre dans Booking/Airbnb ;
- coller leurs liens iCal dans l'admin.

---

## 4. Référencement (SEO)

**Déjà fait dans le code :**
- Pages HTML statiques et rapides, photos WebP en plusieurs tailles, noms de fichiers descriptifs et textes alternatifs.
- Titres et descriptions optimisés pour « chambre d'hôtes Écully », « Lyon », « Centrale », « Institut Lyfe », « école d'ostéopathie », « groupe SEB », « A6 » et « Eurexpo ».
- **Données structurées schema.org** : fiche `BedAndBreakfast` (adresse, GPS, prix, photos, horaires), `HotelRoom` pour chaque chambre, `FAQPage`, fil d'Ariane. Elles permettent à Google d'afficher une fiche riche.
- Image et texte de partage (Open Graph) pour WhatsApp, Facebook et iMessage.
- Plan du site (`sitemap-index.xml`), `robots.txt`, URL canoniques.
- Les **chambres gardent leurs anciennes URL** (`/reve-en-soie/`…), et les autres anciennes pages sont redirigées.
- Page de contenu local « Séjourner à Écully ».

**À faire au lancement : c'est ce qui la fera passer devant Booking sur son nom.**
1. **Fiche Google Business Profile** « Wisteria Villa » (catégorie *Chambre d'hôtes*) : la revendiquer ou la créer, la vérifier, ajouter photos et lien vers le site, et répondre aux avis. C'est le facteur n° 1 pour les recherches sur son nom et la carte Google.
2. **Google Search Console** : valider le domaine, envoyer le sitemap, demander l'indexation. Faire de même avec Bing Webmaster Tools.
3. **Changement de domaine** : mettre en place des redirections 301 de l'ancien domaine vers le nouveau, page par page (mêmes chemins). Sinon, l'ancien référencement est perdu.
4. **Cohérence nom / adresse / téléphone** partout (Booking, Airbnb, Facebook, Instagram, Pages Jaunes), avec un lien vers le site.
5. **Avis Google** : le modèle de message « Merci pour votre séjour » de l'admin contient un lien d'avis. Il faut y mettre son vrai lien (`g.page/r/...`).
6. Vérifier le rendu avec l'outil de test des résultats enrichis de Google.

---

## 5. Reste à faire / limites connues

- [ ] Réponses d'Evelyne (voir `A-DEMANDER-A-EVELYNE.md`) : taxe de séjour, annulation, SIRET, capacités, avis…
- [ ] Les fonctions serveur (Stripe, e-mails, iCal) sont écrites mais **n'ont pas encore été exécutées** : à tester en mode test Stripe avant d'ouvrir les paiements réels.
- [ ] Les CGV et mentions légales contiennent des champs « à compléter ».
- [ ] La taxe de séjour (1 €/adulte/nuit) est une **valeur provisoire** à remplacer.
- [ ] Version anglaise (utile pour Eurexpo et les étudiants internationaux).
- [ ] Les distances (« ≈ 25 min ») reprennent l'ancien site : à confirmer.
