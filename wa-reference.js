/* ==========================================================================
   Source-based WhatsApp Prefilled Message Attribution (shared)
   Same logic and session key as home.js / kids & salsa script.js, for pages
   that don't load those scripts. Appends "Reference: …" to every wa.me message.
   ========================================================================== */
(function () {
  'use strict';

  const SOURCE_LABELS = {
    GOOGLE_ADS: 'Reference: Google Ads',
    GBP: 'Reference: Google Business Profile',
    GOOGLE_ORGANIC: 'Reference: Google Organic',
    REDDIT: 'Reference: Reddit',
    UNKNOWN: 'Reference: Website — source unknown'
  };

  const SESSION_STORAGE_KEY = 'kdf_visitor_source';

  // Adds the Google Ads campaign / keyword (from utm_campaign, utm_term) to the Reference line.
  function withAdsDetail(label) {
    try {
      const p = new URLSearchParams(window.location.search);
      const clean = v => (v || '').trim().replace(/[^\w .+-]/g, '').slice(0, 40);
      const camp = clean(p.get('utm_campaign')), term = clean(p.get('utm_term'));
      return label + (camp ? ' | ' + camp : '') + (term ? ' | kw: ' + term : '');
    } catch { return label; }
  }

  function detectVisitorSource() {
    let searchParams;
    try {
      searchParams = new URLSearchParams(window.location.search);
    } catch {
      searchParams = new URLSearchParams();
    }

    const hasParam = key => searchParams.has(key) && (searchParams.get(key) || '').trim() !== '';
    const getParam = key => (searchParams.get(key) || '').trim().toLowerCase();

    const hasGoogleClickId = hasParam('gclid') || hasParam('gbraid') || hasParam('wbraid') || hasParam('gad_source');
    const utmMedium = getParam('utm_medium');
    const utmSource = getParam('utm_source');
    const utmCampaign = getParam('utm_campaign');
    const utmContent = getParam('utm_content');

    const isExplicitNonGoogle = /^(facebook|fb|instagram|ig|meta|bing|linkedin|twitter|x|tiktok|pinterest|youtube)$/i.test(utmSource) ||
      utmSource.includes('facebook') || utmSource.includes('instagram') || utmSource.includes('meta');

    const isGoogleSource = !isExplicitNonGoogle && (
      /^(google|google_ads|googleads|adwords|googlesearch|google-ads)$/i.test(utmSource) ||
      utmSource.includes('google') ||
      utmSource.includes('adwords')
    );

    // 1. Google Ads (click IDs, or paid medium with a confirmed Google source/campaign)
    const isPaidMedium = /^(cpc|ppc|paid|paidsearch|cpm|cpv|cpa)$/i.test(utmMedium);
    const isGooglePaidCampaign = /(google_ads|googleads|adwords)/i.test(utmCampaign);
    if (!isExplicitNonGoogle && (hasGoogleClickId || (isPaidMedium && (isGoogleSource || isGooglePaidCampaign)))) {
      return withAdsDetail(SOURCE_LABELS.GOOGLE_ADS);
    }

    // 2. Google Business Profile
    const isGbpCampaign = /(gbp|gmb|gbp_listing|google_business_profile|googlebusinessprofile|local)/i.test(utmCampaign);
    const isGbpContent = /(primary_website_button|gbp|gmb)/i.test(utmContent);
    const isGbpSource = /^(gbp|gmb|google_business_profile|googlebusinessprofile)$/i.test(utmSource);
    const isGbpMedium = /^(gbp|gmb|maps|local)$/i.test(utmMedium);
    if (!isExplicitNonGoogle && (isGbpCampaign || isGbpContent || isGbpSource || isGbpMedium)) {
      return SOURCE_LABELS.GBP;
    }

    // 3. Google Organic (organic UTM from Google, or a Google search referrer)
    const isGoogleOrganicUtm = isGoogleSource && utmMedium === 'organic';
    let referrerUrl = null;
    if (document.referrer) {
      try {
        referrerUrl = new URL(document.referrer);
      } catch {
        referrerUrl = null;
      }
    }
    const isCurrentHost = referrerUrl && referrerUrl.hostname === window.location.hostname;
    const isGoogleSearchReferrer = !isCurrentHost && !isExplicitNonGoogle && !utmSource && (
      (referrerUrl && /(^|\.)google\.[a-z.]+$/i.test(referrerUrl.hostname)) ||
      (document.referrer && /^android-app:\/\/com\.google\.android\.googlequicksearchbox(\/|$)/i.test(document.referrer))
    );
    if (isGoogleOrganicUtm || isGoogleSearchReferrer) {
      return SOURCE_LABELS.GOOGLE_ORGANIC;
    }

    // 4. Reddit (utm_source=reddit, or an untagged visit from a Reddit link or the Android app)
    const isRedditReferrer = !utmSource && (
      (referrerUrl && /(^|\.)reddit\.com$/i.test(referrerUrl.hostname)) ||
      /^android-app:\/\/com\.reddit\.frontpage(\/|$)/i.test(document.referrer || '')
    );
    if (utmSource === 'reddit' || isRedditReferrer) {
      return SOURCE_LABELS.REDDIT;
    }

    return null;
  }

  // The source is also remembered for 30 days, so a visitor who clicked an ad, closed the tab and
  // came back directly is still credited to that ad. Not stored when the visitor has declined tracking.
  const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;

  function mayRemember() {
    try {
      const c = JSON.parse(window.localStorage.getItem('kdf-consent-v1'));
      if (c && c.version === 1 && Date.now() - c.time < 180 * 24 * 60 * 60 * 1000) {
        return Boolean(c.analytics || c.marketing);
      }
    } catch { /* no saved choice */ }
    try {
      // No saved choice: same opt-in regions as tracking.js stay opted out.
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      return Boolean(tz) && !/^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Faroe)|Arctic\/|UTC$|GMT$|WET$|CET$|EET$)/.test(tz);
    } catch {
      return false;
    }
  }

  // Direct = typed, bookmarked or internal. A tagged link or another website is a new source.
  function isDirectArrival() {
    try {
      if (new URLSearchParams(window.location.search).get('utm_source')) return false;
      return !document.referrer || new URL(document.referrer).hostname === window.location.hostname;
    } catch {
      return false;
    }
  }

  function getPreservedSource() {
    try {
      const current = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (current) return current;
    } catch {
      // sessionStorage unavailable in restricted/sandboxed contexts
    }
    try {
      if (!isDirectArrival() || !mayRemember()) {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }
      const saved = JSON.parse(window.localStorage.getItem(SESSION_STORAGE_KEY));
      if (saved && typeof saved.label === 'string' && Date.now() - saved.time < REMEMBER_MS) return saved.label;
    } catch {
      // localStorage unavailable or unreadable
    }
    return null;
  }

  function setPreservedSource(source) {
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, source);
    } catch {
      // sessionStorage unavailable in restricted/sandboxed contexts
    }
    if (source === SOURCE_LABELS.UNKNOWN) return;
    try {
      if (mayRemember()) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ label: source, time: Date.now() }));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // localStorage unavailable
    }
  }

  function resolveVisitorSource() {
    const detected = detectVisitorSource();
    if (detected) {
      setPreservedSource(detected);
      return detected;
    }
    const preserved = getPreservedSource();
    if (preserved) return preserved;
    setPreservedSource(SOURCE_LABELS.UNKNOWN);
    return SOURCE_LABELS.UNKNOWN;
  }

  const sourceLabel = resolveVisitorSource();

  function withWhatsAppReference(message) {
    const text = message.trim();
    if (/\n\nReference: /.test(text)) return text;
    return text ? `${text}\n\n${sourceLabel}` : sourceLabel;
  }

  window.kdfWithWhatsAppReference = withWhatsAppReference;

  function applyReference(link) {
    let destination;
    try {
      destination = new URL(link.getAttribute('href'), window.location.href);
    } catch {
      return;
    }
    if (destination.hostname !== 'wa.me') return;

    const currentText = destination.searchParams.get('text') || '';
    if (/\n\nReference: /.test(currentText)) return; // already labelled

    if (link.getAttribute('data-original-href') === null) {
      link.setAttribute('data-original-href', link.getAttribute('href'));
    }
    const baseText = currentText.trim();
    link.setAttribute('data-base-text', baseText);
    const updatedText = withWhatsAppReference(baseText);
    link.setAttribute('href', `${destination.origin}${destination.pathname}?text=${encodeURIComponent(updatedText)}`);
  }

  function updateWhatsAppLinks() {
    document.querySelectorAll('a[href*="wa.me"]').forEach(applyReference);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateWhatsAppLinks);
  } else {
    updateWhatsAppLinks();
  }

  // Links whose message is built later (e.g. quote builders) get labelled at click time.
  document.addEventListener('click', event => {
    const link = event.target.closest && event.target.closest('a[href*="wa.me"]');
    if (link) applyReference(link);
  }, true);
})();
