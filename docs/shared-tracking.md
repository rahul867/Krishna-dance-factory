# Shared website tracking

GA4, Microsoft Clarity and Meta Pixel are configured in `/tracking.js`. Edit IDs or loading behavior there instead of copying provider snippets into pages.

Add this line once inside the `<head>` of every new HTML page, before page interaction scripts:

```html
<link rel="stylesheet" href="/privacy.css">
<script src="/tracking.js"></script>
```

The root-relative URL works for all page depths on `krishnadancefactory.in`. A new page still needs this line; no template/build system has been introduced.

The loader only runs on HTTPS at `krishnadancefactory.in` or `www.krishnadancefactory.in` and ignores repeated initialization. Local/staging previews send no external provider events. Existing page JavaScript continues to send GA4 contact-click and scroll events. Meta records PageView only.

---

## 1. Consent Model & Architecture

As of **16 November 2026**, the website operates on a **temporary, reversible opt-out model**:

```javascript
// In /tracking.js line 6:
const CONSENT_MODEL = 'opt-out'; // TEMPORARY until 30 Apr 2027, then 'opt-in'
```

### Regional Splitting & Detection Method
Because the site is hosted statically via GitHub Pages (with `CNAME` and `.nojekyll`), server-side geo-headers (e.g. `x-vercel-ip-country`) are not available. The site employs client timezone detection (`Intl.DateTimeFormat().resolvedOptions().timeZone`):
- **EEA, UK, and Switzerland**: Timezones starting with `Europe/`, Atlantic territories (`Atlantic/Reykjavik`, `Atlantic/Canary`, `Atlantic/Madeira`, `Atlantic/Faroe`), Arctic territories (`Arctic/Longyearbyen`), and UTC/GMT offsets are strictly assigned to **opt-in mode**.
- **Undetermined / Failed Region**: Any browser where `Intl` is unavailable, or where the timezone is missing or throws an error, **strictly falls back to opt-in mode**.
- **Non-EEA Regions (e.g. India, Asia, Americas outside EEA)**: When `CONSENT_MODEL === 'opt-out'`, visitors operate on the **opt-out model**.
- **Limitation**: Timezone heuristics reflect the client device configuration, not necessarily physical location (e.g. if a VPN or altered device timezone is used). Fallback to opt-in guarantees regulatory safety for ambiguous clients.

---

## 2. Behavior in Opt-Out Mode (India & Non-EEA Fresh Visitors)

- **Default Consent**: Google Consent Mode v2 default is set to `granted` for all 4 parameters (`analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization`).
- **Provider Loading**: GA4 (`G-9EC735TX9M`), Microsoft Clarity (`yuy9ozgueq`), and Meta Pixel (`2382786972494968`) load on initial page load (on production HTTPS).
- **Event Forwarding**: `window.gtag` does **not** discard events. Contact interactions (`click_whatsapp`, `click_call`) fire and are received.
- **Data Protection & Sanitization**: `tracking.js` intercepts and sanitizes any WhatsApp `event_label` to strip out prefilled message text (`?text=...`), keeping personal enquiry details out of analytics pings. Form fields are masked in Clarity via `data-clarity-mask`.
- **Notice Banner**: A clear banner informs visitors that analytics and advertising measurement are active by default, offering one-click "Opt out", "Manage choices", and a link to `/privacy-policy/`.

---

## 3. Opt-Out Honoring & Persistence

When a visitor clicks "Opt out" (or unchecks permissions in the preferences dialog):
1. **Consent Mode Updated**: Signals updated to `denied` for all 4 parameters; `allow_google_signals` set to `false`.
2. **Zero Cookieless Pings**: `window['ga-disable-G-9EC735TX9M'] = true` is set immediately to block any Advanced Consent Mode cookieless pings.
3. **Clarity**: Calls `window.clarity('consentv2', { analytics_Storage: 'denied', ad_Storage: 'denied' })`.
4. **Meta Pixel**: Calls `window.fbq('consent', 'revoke')`.
5. **Cookie Clearance**: Accessible tracking cookies (`_ga`, `_gid`, `_clck`, `_clsk`, `_fbp`, `_fbc`) are deleted across all root and page paths.
6. **Storage**: Choice `{ analytics: false, marketing: false }` is saved to `localStorage` under `kdf-consent-v1` for 180 days. A saved choice **always overrides** the default.
7. **Clean Memory Reset**: The page reloads once on revocation to ensure in-memory scripts and listeners terminate completely.
8. **Subsequent Visits**: On reload or new tabs, the saved `denied` state prevents any scripts from loading or firing.

---

## 4. Reverting to Strict Opt-In on 30 April 2027

To revert the website back to a 100% strict opt-in model across all regions ahead of the India DPDPA enforcement deadline (13 May 2027), make this single line change in `/tracking.js`:

```diff
- const CONSENT_MODEL = 'opt-out'; // TEMPORARY until 30 Apr 2027, then 'opt-in'
+ const CONSENT_MODEL = 'opt-in';
```

When `CONSENT_MODEL = 'opt-in'`:
- All regions (including India and non-EEA) immediately revert to default `denied`.
- All provider scripts remain blocked until explicit "Accept all" is clicked.
- Pre-consent events are discarded.
- Re-run the automated verification suite (`python evidence/run_verification.py`) to confirm baseline parity.
