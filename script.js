// ==========================================================================
// CATALO LANDING PAGE VANILLA JAVASCRIPT LOGIC
// ==========================================================================

// --- FIREBASE CONFIGURATION & INITIALIZATION ---
// Remplacez ces clés par vos identifiants Firebase Console (Projet Firebase -> Paramètres -> Web App)
const firebaseConfig = {
    apiKey: "AIzaSyA_WUa72oqTZ7qTpvkb8GJB-OC_WbeOHUU",
    authDomain: "catalo-f1f99.firebaseapp.com",
    projectId: "catalo-f1f99",
    storageBucket: "catalo-f1f99.firebasestorage.app",
    messagingSenderId: "747069339937",
    appId: "1:747069339937:web:fe6355d05f2720beafa660",
    measurementId: "G-X68HVHCPBT"
};

let db = null;
function initFirebase() {
    if (typeof firebase !== 'undefined') {
        try {
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
            }
            if (typeof firebase.firestore === 'function') {
                db = firebase.firestore();
                console.log("Firebase Firestore initialisé avec succès !");
            } else {
                console.log("SDK Firestore non chargé ou bloqué par le navigateur (mode local activé).");
            }
        } catch (err) {
            console.warn("Connexion Firebase initiale en mode attente / local :", err.message);
        }
    }
}
initFirebase();

// Email administrateur pour la copie conforme de chaque inscription
const ADMIN_NOTIFICATION_EMAIL = "georgeskorogone1@gmail.com";

// Clé publique EmailJS (fallback si le backend Node n'est pas lancé).
// Laissez vide "" si vous n'utilisez pas EmailJS : la priorité reste le serveur SMTP.
const EMAILJS_PUBLIC_KEY = "";

