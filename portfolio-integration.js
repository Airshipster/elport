(() => {
  const roots = [...document.querySelectorAll('.portfolio-integration')];
  const labels = {
    ru: { show: 'Показать всё', hide: 'Свернуть', fallback: 'Если интерактив не открылся,', open: 'открыть его отдельно' },
    en: { show: 'Show all', hide: 'Show less', fallback: 'If the interactive does not open,', open: 'open it separately' },
    az: { show: 'Hamısını göstər', hide: 'Yığ', fallback: 'İnteraktiv açılmırsa,', open: 'ayrıca aç' },
  }[document.documentElement.lang] || { show: 'Show all', hide: 'Show less', fallback: 'If the interactive does not open,', open: 'open it separately' };
  const syncViewportWidth = () => {
    const width = document.documentElement.clientWidth;
    document.documentElement.style.setProperty('--portfolio-viewport-width', `${width}px`);
    document.documentElement.style.setProperty('--portfolio-viewport-half-width', `${width / 2}px`);
  };
  syncViewportWidth();
  window.addEventListener('resize', syncViewportWidth, { passive: true });
  const query = new URLSearchParams(location.search);
  const expandedPath = location.pathname.split('/').includes('plus');
  const showAll = expandedPath || query.has('all') || query.has('+') || query.has(' ') || query.has('expand');
  const syncTheme = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    for (const root of roots) root.dataset.theme = theme;
  };
  syncTheme();
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const heightObservers = [];

  for (const button of document.querySelectorAll('.portfolio-integration [data-expand-group]')) {
    const grid = button.closest('.project-grid, .initiative-grid, .tools-grid, .visual-grid');
    const group = button.dataset.expandGroup;
    if (!grid) continue;
    const cards = () => [...grid.querySelectorAll(`[data-project][data-group="${group}"]`)];
    const firstCollapsed = () => cards().find(card => card.dataset.collapseHidden === 'true');
    const fitButtonToCardRow = () => {
      if (grid.classList.contains('is-expanded') || button.hidden) {
        button.style.removeProperty('height');
        return;
      }
      const visibleCards = cards().filter(card => !card.hidden);
      const height = Math.max(0, ...visibleCards.map(card => card.getBoundingClientRect().height));
      const zoom = Number.parseFloat(getComputedStyle(grid).zoom);
      const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
      if (height) button.style.height = `${Math.ceil(height / scale)}px`;
    };
    const scheduleFit = () => requestAnimationFrame(fitButtonToCardRow);
    if ('ResizeObserver' in window) {
      const resizeObserver = new ResizeObserver(scheduleFit);
      heightObservers.push(resizeObserver);
      for (const card of cards()) resizeObserver.observe(card);
    }
    window.addEventListener('resize', scheduleFit, { passive: true });
    if (document.fonts?.ready) document.fonts.ready.then(scheduleFit);
    const render = open => {
      const collapsed = firstCollapsed();
      for (const card of cards()) card.hidden = card.dataset.collapseHidden === 'true' && !open;
      button.hidden = !collapsed;
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', `${open ? labels.hide : labels.show}: ${button.dataset.expandTitle}`);
      button.querySelector('.expand-label').textContent = open ? labels.hide : button.dataset.expandLabel;
      button.querySelector('.expand-mark').textContent = open ? '−' : '+';
      grid.classList.toggle('is-expanded', open);
      if (open) grid.append(button);
      else if (collapsed) grid.insertBefore(button, collapsed);
      scheduleFit();
    };
    render(showAll);
    button.addEventListener('click', () => render(button.getAttribute('aria-expanded') !== 'true'));
  }

  const warmCollapsedImages = () => {
    const urls = [...new Set([...document.querySelectorAll('.portfolio-integration [data-collapse-hidden="true"] img')]
      .filter(image => image.closest('[data-collapse-hidden="true"]')?.hidden)
      .map(image => image.currentSrc || image.src)
      .filter(Boolean))];
    let nextImage = 0;
    let activeImages = 0;
    const loadNext = () => {
      while (activeImages < 2 && nextImage < urls.length) {
        const image = new Image();
        activeImages++;
        image.decoding = 'async';
        image.fetchPriority = 'low';
        image.onload = image.onerror = () => {
          activeImages--;
          if ('requestIdleCallback' in window) requestIdleCallback(loadNext, { timeout: 900 });
          else setTimeout(loadNext, 150);
        };
        image.src = urls[nextImage++];
      }
    };
    if ('requestIdleCallback' in window) requestIdleCallback(loadNext, { timeout: 1200 });
    else setTimeout(loadNext, 500);
  };
  if (document.readyState === 'complete') setTimeout(warmCollapsedImages, 0);
  else window.addEventListener('load', warmCollapsedImages, { once: true });

  const panel = document.querySelector('.portfolio-integration--visualizations #interactive-panel');
  if (!panel) return;
  const frame = panel.querySelector('iframe');
  const title = panel.querySelector('[data-embed-title]');
  const external = panel.querySelector('[data-embed-external]');
  const fallback = panel.querySelector('[data-embed-fallback]');
  let active = null;
  const close = restore => {
    panel.hidden = true;
    frame.removeAttribute('src');
    if (active) {
      active.setAttribute('aria-expanded', 'false');
      if (restore) active.focus();
    }
    active = null;
  };
  for (const trigger of document.querySelectorAll('[data-embed-trigger]')) {
    trigger.addEventListener('click', () => {
      if (active === trigger && !panel.hidden) { close(true); return; }
      if (active) active.setAttribute('aria-expanded', 'false');
      active = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      title.textContent = trigger.dataset.title;
      external.href = trigger.dataset.external;
      fallback.textContent = labels.fallback;
      external.textContent = labels.open;
      frame.title = trigger.dataset.title;
      frame.src = trigger.dataset.src;
      panel.dataset.kind = trigger.dataset.kind;
      trigger.closest('[data-project]').after(panel);
      panel.hidden = false;
      panel.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  }
  panel.querySelector('[data-embed-close]')?.addEventListener('click', () => close(true));
})();
