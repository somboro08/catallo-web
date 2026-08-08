// Copie les fichiers statiques de la landing dans /public
// (source unique : les fichiers à la racine du projet)
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'public');

const files = ['index.html', 'styles.css', 'script.js', 'tracking.js', 'admin.html'];
const wellKnownDir = path.join(root, '.well-known');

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

// Deep links (Android App Links / iOS AASA) : .well-known/ est requis
// à la racine du domaine → copié tel quel dans public/
if (fs.existsSync(wellKnownDir)) {
    const wkOut = path.join(out, '.well-known');
    fs.mkdirSync(wkOut, { recursive: true });
    for (const f of fs.readdirSync(wellKnownDir)) {
        fs.copyFileSync(path.join(wellKnownDir, f), path.join(wkOut, f));
        console.log('copied: .well-known/' + f);
    }
}

console.log('public/ prete pour Netlify.');
