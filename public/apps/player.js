import catalog from '../content/catalog.js';

const recordings = catalog.filter(p => p.video);
function el(tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function thumbnail(p) {
  const img = el('img');
  img.src = p.art;
  img.alt = '';
  return img;
}

export function mount(root, ctx, payload) {
  const app = el('div');
  app.className = 'bkmedia-app';
  const viewer = el('section');
  const queue = el('nav');
  queue.setAttribute('aria-label', 'Recordings');
  app.append(viewer, queue);
  root.replaceChildren(app);
  ctx.signal.addEventListener('abort', () => app.remove(), {once:true});

  function show(p) {
    ctx.setTitle(p.title);
    ctx.setRoute({id:p.id});
    for (const button of queue.querySelectorAll('button')) {
      button.setAttribute('aria-current', String(button.value === p.id));
    }
    const play = el('button');
    play.setAttribute('aria-label', 'Play ' + p.title);
    play.append(thumbnail(p));
    play.insertAdjacentHTML('beforeend', '<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="27" fill="currentColor"/><path d="M22 16L41 28 22 40Z" fill="white"/></svg>');
    play.onclick = () => {
      const frame = el('iframe');
      frame.title = p.title;
      frame.sandbox = 'allow-scripts allow-same-origin';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + p.video + '?autoplay=1&playsinline=1';
      play.replaceWith(frame);
      frame.focus();
    };
    const link = el('a', 'Open on YouTube ↗');
    link.href = p.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const info = el('div');
    info.append(link, el('small', [p.date, p.length].join(' · ')), el('h2', p.title),
      el('strong', [...new Set([p.series, p.host].filter(Boolean))].join(' · ')), el('p', p.summary));
    viewer.replaceChildren(play, info);
    viewer.scrollTop = app.scrollTop = 0;
  }

  queue.append(el('h3', 'Recordings'));
  for (const p of recordings) {
    const item = el('button');
    item.value = p.id;
    const label = el('span', p.title);
    label.append(el('small', p.host + ' · ' + p.length));
    item.append(thumbnail(p), label);
    item.onclick = () => show(p);
    queue.append(item);
  }
  const navigate = target => show(recordings.find(p => p.id === target?.id) || recordings[0]);
  ctx.onNavigate(navigate);
  navigate(payload);
}
