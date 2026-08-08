/**
 * CATALO — ANALYTICS LIGHT
 * Trace chaque visite (session) et chaque interaction importante sur la landing,
 * puis les enregistre dans Firestore (collection "visits").
 * Les données sont affichées sur le dashboard /admin.
 */
(function () {
    if (typeof firebase === 'undefined' || typeof firebase.firestore !== 'function') return;

    var pageName = (location.pathname.split('/').pop() || 'index').toLowerCase();
    if (pageName.indexOf('admin') === 0) return;

    var VKEY = 'catalo_visitor_id';
    var SKEY = 'catalo_session_id';
    var STIME = 'catalo_session_start';

    // --- identifiants visiteur & session ---
    function uid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
    }

    var visitorId = localStorage.getItem(VKEY);
    if (!visitorId) {
        visitorId = uid();
        localStorage.setItem(VKEY, visitorId);
    }

    var sessionId = localStorage.getItem(SKEY);
    var sessionStart = parseInt(localStorage.getItem(STIME) || '0', 10);
    var now = Date.now();
    if (!sessionId || (now - sessionStart) > 30 * 60 * 1000) {
        sessionId = uid();
        localStorage.setItem(SKEY, sessionId);
        localStorage.setItem(STIME, String(now));
        sessionStart = now;
    }

    // ---------- envoi Firestore ----------
    var db = null;
    try { db = firebase.firestore(); } catch (e) { return; }

    var queue = [];
    var flushing = false;

    function flush() {
        if (flushing || !queue.length) return;
        flushing = true;
        var batch = [];
        while (queue.length) batch.push(queue.shift());
        Promise.all(batch.map(function (doc) {
            try { return db.collection('visits').add(doc); }
            catch (e) { return Promise.reject(e); }
        })).catch(function () {}).finally(function () {
            flushing = false;
            if (queue.length) flush();
        });
    }

    function track(type, data, opts) {
        var doc = {
            type: type,
            at: Date.now(),
            atISO: new Date().toISOString(),
            visitorId: visitorId,
            sessionId: sessionId,
            page: location.pathname
        };
        for (var k in (data || {})) doc[k] = data[k];
        queue.push(doc);
        if (opts && opts.keepOpen !== true) flush();
    }

    // ---------- page_view : une seule fois par visite de page ----------
    var viewKey = 'catalo_viewed_' + location.pathname;
    if (!sessionStorage.getItem(viewKey)) {
        sessionStorage.setItem(viewKey, '1');
        try {
            track('page_view', {
                referrer: document.referrer || '',
                referrerHost: (function () {
                    try { return new URL(document.referrer).host; } catch (e) { return ''; }
                })(),
                ua: navigator.userAgent,
                lang: navigator.language || '',
                tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
                device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
                screen: screen.width + 'x' + screen.height,
                href: location.href
            }, { keepOpen: true });
        } catch (e) {}
    }

    // ---------- durée de session ----------
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden' && sessionStart) {
            track('session_end', { duration_s: Math.round((Date.now() - sessionStart) / 1000) }, { keepOpen: true });
        }
    });
    window.addEventListener('beforeunload', function () {
        if (sessionStart) {
            track('session_end', { duration_s: Math.round((Date.now() - sessionStart) / 1000) });
        }
    });

    // ---------- interactions ----------
    function wire(selector, type, getData) {
        var el = document.querySelector(selector);
        if (!el) return;
        el.addEventListener('click', function () {
            var data = getData ? getData(el) : {};
            data.id = el.id || '';
            data.label = (el.textContent || '').trim().slice(0, 60);
            track(type, data);
        });
    }

    wire('.cta-btn', 'cta_click');
    ['openModalNavBtn', 'openModalHeroBtn', 'openModalBottomBtn', 'simCtaBtn'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('click', function () {
            track('cta_click', { target: id, phase: 'hero-button' });
        });
    });

    wire('.faq-question', 'faq_open', function (el) {
        var items = document.querySelectorAll('.faq-item');
        var idx = Array.prototype.indexOf.call(items, el.closest('.faq-item'));
        return { q_index: idx };
    });

    var simThrottle = 0;
    ['salesRange', 'priceRange'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', function () {
            var t = Date.now();
            if (t - simThrottle < 4000) return;
            simThrottle = t;
            var s = document.getElementById('salesRange');
            var p = document.getElementById('priceRange');
            track('simulator_recalc', {
                ventes: s ? s.value : '',
                prix: p ? p.value : ''
            });
        });
    });

    // interactions trop "générales" : on les cible par id si le bouton en a un
    document.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('[id]') : null;
        if (!t || !t.id || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
        var known = ['openModalNavBtn', 'openModalHeroBtn', 'openModalBottomBtn', 'simCtaBtn',
                     'closeModalBtn', 'finishSuccessBtn', 'copyRefBtn'];
        if (known.indexOf(t.id) !== -1) {
            track('ui_click', { id: t.id });
        }
    });

    // --- formulaire soumis avec succès : surveille l'apparition du ticket VIP ---
    var successEl = document.getElementById('modalSuccessState');
    if (successEl && 'MutationObserver' in window) {
        var lastRecorded = 0;
        var obs = new MutationObserver(function () {
            if (successEl.style.display === 'block' && Date.now() - lastRecorded > 3000) {
                lastRecorded = Date.now();
                track('vip_signup', {
                    role: (document.querySelector('input[name="userRole"]:checked') || {}).value || 'VENDEUR'
                });
            }
        });
        obs.observe(successEl, { attributes: true, attributeFilter: ['style'] });
    }

    // ---------- profondeur de scroll (25/50/75/100) : une fois par session ----------
    var depths = {};
    var scrollTicking = false;
    window.addEventListener('scroll', function () {
        if (scrollTicking) return;
        scrollTicking = true;
        setTimeout(function () {
            scrollTicking = false;
            var max = document.documentElement.scrollHeight - window.innerHeight;
            if (max <= 0) return;
            var depth = Math.min(100, Math.round((window.scrollY / max) * 100));
            [25, 50, 75, 100].forEach(function (d) {
                if (depth >= d && !depths[d]) {
                    depths[d] = true;
                    track('scroll_' + d, { scrollY: window.scrollY });
                }
            });
        }, 300);
    }, { passive: true });

    flush();
})();