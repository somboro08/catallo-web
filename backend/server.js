/**
 * CATALO LANDING PAGE BACKEND SERVER
 * - Sert la landing page (http://localhost:3000) et le dashboard admin (http://localhost:3000/admin)
 * - Envoie les e-mails de confirmation (utilisateur + copie admin) via Google SMTP
 *
 * Configuration requise :
 *   1. Activez la Validation en 2 étapes sur le compte Gmail
 *   2. Créez un "Mot de passe d'application" (Mon Compte Google > Sécurité)
 *   3. Créez un fichier .env (voir .env.example) avec GMAIL_USER et GMAIL_APP_PASSWORD
 *   4. Lancement : npm start
 */

const path = require('path');
const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const FRONT_DIR = path.join(__dirname, '..'); // dossier de la landing

// --- 1. CONFIGURATION SMTP GOOGLE (via .env uniquement) ---
const GMAIL_USER = process.env.GMAIL_USER || 'georgeskorogone1@gmail.com';
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;

let smtpReady = false;
let smtpError = null;

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD
    }
});

if (!GMAIL_APP_PASSWORD) {
    smtpError = 'GMAIL_APP_PASSWORD manquant. Créez un fichier .env (voir .env.example) puis relancez npm start.';
    console.error('\n⚠️  ' + smtpError + '\n');
} else {
    transporter.verify()
        .then(() => {
            smtpReady = true;
            console.log(`✅ SMTP Google prêt (${GMAIL_USER}).`);
        })
        .catch(err => {
            smtpError = `SMTP invalide : ${err.message}`;
            console.error('❌ ' + smtpError);
        });
}

