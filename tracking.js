(() => {
  'use strict';
  if (window.__kdfTrackingInitialized) return;
  window.__kdfTrackingInitialized = true;

  // TEMPORARY until 30 Apr 2027, then 'opt-in'
  const CONSENT_MODEL = 'opt-out';

  const preview = document.currentScript?.hasAttribute('data-kdf-preview');
  const production = !preview && window.location.protocol === 'https:' &&
    ['krishnadancefactory.in', 'www.krishnadancefactory.in'].includes(window.location.hostname);
  const key = preview ? 'kdf-preview-consent-v1' : 'kdf-consent-v1';
  const lifetime = 180 * 24 * 60 * 60 * 1000;

  function isOptInRegion() {
    try {
      if (!window.Intl || !Intl.DateTimeFormat) return true; // Undetermined -> strictly opt-in
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz || typeof tz !== 'string') return true; // Undetermined -> strictly opt-in
      // EEA, UK, Switzerland, and Atlantic/Arctic territories
      if (tz.startsWith('Europe/') ||
          tz.startsWith('Atlantic/Reykjavik') ||
          tz.startsWith('Atlantic/Canary') ||
          tz.startsWith('Atlantic/Madeira') ||
          tz.startsWith('Atlantic/Faroe') ||
          tz.startsWith('Arctic/Longyearbyen') ||
          tz === 'UTC' || tz === 'GMT' || tz === 'WET' || tz === 'CET' || tz === 'EET') {
        return true;
      }
      return false;
    } catch (_) {
      return true; // Any error/failure -> strictly opt-in
    }
  }

  const requiresOptIn = CONSENT_MODEL !== 'opt-out' || isOptInRegion();
  let choice = { analytics: false, marketing: false };
  let saved = false;

  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (stored && stored.version === 1 && Number.isFinite(stored.time) &&
        stored.time <= Date.now() && Date.now() - stored.time < lifetime &&
        typeof stored.analytics === 'boolean' && typeof stored.marketing === 'boolean') {
      choice = stored;
      saved = true;
    }
  } catch (_) { /* Missing or blocked storage leaves default in effect. */ }

  // If visitor has not saved a choice, apply the default based on region & model
  if (!saved) {
    if (!requiresOptIn) {
      choice = { analytics: true, marketing: true };
    } else {
      choice = { analytics: false, marketing: false };
    }
  }

  const ids = {
    ga4: 'G-9EC735TX9M',
    clarity: 'yuy9ozgueq',
    meta: '2382786972494968'
  };

  let gaLoaded = false, clarityLoaded = false, metaLoaded = false;
  window.dataLayer = window.dataLayer || [];
  const enqueue = function () { window.dataLayer.push(arguments); };

  const debounceWindow = 2000;
  const lastContactClicks = new Map();

  function detectContentCategory() {
    const p = (window.location.pathname || '').toLowerCase();
    if (p.includes('wedding')) return 'Wedding Choreography';
    if (p.includes('salsa') || p.includes('bachata')) return 'Salsa Bachata';
    if (p.includes('private')) return 'Private Classes';
    if (p.includes('kids')) return 'Kids Dance';
    return 'General';
  }

  function handleContactConversion(eventName, params) {
    params = params || {};
    let rawDestination = params.event_label || '';
    let cleanDestination = rawDestination;

    // Privacy Sanitization: strip ?text= and query parameters from WhatsApp or Phone URLs
    if (cleanDestination.includes('wa.me') || cleanDestination.includes('whatsapp.com')) {
      try {
        const u = new URL(cleanDestination, window.location.href);
        cleanDestination = u.origin + u.pathname;
      } catch (_) {}
    } else if (cleanDestination.startsWith('tel:')) {
      cleanDestination = cleanDestination.split('?')[0];
    }
    params.event_label = cleanDestination;

    // Debounce rapid multi-clicks within 2000ms per destination URL
    const now = Date.now();
    const lastTime = lastContactClicks.get(cleanDestination) || 0;
    if (now - lastTime < debounceWindow) {
      return null;
    }
    lastContactClicks.set(cleanDestination, now);

    // Deterministic Event ID (timestamp + random string) for CAPI deduplication
    const eventId = 'kdf_' + now + '_' + Math.random().toString(36).slice(2, 9);
    params.event_id = eventId;
    params.transaction_id = eventId;

    // Honor consent and production guard
    if (choice.marketing && production) {
      const isWhatsApp = eventName === 'click_whatsapp' || cleanDestination.includes('wa.me') || cleanDestination.includes('whatsapp');
      const contentName = isWhatsApp ? 'WhatsApp Inquiry' : 'Phone Call';
      const category = detectContentCategory();

      const metaPayload = {
        content_name: contentName,
        content_category: category,
        event_label: cleanDestination,
        event_id: eventId
      };

      // Support Meta Test Events tool code via URL (?test_event_code=...) or window global
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const testCode = urlParams.get('test_event_code') || urlParams.get('meta_test_code') || window.__kdfMetaTestEventCode;
        if (testCode) {
          metaPayload.test_event_code = testCode;
        }
      } catch (_) {}

      // Dispatch via Meta Pixel SDK (uses non-blocking async image beacon)
      if (window.fbq) {
        window.fbq('trackSingle', ids.meta, 'Contact', metaPayload, { eventID: eventId });
      }
    }

    return eventId;
  }

  // Intercept delegated link clicks at capture phase for maximum reliability on mobile
  document.addEventListener('click', event => {
    const link = event.target && event.target.closest && event.target.closest('a[href*="wa.me"], a[href^="tel:"], a[href^="whatsapp:"]');
    if (!link) return;
    const href = link.getAttribute('href') || link.href || '';
    const isCall = href.startsWith('tel:');
    handleContactConversion(isCall ? 'click_call' : 'click_whatsapp', {
      event_label: href
    });
  }, true);

  // Discard pre-consent or opted-out interactions; sanitize WhatsApp enquiry text and trigger Meta Contact
  window.gtag = function () {
    if (arguments[0] === 'event' && !choice.analytics && !choice.marketing) return;
    if (arguments[0] === 'event' && arguments[2] && typeof arguments[2] === 'object') {
      const eventName = arguments[1];
      const params = arguments[2];
      if (['click_whatsapp', 'click_call'].includes(eventName)) {
        handleContactConversion(eventName, params);
      } else if (eventName === 'wedding_inquiry_handoff') {
        if (choice.marketing && production && window.fbq) {
          window.fbq('trackSingle', ids.meta, 'Lead', { content_name: 'Wedding Inquiry', content_category: detectContentCategory() }, { eventID: 'kdf_lead_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9) });
        }
      } else if (typeof params.event_label === 'string' && params.event_label.includes('wa.me')) {
        try {
          const u = new URL(params.event_label, window.location.href);
          params.event_label = u.origin + u.pathname;
        } catch (_) {}
      }
    }
    if (arguments[0] !== 'event' || choice.analytics) enqueue.apply(null, arguments);
  };

  const defaultAnalytics = choice.analytics ? 'granted' : 'denied';
  const defaultMarketing = choice.marketing ? 'granted' : 'denied';
  enqueue('consent', 'default', {
    analytics_storage: defaultAnalytics,
    ad_storage: defaultMarketing,
    ad_user_data: defaultMarketing,
    ad_personalization: defaultMarketing
  });

  function load(src) {
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  }

  function maskFormFields() {
    try {
      document.querySelectorAll('input, textarea, select').forEach(el => {
        if (!el.hasAttribute('data-clarity-mask')) el.setAttribute('data-clarity-mask', 'true');
      });
    } catch (_) {}
  }

  function apply() {
    const analytics = choice.analytics ? 'granted' : 'denied';
    const marketing = choice.marketing ? 'granted' : 'denied';

    // Honor DECIDED rule: No Advanced Consent Mode cookieless pings for opted-out users
    window['ga-disable-' + ids.ga4] = !choice.analytics;

    enqueue('consent', 'update', {
      analytics_storage: analytics,
      ad_storage: marketing,
      ad_user_data: marketing,
      ad_personalization: marketing
    });
    enqueue('set', {
      allow_google_signals: choice.marketing,
      allow_ad_personalization_signals: choice.marketing
    });

    if (!production) return;

    if (choice.analytics && !gaLoaded) {
      gaLoaded = true;
      enqueue('js', new Date());
      enqueue('config', ids.ga4, {
        allow_google_signals: choice.marketing,
        allow_ad_personalization_signals: choice.marketing
      });
      load('https://www.googletagmanager.com/gtag/js?id=' + ids.ga4);
    }

    if (choice.analytics && !clarityLoaded) {
      clarityLoaded = true;
      window.clarity = window.clarity || function () {
        (window.clarity.q = window.clarity.q || []).push(arguments);
      };
      window.clarity('consentv2', { analytics_Storage: analytics, ad_Storage: marketing });
      load('https://www.clarity.ms/tag/' + ids.clarity);
      maskFormFields();
    } else if (clarityLoaded) {
      window.clarity('consentv2', { analytics_Storage: analytics, ad_Storage: marketing });
    }

    if (choice.marketing && !metaLoaded) {
      metaLoaded = true;
      if (!window.fbq) {
        const fbq = window.fbq = function () {
          if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
          else fbq.queue.push(arguments);
        };
        window._fbq = window._fbq || fbq;
        fbq.push = fbq;
        fbq.loaded = true;
        fbq.version = '2.0';
        fbq.queue = [];
        load('https://connect.facebook.net/en_US/fbevents.js');
      }
      window.fbq('consent', 'grant');
      window.fbq('init', ids.meta);
      window.fbq('trackSingle', ids.meta, 'PageView');
      const viewCategory = detectContentCategory();
      if (viewCategory !== 'General') {
        window.fbq('trackSingle', ids.meta, 'ViewContent', { content_name: viewCategory + ' Page', content_category: viewCategory });
      }
    } else if (metaLoaded) {
      window.fbq('consent', choice.marketing ? 'grant' : 'revoke');
    }
  }

  apply();

  let dialog, banner, previousFocus;

  function clearOptionalCookies() {
    const paths = new Set(['/']);
    const parts = window.location.pathname.split('/').filter(Boolean);
    let path = '';
    for (const part of parts) {
      path += '/' + part;
      paths.add(path);
      paths.add(path + '/');
    }
    for (const entry of document.cookie.split(';')) {
      const name = entry.split('=')[0].trim();
      if (!/^(_ga($|_)|_gid$|_gat|_gcl_|_clck$|_clsk$|_fbp$|_fbc$)/.test(name)) continue;
      for (const cookiePath of paths) {
        for (const domain of ['', window.location.hostname, '.krishnadancefactory.in']) {
          document.cookie = name + '=; Max-Age=0; path=' + cookiePath + (domain ? '; domain=' + domain : '') + '; SameSite=Lax';
        }
      }
    }
  }

  function save(next) {
    const revoked = (choice.analytics && !next.analytics) || (choice.marketing && !next.marketing);
    choice = { version: 1, time: Date.now(), analytics: next.analytics, marketing: next.marketing };
    try {
      localStorage.setItem(key, JSON.stringify(choice));
    } catch (_) {}
    saved = true;
    apply();
    if (banner) banner.hidden = true;
    if (dialog && dialog.open) dialog.close();
    if (revoked) {
      if (!preview) clearOptionalCookies();
      window.location.reload();
    }
  }

  function openPreferences() {
    previousFocus = document.activeElement;
    if (dialog) {
      dialog.querySelector('[name="analytics"]').checked = choice.analytics;
      dialog.querySelector('[name="marketing"]').checked = choice.marketing;
      dialog.showModal();
    }
  }

  function mount() {
    banner = document.createElement('section');
    banner.className = 'kdf-cookie-banner';
    banner.setAttribute('aria-label', 'Cookie choices');
    banner.hidden = saved;

    if (!requiresOptIn) {
      // Opt-out region: inform visitor that analytics/ads are active by default with one-click opt-out
      banner.innerHTML = `<div><strong>Your privacy choices</strong><p>We use Google Analytics, Microsoft Clarity and Meta Pixel to understand visits and measure advertising by default. You can opt out anytime. <a href="/privacy-policy/">Privacy Policy</a></p><p style="font-size:13px;color:#57504b;margin-top:2px;">हम एनालिटिक्स और विज्ञापनों के लिए कुकीज़ का उपयोग करते हैं। आप कभी भी ऑप्ट-आउट कर सकते हैं।</p></div><div class="kdf-cookie-actions"><button type="button" data-choice="optout">Opt out</button><button type="button" data-choice="manage">Manage choices</button><button type="button" data-choice="accept">Got it</button></div>`;
    } else {
      // Opt-in region (EEA, UK, Switzerland, or undetermined): strict opt-in
      banner.innerHTML = `<div><strong>Your privacy choices</strong><p>With your permission, we use Google Analytics and Microsoft Clarity (including session replay) to understand visits, and Meta Pixel and advertising features to measure and personalise ads. <a href="/privacy-policy/">Privacy Policy</a></p></div><div class="kdf-cookie-actions"><button type="button" data-choice="reject">Reject optional</button><button type="button" data-choice="manage">Manage choices</button><button type="button" data-choice="accept">Accept all</button></div>`;
    }
    if (preview) {
      banner.firstElementChild.innerHTML = '<strong>Your privacy choices</strong><p>Google Analytics, Microsoft Clarity and Meta Pixel are paused in this preview. <a href="/privacy-policy/">Privacy Policy</a></p>';
    }
    const bannerSlot = document.querySelector('[data-kdf-cookie-slot]') || document.body;
    bannerSlot.appendChild(banner);

    dialog = document.createElement('dialog');
    dialog.className = 'kdf-cookie-dialog';
    dialog.setAttribute('aria-labelledby', 'kdf-cookie-title');
    dialog.innerHTML = `<h2 id="kdf-cookie-title">Cookie preferences</h2><p>You can change your choices anytime. For visitors in India and non-European regions, website analytics and advertising measurement are active by default. For visitors in the EEA, UK and Switzerland, optional tracking stays off until chosen.</p><p><strong>Essential preferences — always active</strong><br>We store your choices on this device for up to 180 days.</p><label><input type="checkbox" name="analytics"> Analytics and website replay</label><p>Google Analytics and Microsoft Clarity: visits, interactions, heatmaps and session replay.</p><label><input type="checkbox" name="marketing"> Advertising</label><p>Meta Pixel and advertising features: ad measurement, audience matching and personalisation. Phone/WhatsApp button clicks do not confirm a booking.</p><p><a href="/privacy-policy/">Read the Privacy Policy</a></p><div class="kdf-cookie-actions"><button type="button" data-choice="reject">Opt out of all</button><button type="button" data-choice="save">Save choices</button><button type="button" data-choice="close">Close</button></div>`;
    document.body.appendChild(dialog);

    dialog.addEventListener('close', () => {
      if (previousFocus) previousFocus.focus();
    });

    document.addEventListener('click', event => {
      const control = event.target.closest('[data-cookie-preferences], [data-choice]');
      if (!control) return;
      if (control.hasAttribute('data-cookie-preferences')) {
        event.preventDefault();
        openPreferences();
        return;
      }
      if (!banner.contains(control) && !dialog.contains(control)) return;
      const action = control.dataset.choice;
      if (action === 'manage') openPreferences();
      if (action === 'close') dialog.close();
      if (action === 'accept') save({ analytics: true, marketing: true });
      if (action === 'optout' || action === 'reject') save({ analytics: false, marketing: false });
      if (action === 'save') {
        save({
          analytics: dialog.querySelector('[name="analytics"]').checked,
          marketing: dialog.querySelector('[name="marketing"]').checked
        });
      }
    });

    maskFormFields();
  }

  window.addEventListener('storage', event => {
    if (event.key === key) window.location.reload();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
