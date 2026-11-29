(() => {
  'use strict';

  const form = document.querySelector('#availability-form');
  const { dance, rehearsal, weddingDate, city } = form.elements;
  const whatsapp = 'https://wa.me/919599353649';
  const phone = 'tel:+919599353649';
  const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

  function track(name, details) {
    window.gtag?.('event', name, { content_group: 'Wedding Choreography', ...details });
  }

  function trackContact(channel, placement) {
    track(channel === 'call' ? 'click_call' : 'click_whatsapp', {
      event_category: 'Leads',
      event_label: channel === 'call' ? phone : whatsapp,
      cta_location: placement
    });
  }

  form.addEventListener('change', () => track('wedding_form_start', { cta_location: 'form' }), { once: true });
  form.addEventListener('submit', event => {
    event.preventDefault();

    const message = [
      "Hi Krishna, I'd like to check availability for wedding choreography.",
      'Dance: ' + dance.selectedOptions[0].textContent,
      'Rehearsal: ' + rehearsal.selectedOptions[0].textContent
    ];

    if (weddingDate.value) {
      const formattedDate = weddingDate.valueAsDate ? dateFormat.format(weddingDate.valueAsDate) : weddingDate.value;
      message.push('Wedding date: ' + formattedDate);
    }
    if (city.value.trim()) message.push('Wedding city: ' + city.value.trim());

    const destination = new URL(whatsapp);
    destination.searchParams.set('text', message.join('\n'));

    track('wedding_inquiry_handoff', {
      cta_location: 'form',
      dance_type: dance.value,
      rehearsal_format: rehearsal.value
    });
    trackContact('whatsapp', 'form');
    window.location.assign(destination.href);
  });
  form.hidden = false;
  if (window.gtag) document.querySelector('[data-cookie-preferences]').hidden = false;

  document.addEventListener('click', event => {
    const action = event.target.closest('[data-availability], [data-contact]');
    if (!action) return;

    if (action.dataset.contact) {
      trackContact(action.dataset.contact, 'availability');
      return;
    }

    if (action.dataset.dance) dance.value = action.dataset.dance;
    track('wedding_cta_click', { cta_location: action.dataset.availability });
  });

  const depth = { event_category: 'engagement', event_label: 'wedding-choreography', percent_scrolled: 70 };
  function trackScroll() {
    const remaining = document.documentElement.scrollHeight - window.innerHeight;
    if (remaining <= 0 || window.scrollY / remaining < .7) return;
    window.removeEventListener('scroll', trackScroll);
    track('scroll', depth);
    track('scroll_70', depth);
  }
  window.addEventListener('scroll', trackScroll, { passive: true });

  if ('IntersectionObserver' in window) {
    const sticky = document.querySelector('.sticky-cta');
    const visible = new Map();
    const targets = [
      document.querySelector('#hero-cta'),
      document.querySelector('[data-kdf-cookie-slot]'),
      document.querySelector('#availability')
    ];

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        visible.set(entry.target, entry.isIntersecting && entry.intersectionRect.height > 0);
      }
      sticky.hidden = targets.some(target => visible.get(target));
    });
    targets.forEach(target => observer.observe(target));
  }
})();