// --- 2. FICHIERS STATIQUES (landing + admin) ---
app.use(express.static(FRONT_DIR, { index: false }));
app.get('/', (req, res) => res.sendFile(path.join(FRONT_DIR, 'index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(FRONT_DIR, 'admin.html')));

// --- 3. SANTÉ DU SERVEUR ---
app.get('/api/health', (req, res) => {
    res.json({ ok: true, smtpReady, smtpError });
});

function sanitize(value) {
    return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

// --- 4. ENDPOINT D'INSCRIPTION & D'ENVOI D'EMAILS ---
app.post('/api/register', async (req, res) => {
    try {
        const fullName = sanitize(req.body.fullName);
        const email = sanitize(req.body.email);
        const phone = sanitize(req.body.phone);
        const role = sanitize(req.body.role);
        const passId = parseInt(req.body.passId, 10) || 149;
        const adminCopyEmail = sanitize(req.body.adminCopyEmail) || GMAIL_USER;

        if (!fullName || !email) {
            return res.status(400).json({ error: 'Nom et Email sont requis.' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Adresse e-mail invalide.' });
        }
        if (!smtpReady) {
            return res.status(503).json({
                error: 'SMTP non prêt. Configurez GMAIL_APP_PASSWORD dans le fichier .env.',
                details: smtpError
            });
        }

        const roleLabel = role === 'VENDEUR' ? 'Vendeur·se VIP' : (role === 'ACHETEUR' ? 'Acheteur·se VIP' : 'Membre VIP');
        const passFormatted = `#${String(passId).padStart(4, '0')}`;

        // A. Email de confirmation à l'utilisateur
        const userMailOptions = {
            from: `"Catalo VIP Team" <${GMAIL_USER}>`,
            to: email,
            subject: `🎉 Bravo ${fullName} ! Votre Pass VIP Catalo ${passFormatted}`,
            html: `
            <div style="font-family:'Public Sans','Helvetica Neue',Arial,sans-serif;background-color:#f3ead6;padding:30px;">
                <div style="max-width:600px;margin:0 auto;background:#fffdf6;border:2px solid #241b0f;border-radius:14px;padding:28px;box-shadow:6px 6px 0 #241b0f;">
                    <div style="background:#1f5c41;color:#f8e3b0;text-align:center;padding:12px;border:2px solid #241b0f;border-radius:10px;font-weight:800;letter-spacing:2px;text-transform:uppercase;margin-bottom:22px;">Catalo ★ Votre boutique dans un lien</div>
                    <h1 style="color:#c4402e;margin:0 0 10px;font-size:24px;">🛍️ Bienvenue dans la boutique, ${fullName} !</h1>
                    <p style="font-size:15px;line-height:1.55;color:#44403c;">Votre inscription VIP est bien reçue. Vous faites partie des premiers commerçants à ouvrir une vitrine Catalo — félicitations, vous avez la priorité absolue.</p>
                    <div style="background:#fef3c7;border:2px dashed #d97706;border-radius:10px;padding:16px;margin:20px 0;text-align:center;">
                        <span style="display:block;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#92400e;">Votre Pass VIP réservé</span>
                        <strong style="font-size:32px;color:#92400e;">${passFormatted}</strong>
                        <div style="font-weight:700;color:#1c1917;margin-top:6px;">${roleLabel}</div>
                        <p style="font-size:13px;color:#b45309;margin:8px 0 0;">🎁 Avantage spécial : <strong>3 mois offerts</strong> à la sortie officielle.</p>
                    </div>
                    <p style="font-size:14px;color:#44403c;">Vous recevrez l'accès prioritaire sur cet e-mail et sur WhatsApp (${phone}). À très vite en boutique !</p>
                    <hr style="border:0;border-top:1px solid #e7e5e4;margin:22px 0;">
                    <p style="font-size:12px;color:#a8a29e;text-align:center;">Catalo — Le commerce social réinventé. Cotonou, Bénin 🇧🇯</p>
                </div>
            </div>`
        };

        // B. Copie conforme à l'administrateur
        const adminMailOptions = {
            from: `"Catalo System" <${GMAIL_USER}>`,
            to: adminCopyEmail,
            subject: `🔔 Nouvelle inscription VIP : ${fullName} (${role})`,
            html: `
            <div style="font-family:Arial,sans-serif;background:#f3ead9;padding:24px;">
                <div style="max-width:560px;margin:0 auto;background:#fff;border:2px solid #1c1917;border-radius:12px;padding:24px;">
                    <h2 style="margin-top:0;color:#1f5c41;">📥 Nouvelle inscription sur la liste VIP</h2>
                    <table style="width:100%;border-collapse:collapse;font-size:14px;">
                        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;background:#f9f5ec;">Nom complet</td><td style="padding:8px;border:1px solid #ddd;">${fullName}</td></tr>
                        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;background:#f9f5ec;">Email</td><td style="padding:8px;border:1px solid #ddd;"><a href="mailto:${email}">${email}</a></td></tr>
                        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;background:#f9f5ec;">WhatsApp / Tél</td><td style="padding:8px;border:1px solid #ddd;">${phone || '—'}</td></tr>
                        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;background:#f9f5ec;">Rôle choisi</td><td style="padding:8px;border:1px solid #ddd;">${roleLabel}</td></tr>
                        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;background:#f9f5ec;">Pass VIP</td><td style="padding:8px;border:1px solid #ddd;">${passFormatted}</td></tr>
                        <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;background:#f9f5ec;">Horodatage</td><td style="padding:8px;border:1px solid #ddd;">${new Date().toLocaleString('fr-FR')}</td></tr>
                    </table>
                </div>
            </div>`
        };

        await Promise.all([
            transporter.sendMail(userMailOptions),
            transporter.sendMail(adminMailOptions)
        ]);

        return res.status(200).json({
            success: true,
            message: 'Inscription enregistrée et e-mails de confirmation envoyés avec succès !'
        });

    } catch (error) {
        console.error('Erreur d\'envoi SMTP :', error.message);
        return res.status(500).json({
            error: "Erreur lors de l'envoi de l'e-mail de confirmation.",
            details: error.message
        });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Catalo démarré : http://localhost:${PORT}`);
    console.log(`🛡️  Admin : http://localhost:${PORT}/admin`);
});