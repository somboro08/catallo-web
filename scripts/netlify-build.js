// Copie les fichiers statiques de la landing dans /public
// (source unique : les fichiers à la racine du projet)
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'public');

const files = ['index.html', 'styles.css', 'script.js', 'tracking.js', 'admin.html'];

if (fs.existsSync(out)) fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const f of files) {
    const src = path.join(root, f);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(out, f));
        console.log('copied:', f);
    } else {
        console.warn('missing:', f);
    }
}

// NOTE DEEPLINKS : la vérification Android App Links (assetlinks.json) a été
// retirée volontairement — le lien n'ouvre plus l'app automatiquement,
// il affiche uniquement la page web (aperçu + overlay).

console.log('public/ prete pour Netlify.');
