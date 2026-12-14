/* MELTDOWN - AdMob bridge (banner shown on menu / game-over screens only) */
(function () {
    'use strict';

    var AdMob = (window.capacitorStripe && window.capacitorStripe.AdMob) || null;
    var BANNER_ID = 'ca-app-pub-4822909337458174/3297425095';

    var initialised = false;
    var bannerShown = false;
    var lastError = '';

    function init() {
        if (initialised || !AdMob) return Promise.resolve();
        initialised = true;
        return AdMob.initialize({}).catch(function (e) {
            lastError = 'init: ' + e;
        });
    }

    function showBanner() {
        if (!AdMob || bannerShown) return Promise.resolve();
        bannerShown = true;
        return init().then(function () {
            return AdMob.showBanner({
                adId: BANNER_ID,
                adSize: 'ADAPTIVE_BANNER',
                position: 'BOTTOM_CENTER',
                margin: 0,
                isTesting: false,
                npa: false
            });
        }).catch(function (e) {
            lastError = 'show: ' + e;
            bannerShown = false;
        });
    }

    function hideBanner() {
        if (!AdMob || !bannerShown) return Promise.resolve();
        bannerShown = false;
        return AdMob.hideBanner().catch(function (e) {
            lastError = 'hide: ' + e;
        });
    }

    function isVisible(id) {
        var el = document.getElementById(id);
        if (!el) return false;
        var style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    }

    function tick() {
        /* Menu, level-clear and game-over screens: show. During play and in the store: hide. */
        var safeScreen = isVisible('menu-overlay') || isVisible('ui');
        if (safeScreen) {
            showBanner();
        } else {
            hideBanner();
        }
    }

    window.MeltdownAds = {
        showBanner: showBanner,
        hideBanner: hideBanner,
        lastError: function () { return lastError; },
        available: function () { return !!AdMob; }
    };

    window.addEventListener('load', function () {
        setTimeout(tick, 1500);
        setInterval(tick, 1200);
    });
})();
