# 🚀 Landing Page Catalo — Firebase, Analytics & E-mails

Landing page "Boutique dans un lien" avec :
- **Firebase Firestore** : inscriptions VIP (collection `waitlist`) + analytics léger (collection `visits`)
- **Dashboard admin** sur `/admin` : liste des inscrits en temps réel, visites, interactions, graphique 14 jours, export CSV
- **E-mails SMTP Google** : confirmation au nouvel inscrit + copie conforme à l'admin

---

## 🚦 1. Démarrage rapide

```bash
cd landing_page/backend
npm install

# 1. Copier .env.example → .env et y mettre votre mot de passe d'application Gmail
cp .env.example .env

# 2. Lancer le serveur (il sert la landing + le dashboard)
npm start
```

Puis ouvrez :
- Landing : **http://localhost:3000/**
- Dashboard admin (aucun bouton visible sur la landing) : **http://localhost:3000/admin**

Le serveur Node est obligatoire : c'est lui qui envoie les e-mails. Ouvrir `index.html` en double-clic **ne suffit pas** (l'API `/api/register` serait introuvable → pas de mail).

---

## ✉️ 2. E-mails Gmail (le dépannage)

L'envoi échoue pour deux raisons fréquentes :

1. **`.env` manquant ou mot de passe d'application incorrect.**
   - Compte Google → Sécurité → activer **Validation en 2 étapes**
   - Sécurité → **Mot de passe d'application** → "Messagerie" → copier les 16 caractères
   - Le coller dans `backend/.env` : `GMAIL_APP_PASSWORD=xxxxxxxxxxxxxxxx`
   - Au démarrage, le serveur affiche `✅ SMTP Google prêt` ou `❌ SMTP invalide`.

2. **La page n'est pas servie par le backend.** Vérifiez que vous êtes bien sur `http://localhost:3000` et non en `file://`.

Diagnostic rapide :

```bash
npm start            # vérifier le message "SMTP prêt"
curl localhost:3000/api/health   # → {"ok":true,"smtpReady":true,...}
```

> ⚠️ Le mot de passe d'application ne doit jamais être commité : il se trouve uniquement dans `backend/.env` (ignoré par votre dépôt si vous ignorez `.env`).
> Si le backend n'est pas lancé, l'inscription fonctionne quand même (Firestore + ticket VIP) mais les e-mails restent en attente.

---

## 🔥 3. Firebase — durée des données

- `waitlist` : chaque inscription (`fullName, email, phone, role, passId, registeredAt, status`)
- `visits` : chaque événement d'analytics (`type: page_view | cta_click | faq_open | simulator_recalc | scroll_25..100 | vip_signup | session_end | …` avec `visitorId`, `sessionId`, `at`)

❗ **Règles de sécurité Firestore** : pour lancer, choisissez une base en **mode Test**, puis resserrez les règles dès que possible :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /waitlist/{id} {
      allow read: if true;   // lecture pour /admin
      allow create: if true;
      allow delete: if true;
    }
    match /visits/{id} {
      allow create: if true;
      allow read: if true;   // lecture pour /admin
    }
  }
}
```

Pour restreindre davantage /admin, ajoutez un mot de passe côté page ou passez l'écriture des inscriptions par le backend avec Firebase Admin SDK (`firebase-admin` + service account).

---

## 🛡️ 4. Dashboard admin — contenu

| Zone | Données |
|---|---|
| Compteurs | inscrits VIP · pages vues · visiteurs uniques · visites/24h · taux de contact · durée moyenne de session |
| Graphique | visites des 14 derniers jours |
| Inscrits | tableau temps réel + recherche + suppression + export CSV |
| Interactions | clics CTA, FAQ ouverte, simulateur, scroll 25/50/75/100 %, fins de session |
| Activité | flux horodaté de ce qui se passe sur la landing en direct |

## ☁️ 5. Hébergement Netlify (recommandé)

La landing est statique (Firebase écrit directement côté navigateur), seul l'envoi SMTP a besoin d'un serveur — c'est géré par **Netlify Functions** :

```bash
# 1. Pousser le projet sur GitHub, puis Netlify > "Add new site" > "Import from Git"
# 2. Build command :  node scripts/netlify-build.js
#    Publish directory : public
# 3. Variables d'environnement (Site settings → Environment variables) :
#    GMAIL_USER=georgeskorogone1@gmail.com
#    GMAIL_APP_PASSWORD=<mot de passe d'application>
# 4. Déployer : le bouton "Deploy site" (ou git push pour auto-deploy)
```

- Le formulaire appelle `/api/register` (local) puis bascule automatiquement sur `/.netlify/functions/register` (Netlify) — aucun changement de code nécessaire.
- Dashboard admin : `https://votre-site.netlify.app/admin`
- Test local de la fonction SMTP : `node --env-file=backend/.env` + `require('./netlify/functions/register.js')`