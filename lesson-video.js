// Keep native controls when JavaScript is unavailable.
document.querySelectorAll('.lesson-player video').forEach(video => {
  // Request the lower clips' cover images as the visitor approaches them.
  if (video.dataset.cover) {
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        video.poster = video.dataset.cover;
        observer.disconnect();
      }, { rootMargin: '450px' });
      observer.observe(video);
    } else {
      video.poster = video.dataset.cover;
    }
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'lesson-play';
  const label = document.createElement('span');
  label.textContent = '0:06';
  button.append(label);
  button.setAttribute('aria-label', 'Play ' + video.closest('figure').querySelector('figcaption').textContent);
  video.after(button);
  video.controls = false;

  button.addEventListener('click', () => {
    button.hidden = true;
    video.controls = true;
    video.focus({ preventScroll: true });
    video.play().catch(() => {
      // The browser's player remains available to retry.
      video.controls = true;
    });
  });

  video.addEventListener('ended', () => {
    const hadFocus = document.activeElement === video;
    video.controls = false;
    video.load();
    button.hidden = false;
    if (hadFocus) button.focus({ preventScroll: true });
  });
});
