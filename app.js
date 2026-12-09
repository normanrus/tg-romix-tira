(() => {
  'use strict';

  const THEME_KEY = 'tg-archive-theme';
  const GROUP_MS = 10 * 60 * 1000;
  const root = document.documentElement;

  const ICONS = {
    sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.1"/><path d="M12 2.6v2.2M12 19.2v2.2M4.5 4.5l1.6 1.6M17.9 17.9l1.6 1.6M2.6 12h2.2M19.2 12h2.2M4.5 19.5l1.6-1.6M17.9 6.1l1.6-1.6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.9 6.9 0 0 0 10.7 10.7z"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m15.9 15.9 4.4 4.4"/></svg>'
  };

  const data = window.CONVERSATION || {};
  const participants = data.participants || {};
  const me = Object.assign({ name: 'Я', color: '#4f7df3' }, participants.me);
  const them = Object.assign({ name: 'Собеседник', color: '#e0658a' }, participants.them);

  const messages = (Array.isArray(data.messages) ? data.messages : [])
    .map((m, i) => ({ ...m, _i: i, _d: new Date(m.time) }))
    .filter((m) => !Number.isNaN(m._d.getTime()))
    .sort((a, b) => a._d - b._d);

  const byId = new Map(messages.map((m) => [String(m.id), m]));

  let pinned = true;

  const els = {
    messages: document.getElementById('messages'),
    peerName: document.getElementById('peerName'),
    peerStatus: document.getElementById('peerStatus'),
    peerAvatar: document.getElementById('peerAvatar'),
    themeToggle: document.getElementById('themeToggle'),
    searchToggle: document.getElementById('searchToggle'),
    searchBar: document.getElementById('searchBar'),
    searchInput: document.getElementById('searchInput'),
    searchCount: document.getElementById('searchCount'),
    searchPrev: document.getElementById('searchPrev'),
    searchNext: document.getElementById('searchNext'),
    searchClose: document.getElementById('searchClose'),
    scrollDown: document.getElementById('scrollDown'),
    lightbox: document.getElementById('lightbox'),
    lightboxImg: document.getElementById('lightboxImg')
  };

  const timeFmt = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

  /* ---------------------------------------------------------
     Helpers
     --------------------------------------------------------- */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function dayStart(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function dayKey(d) {
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  }

  function dateLabel(d) {
    const opts = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString('ru-RU', opts);
  }

  function shortDate(d) {
    const opts = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString('ru-RU', opts);
  }

  function fmtTime(d) {
    return timeFmt.format(d);
  }

  function plural(n, one, few, many) {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function truncate(text, limit) {
    const value = String(text || '').replace(/\s+/g, ' ').trim();
    return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
  }

  function initials(name) {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return parts[0][0].toUpperCase();
  }

  function makeAvatar(person, extraClass) {
    const node = el('div', `avatar${extraClass ? ` ${extraClass}` : ''}`);
    const color = person.color || '#5b7cfa';
    node.style.backgroundColor = color;
    node.style.backgroundImage = `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 58%, #0b1520))`;
    node.textContent = initials(person.name);
    if (person.avatar) {
      const img = document.createElement('img');
      img.src = person.avatar;
      img.alt = '';
      node.textContent = '';
      node.appendChild(img);
    }
    return node;
  }

  /* ---------------------------------------------------------
     Rich text
     --------------------------------------------------------- */

  const URL_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;

  function linkifyInto(frag, text) {
    let last = 0;
    let match;
    URL_RE.lastIndex = 0;
    while ((match = URL_RE.exec(text))) {
      if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
      let url = match[0];
      let trail = '';
      while (/[.,;:!?)\]]$/.test(url)) {
        trail = url.slice(-1) + trail;
        url = url.slice(0, -1);
      }
      const a = document.createElement('a');
      a.href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = url;
      frag.appendChild(a);
      if (trail) frag.appendChild(document.createTextNode(trail));
      last = match.index + match[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  }

  const WRAPPERS = { bold: 'b', italic: 'i', underline: 'u', strikethrough: 's', code: 'code', pre: 'pre' };

  function segmentNode(segment, active) {
    let node = document.createTextNode(segment);
    for (const entity of active) {
      if (entity.type === 'text_link' && entity.url) {
        const a = document.createElement('a');
        a.href = entity.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.appendChild(node);
        node = a;
      } else if (WRAPPERS[entity.type]) {
        const wrapper = document.createElement(WRAPPERS[entity.type]);
        wrapper.appendChild(node);
        node = wrapper;
      } else if (entity.type === 'spoiler') {
        const span = el('span', 'spoiler');
        span.title = 'Показать спойлер';
        span.appendChild(node);
        node = span;
      } else if (['mention', 'hashtag', 'email', 'bot_command', 'cashtag'].includes(entity.type)) {
        const span = el('span', 'entity');
        span.appendChild(node);
        node = span;
      }
    }
    if (active.some((e) => e.type === 'text_link' || e.type === 'code' || e.type === 'pre')) return node;
    const frag = document.createDocumentFragment();
    linkifyInto(frag, node.textContent);
    return frag;
  }

  function renderRich(text, entities) {
    const value = String(text || '');
    const frag = document.createDocumentFragment();
    if (!Array.isArray(entities) || !entities.length) {
      linkifyInto(frag, value);
      return frag;
    }
    const points = new Set([0, value.length]);
    for (const entity of entities) {
      points.add(clamp(entity.offset, 0, value.length));
      points.add(clamp(entity.offset + entity.length, 0, value.length));
    }
    const sorted = [...points].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const start = sorted[i];
      const end = sorted[i + 1];
      if (end <= start) continue;
      const active = entities.filter((e) => e.offset <= start && e.offset + e.length >= end);
      frag.appendChild(segmentNode(value.slice(start, end), active));
    }
    return frag;
  }

  /* ---------------------------------------------------------
     Rendering
     --------------------------------------------------------- */

  function isGrouped(prev, current) {
    return Boolean(
      prev &&
        current &&
        prev.from === current.from &&
        current._d - prev._d <= GROUP_MS &&
        dayKey(prev._d) === dayKey(current._d)
    );
  }

  function snippet(m) {
    if (m.type === 'photo') return m.text ? truncate(m.text, 64) : 'Фотография';
    if (m.type === 'sticker') return `Стикер ${(m.sticker && m.sticker.emoji) || ''}`.trim();
    if (m.type === 'voice') return 'Голосовое сообщение';
    if (m.type === 'file') return (m.file && m.file.name) || 'Файл';
    return truncate(m.text || 'Сообщение', 64);
  }

  function renderReply(replyId) {
    const target = byId.get(String(replyId));
    if (!target) return null;
    const box = el('div', 'reply');
    box.appendChild(el('div', 'reply-author', target.from === 'me' ? me.name : them.name));
    box.appendChild(el('div', 'reply-text', snippet(target)));
    return box;
  }

  function ticks() {
    const span = el('span', 'ticks');
    span.setAttribute('aria-label', 'прочитано');
    span.innerHTML =
      '<svg viewBox="0 0 20 12" width="16" height="10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1.2 6.6 4.6 10 11.2 2.6"/><path d="M6.6 6.6 10 10 16.6 2.6"/></svg>';
    return span;
  }

  function keepPinned() {
    if (pinned) els.messages.scrollTop = els.messages.scrollHeight;
  }

  function renderPhoto(m) {
    const wrap = document.createDocumentFragment();
    const holder = el('div', 'photo');
    const img = document.createElement('img');
    img.src = encodeURI(m.photo.src);
    img.alt = m.text ? truncate(m.text, 80) : 'Фотография';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('load', keepPinned);
    img.addEventListener('click', () => openLightbox(img.src));
    holder.appendChild(img);
    wrap.appendChild(holder);
    if (m.text) {
      const caption = el('div', 'caption');
      caption.appendChild(renderRich(m.text, m.entities));
      wrap.appendChild(caption);
    }
    return wrap;
  }

  function renderSticker(m) {
    const holder = el('div', 'sticker');
    if (m.sticker && m.sticker.src) {
      const img = document.createElement('img');
      img.className = 'sticker-img';
      img.src = encodeURI(m.sticker.src);
      img.alt = m.sticker.emoji || 'Стикер';
      img.loading = 'lazy';
      img.addEventListener('load', keepPinned);
      holder.appendChild(img);
    } else {
      holder.textContent = (m.sticker && m.sticker.emoji) || '🙂';
    }
    return holder;
  }

  function formatDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (!value) return '';
    const units = ['Б', 'КБ', 'МБ', 'ГБ'];
    let index = 0;
    let size = value;
    while (size >= 1024 && index < units.length - 1) {
      size /= 1024;
      index += 1;
    }
    return `${size < 10 && index > 0 ? size.toFixed(1) : Math.round(size)} ${units[index]}`;
  }

  function waveformFor(m) {
    let seed = 7;
    for (const char of String(m.id)) seed = (seed * 31 + char.charCodeAt(0)) % 100000;
    const bars = [];
    for (let i = 0; i < 28; i += 1) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      bars.push((seed % 100) / 100);
    }
    return bars;
  }

  function renderVoice(m) {
    const box = el('div', 'voice');
    const play = el('div', 'voice-play');
    play.setAttribute('aria-hidden', 'true');
    play.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M8 5.2v13.6L19 12z"/></svg>';
    box.appendChild(play);

    const body = el('div', 'voice-body');
    const wave = el('div', 'waveform');
    for (const value of waveformFor(m)) {
      const bar = document.createElement('i');
      bar.style.height = `${Math.round(6 + value * 18)}px`;
      wave.appendChild(bar);
    }
    body.appendChild(wave);

    const foot = el('div', 'voice-foot');
    foot.appendChild(el('span', '', '0:00'));
    foot.appendChild(el('span', '', formatDuration(m.voice && m.voice.duration)));
    body.appendChild(foot);

    box.appendChild(body);
    return box;
  }

  function renderFile(m) {
    const box = el('div', 'file');
    const file = m.file || {};
    const icon = el('div', 'file-icon');
    const extension = String(file.name || '').split('.').pop();
    icon.textContent = extension && extension.length <= 4 ? extension : 'FILE';

    const info = el('div', 'file-info');
    info.appendChild(el('div', 'file-name', file.name || 'Файл'));
    info.appendChild(el('div', 'file-size', formatBytes(file.size) || 'документ'));
    box.append(icon, info);
    return box;
  }

  function renderReactions(m) {
    const wrap = el('div', 'reactions');
    for (const reaction of m.reactions) {
      const chip = el('span', 'reaction');
      chip.appendChild(el('span', 'reaction-emoji', reaction.emoji));
      if (reaction.count > 1) chip.appendChild(el('span', 'reaction-count', String(reaction.count)));
      wrap.appendChild(chip);
    }
    return wrap;
  }

  function renderMessage(m, index) {
    const out = m.from === 'me';
    const grouped = isGrouped(messages[index - 1], m);
    const tail = !isGrouped(m, messages[index + 1]);

    const row = el(
      'div',
      `msg ${out ? 'out' : 'in'}${grouped ? ' grouped' : ''}${tail ? ' tail' : ''} type-${m.type || 'text'}`
    );
    row.dataset.id = String(m.id);
    row.id = `m-${m.id}`;

    if (!out) {
      const column = el('div', 'avatar-col');
      if (!grouped) column.appendChild(makeAvatar(them));
      row.appendChild(column);
    }

    const bubble = el('div', 'bubble');
    if (m.type === 'photo') bubble.classList.add('media');
    if (m.type === 'sticker') bubble.classList.add('sticker-bubble');

    if (m.replyTo) {
      const quote = renderReply(m.replyTo);
      if (quote) bubble.appendChild(quote);
    }

    if (m.type === 'photo') {
      bubble.appendChild(renderPhoto(m));
    } else if (m.type === 'sticker') {
      bubble.appendChild(renderSticker(m));
    } else if (m.type === 'voice') {
      bubble.appendChild(renderVoice(m));
    } else if (m.type === 'file') {
      bubble.appendChild(renderFile(m));
    } else {
      const text = el('div', 'text');
      text.appendChild(renderRich(m.text, m.entities));
      bubble.appendChild(text);
    }

    if (m.type !== 'sticker' && Array.isArray(m.reactions) && m.reactions.length) {
      bubble.appendChild(renderReactions(m));
    }

    const meta = el('div', 'meta');
    if (m.edited) meta.appendChild(el('span', 'edited', 'изм.'));
    meta.appendChild(el('span', 'time', fmtTime(m._d)));
    if (out) meta.appendChild(ticks());
    bubble.appendChild(meta);

    row.appendChild(bubble);
    return row;
  }

  function renderAll() {
    const frag = document.createDocumentFragment();
    let lastDay = '';
    messages.forEach((m, index) => {
      const key = dayKey(m._d);
      if (key !== lastDay) {
        const pill = el('div', 'day');
        pill.appendChild(el('span', '', dateLabel(m._d)));
        frag.appendChild(pill);
        lastDay = key;
      }
      frag.appendChild(renderMessage(m, index));
    });
    els.messages.replaceChildren(frag);
  }

  function initHeader() {
    const title = data.title || `${me.name} и ${them.name}`;
    els.peerName.textContent = title;
    document.title = `${title} — переписка`;

    if (data.subtitle) {
      els.peerStatus.textContent = data.subtitle;
    } else if (messages.length) {
      const first = messages[0]._d;
      const last = messages[messages.length - 1]._d;
      const period = dayKey(first) === dayKey(last) ? dateLabel(first) : `${shortDate(first)} — ${shortDate(last)}`;
      const count = messages.length;
      els.peerStatus.textContent = `${count} ${plural(count, 'сообщение', 'сообщения', 'сообщений')} · ${period}`;
    } else {
      els.peerStatus.textContent = 'нет сообщений';
    }

    els.peerAvatar.replaceChildren(makeAvatar(them, 'stack-avatar stack-back'), makeAvatar(me, 'stack-avatar stack-front'));
  }

  /* ---------------------------------------------------------
     Theme
     --------------------------------------------------------- */

  function setTheme(theme) {
    root.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      /* storage may be unavailable */
    }
    const dark = theme === 'dark';
    els.themeToggle.innerHTML = dark ? ICONS.sun : ICONS.moon;
    els.themeToggle.setAttribute('aria-label', dark ? 'Светлая тема' : 'Тёмная тема');
  }

  function initTheme() {
    let stored = null;
    try {
      stored = localStorage.getItem(THEME_KEY);
    } catch (error) {
      /* ignore */
    }
    const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    setTheme(stored || root.dataset.theme || preferred);
    els.themeToggle.addEventListener('click', () => {
      setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------------------------------------------------------
     Search
     --------------------------------------------------------- */

  let hits = [];
  let hitIndex = -1;
  let searchTimer = null;

  function updateSearchCount() {
    const query = els.searchInput.value.trim();
    if (!query) {
      els.searchCount.textContent = '';
      return;
    }
    if (!hits.length) {
      els.searchCount.textContent = 'нет совпадений';
      return;
    }
    els.searchCount.textContent = `${hitIndex + 1}/${hits.length}`;
  }

  function focusHit() {
    hits.forEach((mark) => mark.classList.remove('current'));
    if (!hits.length) {
      updateSearchCount();
      return;
    }
    hitIndex = (hitIndex + hits.length) % hits.length;
    const mark = hits[hitIndex];
    mark.classList.add('current');
    mark.scrollIntoView({ block: 'center', behavior: 'smooth' });
    updateSearchCount();
  }

  function clearHits() {
    els.messages.querySelectorAll('mark.hit').forEach((mark) => {
      const parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
    hits = [];
    hitIndex = -1;
  }

  function findHits(query) {
    clearHits();
    if (!query) {
      updateSearchCount();
      return;
    }
    const needle = query.toLocaleLowerCase('ru');
    const walker = document.createTreeWalker(els.messages, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        if (node.parentElement && node.parentElement.closest('.meta, .reply, .day, .service, .lightbox')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    for (const node of nodes) {
      const text = node.nodeValue;
      const lower = text.toLocaleLowerCase('ru');
      if (!lower.includes(needle)) continue;
      const frag = document.createDocumentFragment();
      let cursor = 0;
      for (;;) {
        const idx = lower.indexOf(needle, cursor);
        if (idx === -1) {
          frag.appendChild(document.createTextNode(text.slice(cursor)));
          break;
        }
        if (idx > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, idx)));
        const mark = el('mark', 'hit', text.slice(idx, idx + needle.length));
        frag.appendChild(mark);
        hits.push(mark);
        cursor = idx + needle.length;
      }
      node.parentNode.replaceChild(frag, node);
    }

    if (hits.length) {
      hitIndex = -1;
      focusHit();
    } else {
      updateSearchCount();
    }
  }

  function runSearch() {
    findHits(els.searchInput.value.trim());
  }

  function openSearch() {
    els.searchBar.hidden = false;
    els.searchToggle.setAttribute('aria-expanded', 'true');
    els.searchInput.focus();
    els.searchInput.select();
  }

  function closeSearch() {
    els.searchBar.hidden = true;
    els.searchToggle.setAttribute('aria-expanded', 'false');
    els.searchInput.value = '';
    els.searchCount.textContent = '';
    clearHits();
    els.messages.focus({ preventScroll: true });
  }

  function initSearch() {
    els.searchToggle.innerHTML = ICONS.search;
    els.searchToggle.addEventListener('click', () => {
      if (els.searchBar.hidden) openSearch();
      else closeSearch();
    });
    els.searchClose.addEventListener('click', closeSearch);
    els.searchPrev.addEventListener('click', () => {
      if (!hits.length) return;
      hitIndex -= 2;
      focusHit();
    });
    els.searchNext.addEventListener('click', () => {
      if (!hits.length) return;
      focusHit();
    });
    els.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runSearch, 140);
    });
    els.searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (!hits.length) return;
        if (event.shiftKey) {
          hitIndex -= 2;
        }
        focusHit();
      } else if (event.key === 'Escape') {
        closeSearch();
      }
    });
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        openSearch();
      } else if (event.key === 'Escape' && !els.searchBar.hidden) {
        closeSearch();
      }
    });
  }

  /* ---------------------------------------------------------
     Lightbox, scroll, misc
     --------------------------------------------------------- */

  function fitLightbox() {
    const img = els.lightboxImg;
    if (!img.naturalWidth || !img.naturalHeight) return;
    const maxWidth = window.innerWidth * 0.94;
    const maxHeight = window.innerHeight * 0.88;
    let width = Math.min(img.naturalWidth * 2, maxWidth, 900);
    let height = (width * img.naturalHeight) / img.naturalWidth;
    if (height > maxHeight) {
      height = maxHeight;
      width = (height * img.naturalWidth) / img.naturalHeight;
    }
    img.style.width = `${Math.round(width)}px`;
    img.style.height = `${Math.round(height)}px`;
  }

  function openLightbox(src) {
    const img = els.lightboxImg;
    img.style.width = '';
    img.style.height = '';
    img.onload = fitLightbox;
    img.src = src;
    els.lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    if (img.complete) fitLightbox();
  }

  function closeLightbox() {
    els.lightbox.hidden = true;
    els.lightboxImg.onload = null;
    els.lightboxImg.removeAttribute('src');
    document.body.classList.remove('lightbox-open');
  }

  function initLightbox() {
    els.lightbox.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !els.lightbox.hidden) closeLightbox();
    });
  }

  function initScroll() {
    const nearBottom = () =>
      els.messages.scrollHeight - els.messages.scrollTop - els.messages.clientHeight < 140;

    els.messages.addEventListener(
      'scroll',
      () => {
        pinned = nearBottom();
        els.scrollDown.hidden = pinned;
      },
      { passive: true }
    );

    els.scrollDown.addEventListener('click', () => {
      els.messages.scrollTo({ top: els.messages.scrollHeight, behavior: 'smooth' });
    });

    els.messages.addEventListener('click', (event) => {
      const spoiler = event.target.closest('.spoiler');
      if (spoiler) spoiler.classList.toggle('revealed');
    });
  }

  function scrollToBottom(instant) {
    if (instant) {
      els.messages.scrollTop = els.messages.scrollHeight;
    } else {
      els.messages.scrollTo({ top: els.messages.scrollHeight, behavior: 'smooth' });
    }
  }

  /* ---------------------------------------------------------
     Boot
     --------------------------------------------------------- */

  function boot() {
    initTheme();
    initHeader();
    renderAll();
    initSearch();
    initLightbox();
    initScroll();
    els.scrollDown.hidden = true;
    requestAnimationFrame(() => {
      const hashTarget = location.hash ? document.getElementById(location.hash.slice(1)) : null;
      if (hashTarget) {
        pinned = false;
        hashTarget.scrollIntoView({ block: 'center' });
      } else {
        scrollToBottom(true);
      }
      els.scrollDown.hidden = !hashTarget;
    });
  }

  boot();
})();
