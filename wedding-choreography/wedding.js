(() => {
  'use strict';

  const form = document.querySelector('#availability-form');
  const { dance, timeline, rehearsal, weddingDate, city } = form.elements;
  const preview = document.querySelector('#whatsapp-draft');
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

  function selectedLabel(options) {
    const selected = Array.from(options).find(option => option.checked);
    return selected?.labels[0].textContent.trim();
  }

  function draftMessage() {
    const details = [];
    if (dance.value) details.push('Dance: ' + selectedLabel(dance));

    if (weddingDate.value) {
      const formattedDate = weddingDate.valueAsDate ? dateFormat.format(weddingDate.valueAsDate) : weddingDate.value;
      details.push('Wedding date: ' + formattedDate);
    } else if (timeline.value) {
      details.push('Wedding timeline: ' + selectedLabel(timeline));
    }

    if (rehearsal.value) details.push('Rehearsal: ' + selectedLabel(rehearsal));
    if (city.value.trim()) details.push('Wedding city: ' + city.value.trim());
    if (!details.length) return '';

    const message = ["Hi Krishna, I'd like to check availability for wedding choreography.", ...details].join('\n');
    return window.kdfWithWhatsAppReference?.(message) ?? message;
  }

  function updateDraft() {
    preview.textContent = draftMessage() || 'Choose your options to preview the message.';
  }

  form.addEventListener('change', updateDraft);
  city.addEventListener('input', updateDraft);
  form.addEventListener('change', () => track('wedding_form_start', { cta_location: 'form' }), { once: true });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const destination = new URL(whatsapp);
    destination.searchParams.set('text', draftMessage());

    track('wedding_inquiry_handoff', {
      cta_location: 'form',
      dance_type: dance.value,
      rehearsal_format: rehearsal.value
    });
    trackContact('whatsapp', 'form');
    window.location.assign(destination.href);
  });
  updateDraft();
  form.hidden = false;
  if (window.gtag) document.querySelector('[data-cookie-preferences]').hidden = false;

  document.addEventListener('click', event => {
    const action = event.target.closest('[data-availability], [data-contact]');
    if (!action) return;

    if (action.dataset.contact) {
      trackContact(action.dataset.contact, 'availability');
      return;
    }

    if (action.dataset.dance) {
      dance.value = action.dataset.dance;
      updateDraft();
    }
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

  const gallery = document.querySelector('#gallery-photos');
  document.querySelectorAll('[data-gallery-step]').forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => {
      gallery.scrollBy({ left: Number(button.dataset.galleryStep) * gallery.clientWidth * .8 });
    });
  });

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