document.addEventListener('DOMContentLoaded', () => {

    // --- 1. MODAL STATE & HANDLERS ---
    const modal = document.getElementById('registrationModal');
    const openModalNavBtn = document.getElementById('openModalNavBtn');
    const openModalHeroBtn = document.getElementById('openModalHeroBtn');
    const openModalBottomBtn = document.getElementById('openModalBottomBtn');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const finishSuccessBtn = document.getElementById('finishSuccessBtn');
    const simCtaBtn = document.getElementById('simCtaBtn');

    function openModal() {
        if (modal) modal.style.display = 'flex';
    }

    function closeModal() {
        if (modal) modal.style.display = 'none';
    }

    if (openModalNavBtn) openModalNavBtn.addEventListener('click', openModal);
    if (openModalHeroBtn) openModalHeroBtn.addEventListener('click', openModal);
    if (openModalBottomBtn) openModalBottomBtn.addEventListener('click', openModal);
    if (simCtaBtn) simCtaBtn.addEventListener('click', openModal);
    if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
    if (finishSuccessBtn) finishSuccessBtn.addEventListener('click', closeModal);

    // Close modal when clicking on overlay
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });


    // --- 2. FAQ ACCORDION ---
    const faqQuestions = document.querySelectorAll('.faq-question');
    faqQuestions.forEach(question => {
        question.addEventListener('click', () => {
            const item = question.parentElement;
            // Toggle active state
            const isActive = item.classList.contains('active');
            
            // Close all items
            document.querySelectorAll('.faq-item').forEach(i => i.classList.remove('active'));

            if (!isActive) {
                item.classList.add('active');
            }
        });
    });


    // --- 3. REVENUE SIMULATOR SLIDERS ---
    const salesRange = document.getElementById('salesRange');
    const priceRange = document.getElementById('priceRange');
    const salesValue = document.getElementById('salesValue');
    const priceValue = document.getElementById('priceValue');
    const monthlyRevenue = document.getElementById('monthlyRevenue');
    const timeSaved = document.getElementById('timeSaved');

    function formatFcfa(amount) {
        return new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';
    }

    function updateSimulator() {
        if (!salesRange || !priceRange) return;

        const sales = parseInt(salesRange.value, 10);
        const price = parseInt(priceRange.value, 10);

        if (salesValue) salesValue.textContent = sales;
        if (priceValue) priceValue.textContent = new Intl.NumberFormat('fr-FR').format(price);

        const totalRevenue = sales * price;
        const savedHours = Math.round(sales * 0.5); // ~30 mins saved per structured sale

        if (monthlyRevenue) monthlyRevenue.textContent = formatFcfa(totalRevenue) + ' / mois';
        if (timeSaved) timeSaved.textContent = savedHours + ' Heures / mois';
    }

    if (salesRange) salesRange.addEventListener('input', updateSimulator);
    if (priceRange) priceRange.addEventListener('input', updateSimulator);
    updateSimulator();


    // --- 4. FIREBASE & EMAIL DISPATCH FUNCTIONS ---
    async function saveToFirebaseFirestore(userData) {
        if (!db) {
            initFirebase();
        }
        if (!db) {
            console.log("Firestore non connecté, sauvegarde dans le stockage local effectuée.");
            return false;
        }
        try {
            const addPromise = db.collection("waitlist").add({
                fullName: userData.fullName,
                email: userData.email,
                phone: userData.phone,
                role: userData.role,
                passId: userData.passId,
                registeredAt: userData.registeredAt,
                adminCopyRecipient: ADMIN_NOTIFICATION_EMAIL,
                status: "VIP_PENDING"
            });
            // Sécurité : si Firestore ne répond pas en 8 s, on n'attend plus
            // (sinon l'inscription semblerait figée sur le bouton).
            const timeout = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Firestore en attente (8 s) — poursuite sans Cloud')), 8000)
            );
            await Promise.race([addPromise, timeout]);
            console.log("Inscription enregistrée dans Firebase (collection 'waitlist') !");
            return true;
        } catch (error) {
            console.warn("Avertissement Firestore (clé démo ou règles d'accès) :", error.message);
            return false;
        }
    }

    async function triggerEmailNotifications(userData) {
        const payload = {
            ...userData,
            adminCopyEmail: ADMIN_NOTIFICATION_EMAIL
        };

        // Endpoints essayés dans l'ordre :
        // 1) backend local (npm start dans /backend)  → /api/register
        // 2) Netlify Function (site hébergé Netlify)   → /.netlify/functions/register
        for (const endpoint of ['/api/register', '/.netlify/functions/register']) {
            const controller = new AbortController();
            const abortTimer = setTimeout(() => controller.abort(), 20000);
            try {
                const apiRes = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller.signal
                });
                if (apiRes.ok) {
                    console.log(`E-mail envoyé via ${endpoint} !`);
                    return { ok: true, via: endpoint };
                }
                console.warn(`Réponse ${endpoint} non OK :`, apiRes.status);
            } catch (err) {
                console.warn(`${endpoint} injoignable :`, err.name === 'AbortError' ? 'délai dépassé (20 s)' : err.message);
            } finally {
                clearTimeout(abortTimer);
            }
        }

        // Option 2 : EmailJS client (uniquement si la clé est renseignée)
        if (EMAILJS_PUBLIC_KEY && typeof emailjs !== 'undefined' && emailjs.send) {
            try {
                emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
                // Email de félicitations à l'utilisateur
                await emailjs.send("catalo_service", "template_user_vip", {
                    to_email: userData.email,
                    to_name: userData.fullName,
                    pass_id: userData.passId,
                    role: userData.role
                });

                // Copie à l'administrateur georgeskorogone1@gmail.com
                await emailjs.send("catalo_service", "template_admin_copy", {
                    admin_email: ADMIN_NOTIFICATION_EMAIL,
                    user_name: userData.fullName,
                    user_email: userData.email,
                    user_phone: userData.phone,
                    user_role: userData.role,
                    pass_id: userData.passId
                });
                console.log("E-mails transmis via EmailJS");
                return { ok: true, via: 'emailjs' };
            } catch (emailErr) {
                console.warn("Notification EmailJS échouée :", emailErr.message);
            }
        }
        return { ok: false, via: null };
    }


    // --- 5. FORM SUBMISSION & LOCALSTORAGE PERSISTENCE ---
    const waitlistForm = document.getElementById('waitlistForm');
    const modalFormHeader = document.getElementById('modalFormHeader');
    const modalSuccessState = document.getElementById('modalSuccessState');
    const registeredName = document.getElementById('registeredName');
    const passHolder = document.getElementById('passHolder');
    const passRole = document.getElementById('passRole');
    const passNumber = document.getElementById('passNumber');
    const refLinkInput = document.getElementById('refLinkInput');
    const copyRefBtn = document.getElementById('copyRefBtn');

    // Check if user is already registered in LocalStorage
    const storedUser = localStorage.getItem('catalo_vip_user');
    if (storedUser) {
        try {
            const userData = JSON.parse(storedUser);
            renderVipPass(userData);
        } catch (e) {
            console.error(e);
        }
    }

    function renderVipPass(user) {
        if (waitlistForm) waitlistForm.style.display = 'none';
        if (modalFormHeader) modalFormHeader.style.display = 'none';
        if (modalSuccessState) modalSuccessState.style.display = 'block';

        if (registeredName) registeredName.textContent = user.fullName.split(' ')[0];
        if (passHolder) passHolder.textContent = user.fullName;
        
        const roleText = user.role === 'VENDEUR' ? 'Vendeur VIP' : (user.role === 'ACHETEUR' ? 'Acheteur VIP' : 'Membre VIP');
        if (passRole) passRole.textContent = roleText;

        const idNum = String(user.passId || Math.floor(Math.random() * 800) + 100).padStart(4, '0');
        if (passNumber) passNumber.textContent = `#${idNum}`;
        if (refLinkInput) refLinkInput.value = `https://catalo.app/vip?ref=${idNum}`;
    }

    if (waitlistForm) {
        waitlistForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const fullName = document.getElementById('fullName').value.trim();
            const email = document.getElementById('emailInput').value.trim();
            const phone = document.getElementById('phoneInput').value.trim();
            const roleEl = document.querySelector('input[name="userRole"]:checked');
            const role = roleEl ? roleEl.value : 'VENDEUR';
            const submitBtn = waitlistForm.querySelector('button[type="submit"]');

            if (!fullName || !email || !phone) {
                showToast('Veuillez remplir tous les champs', 'warning');
                return;
            }

            // Bouton en mode chargement
            const originalBtnText = submitBtn ? submitBtn.textContent : '✔ Valider mon inscription VIP';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = '⏳ Validation & Enregistrement Firebase…';
            }

            const passId = Math.floor(Math.random() * 500) + 100;
            const userData = {
                fullName,
                email,
                phone,
                role,
                passId,
                registeredAt: new Date().toISOString()
            };

            try {
                // 1. Sauvegarde dans le LocalStorage local
                localStorage.setItem('catalo_vip_user', JSON.stringify(userData));

                // 2. Enregistrement dans Firebase Firestore (ne doit jamais figer l'écran)
                const savedInFirebase = await saveToFirebaseFirestore(userData);

                // 3. Envoi d'email de confirmation à l'utilisateur + Copie admin
                const mailResult = await triggerEmailNotifications(userData);

                // Décrémenter le compteur de places VIP restantes
                const spotsCountEl = document.getElementById('spotsCount');
                if (spotsCountEl) {
                    const currentSpots = parseInt(spotsCountEl.textContent, 10) || 37;
                    spotsCountEl.textContent = Math.max(1, currentSpots - 1);
                }

                showToast(
                    mailResult && mailResult.ok
                        ? `Bienvenue ${fullName.split(' ')[0]} ! E-mail de confirmation envoyé à ${email} ✓`
                        : `Bienvenue ${fullName.split(' ')[0]} ! Inscription enregistrée ✓ (e-mail : serveur SMTP indisponible ou délai dépassé)`
                );
            } catch (err) {
                console.error('Erreur d\'inscription:', err);
                showToast(`Un souci est survenu : ${err.message}. Réessayez.`, 'warning');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = originalBtnText;
                }
            }
            renderVipPass(userData);
        });
    }

    // --- 6. COPY REFERRAL LINK ---
    if (copyRefBtn && refLinkInput) {
        copyRefBtn.addEventListener('click', () => {
            refLinkInput.select();
            navigator.clipboard.writeText(refLinkInput.value).then(() => {
                showToast('Lien de parrainage copié !');
            }).catch(() => {
                showToast('Lien sélectionné, faites Copier');
            });
        });
    }

    // --- 6b. RÉINITIALISATION POUR RE-TESTER UNE INSCRIPTION ---
    // Le pass VIP étant mémorisé dans le LocalStorage, ce bouton (visible
    // dans l'état succès) vide la mémoire et redonne le formulaire vierge.
    const resetVipBtn = document.getElementById('resetVipBtn');
    if (resetVipBtn) {
        resetVipBtn.addEventListener('click', () => {
            localStorage.removeItem('catalo_vip_user');
            if (waitlistForm) waitlistForm.style.display = '';
            if (modalFormHeader) modalFormHeader.style.display = '';
            if (modalSuccessState) modalSuccessState.style.display = 'none';
            ['fullName', 'emailInput', 'phoneInput'].forEach(id => {
                const field = document.getElementById(id);
                if (field) field.value = '';
            });
            showToast('Formulaire réinitialisé — vous pouvez re-tester l\u2019inscription.');
        });
    }


    // --- 7. TOAST NOTIFICATION UTILITY ---
    function showToast(message) {
        const toast = document.getElementById('toastNotif');
        const toastMessage = document.getElementById('toastMessage');

        if (!toast || !toastMessage) return;

        toastMessage.textContent = message;
        toast.style.display = 'flex';

        setTimeout(() => {
            toast.style.display = 'none';
        }, 4500);
    }

    // --- 8. DYNAMIC ROLE SELECTOR STYLING ---
    const roleOptions = document.querySelectorAll('.role-option');
    roleOptions.forEach(option => {
        option.addEventListener('click', () => {
            roleOptions.forEach(o => o.classList.remove('active'));
            option.classList.add('active');
            const radio = option.querySelector('input[type="radio"]');
            if (radio) radio.checked = true;
        });
    });

    // --- 9. RÉVÉLATION AU DÉFILEMENT (entrée "de la vitrine") ---
    const revealEls = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
        const revealObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('in');
                    revealObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        revealEls.forEach(el => revealObserver.observe(el));
    } else {
        revealEls.forEach(el => el.classList.add('in'));
    }

});

