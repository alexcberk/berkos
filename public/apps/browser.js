import {webAddress} from '../system/address.js';
import {browserRoute,linkTo} from '../system/routes.js';
import catalog, {searchText} from '../content/catalog.js';
import {icon as appIcon} from '../system/ui.js';

const paths = {
  'New tab': 'M12 5v14M5 12h14',
  Close: 'M6 6l12 12M18 6L6 18',
  Back: 'M15 5l-7 7 7 7',
  Forward: 'M9 5l7 7-7 7',
  Refresh: 'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
  Home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  'Copy link': 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
};
function el(tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function addressText(entry) {
  return entry.url || entry.query || '';
}
function icon(node, label) {
  node.title = label;
  node.setAttribute('aria-label', label);
  node.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[label]}"/></svg>`;
  return node;
}
function control(label, click, disabled = false) {
  const button = icon(el('button'), label);
  button.type = 'button';
  button.disabled = disabled;
  button.onclick = click;
  return button;
}

function action(label, click, className = '') {
  const button = el('button', label);
  button.type = 'button';
  button.onclick = click;
  button.className = className;
  return button;
}

export function mount(root, ctx, payload = {}) {
  const app = el('div');
  app.className = 'bkweb-app';
  const strip = el('div');
  strip.className = 'bkweb-strip';
  const tabs = el('div');
  tabs.className = 'bkweb-tabs';
  strip.append(tabs, control('New tab', () => addTab()));
  const bar = el('form');
  const field = el('input');
  field.type = 'search';
  field.placeholder = 'Project or web address';
  field.setAttribute('aria-label', 'Search projects or enter a web address');
  field.enterKeyHint = 'go';
  field.autocapitalize = 'none';
  field.setAttribute('autocorrect', 'off');
  field.spellcheck = false;
  field.autocomplete = 'off';
  field.onfocus = () => field.select();
  const status = el('output');
  app.append(strip, bar, status);
  root.replaceChildren(app);
  let tab, timer;
  const openTabs = new Set();
  let serial = 0;
  ctx.signal.addEventListener('abort', () => {
    clearTimeout(timer);
    tab.stop?.();
    app.remove();
  }, {once:true});

  function addTab(target) {
    const item = el('div');
    const page = el('div');
    page.className = 'bkweb-page';
    const next = {history:[{}], index:0, item, page};
    openTabs.add(next);
    const title = action('', () => activate(next));
    const close = control('Close', () => {
      if (tab === next) {
        const sibling = item.nextElementSibling || item.previousElementSibling;
        if (!sibling) return ctx.close();
        sibling.firstChild.click();
      }
      page.remove();
      item.remove();
      openTabs.delete(next);
      tab.item.firstChild.focus();
    });
    item.append(title, close);
    tabs.append(item);
    app.append(page);
    if (target) next.history[++next.index] = {url:target.url, title:target.title, id:target.id};
    activate(next);
    if (!target) field.focus();
  }
  function activate(next) {
    if (tab === next) return;
    if (tab) {
      tab.stop?.();
      tab.page.hidden = true;
      tab.item.firstChild.removeAttribute('aria-current');
    }
    tab = next;
    tab.page.hidden = false;
    render();
  }
  function visit(entry) {
    tab.history.splice(++tab.index, Infinity, entry);
    render();
  }
  function select(project) {
    if (project.video) return ctx.open('player', {id:project.id});
    visit({url:project.url, title:project.title, id:project.id});
  }
  bar.onsubmit = event => {
    event.preventDefault();
    const query = field.value.trim();
    const key = query.toLowerCase();
    const url = webAddress(query);
    if (url) return visit({url:url.href, title:url.host});
    if (/^[a-z][a-z0-9+.-]*:/i.test(query) || query.startsWith('//'))
      return visit({query, invalid:true});
    const match = catalog.find(p => p.url && (p.title.toLowerCase() === key || p.id === key));
    if (match) return select(match);
    visit({query});
  };
  field.onkeydown = event => {
    if (event.key === 'Escape') {
      const entry = tab.history[tab.index];
      field.value = addressText(entry);
      event.preventDefault();
    }
  };
  async function copy(project) {
    const view = browserRoute(project);
    const href = view === 'browser' ? project.url : linkTo(view);
    try {
      await navigator.clipboard.writeText(href);
      status.value = 'Link copied';
    } catch {
      field.value = href;
      field.select();
      status.value = 'Copy the selected address';
    }
    clearTimeout(timer);
    timer = setTimeout(() => status.value = '', 2400);
  }
  function home(page) {
    const panel = el('section');
    panel.className = 'bkweb-home';
    const sources = el('a', 'Source & credits ↗');
    sources.href = '/guest/sources.html';
    sources.target = '_blank';
    sources.rel = 'noopener noreferrer';
    panel.append(appIcon('browser'), el('h2', 'Blood Browser'),
      el('p', 'Enter a public address or a project name in the bar above.'),
      action('Explore projects →', () => ctx.open('collection')),
      el('small', 'Public web requests pass through BerkOS. Avoid private links and passwords. Switching tabs reloads the page. Video playback is unavailable here.'),
      sources);
    page.append(panel);
  }
  function results(page, query) {
    const list = el('section');
    const terms = query.toLowerCase().split(/\s+/);
    const items = catalog.filter(p => {
      if (!p.url) return false;
      const text = searchText(p) + ' ' + p.url.toLowerCase();
      return terms.every(term => text.includes(term));
    });
    list.append(el('h2', 'Search results'));
    if (!items.length) list.append(el('p', 'No matching projects. Try a name, a company or a web address like example.com.'));
    for (const category of new Set(items.map(p => p.category))) {
      list.append(el('h3', category));
      for (const p of items.filter(item => item.category === category)) {
        const row = el('button');
        row.className = 'bkweb-row';
        row.append(el('span', p.title), el('small', [p.company || p.host || p.type, p.period].join(' · ')));
        row.onclick = () => select(p);
        list.append(row);
      }
    }
    page.append(list);
  }

  function keyboard(view, cancel, press) {
    const input = el('input');
    input.placeholder = 'Type into the selected page field';
    input.setAttribute('aria-label', input.placeholder);
    input.className = 'bkweb-keyboard';
    input.autocapitalize = 'none';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.hidden = true;
    const toggle = action('Keyboard', () => {
      input.hidden = !input.hidden;
      toggle.setAttribute('aria-expanded', String(!input.hidden));
      (input.hidden ? view.firstChild : input).focus({preventScroll:true});
    });
    toggle.setAttribute('aria-expanded', 'false');
    input.onkeydown = event => {
      if (event.isComposing || !['Enter','Backspace','Delete','ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      press(event.key);
    };
    input.onbeforeinput = event => {
      if (event.inputType !== 'deleteContentBackward') return;
      event.preventDefault();
      press('Backspace');
    };
    input.oninput = event => {
      if (event.isComposing) return;
      for (const char of input.value) press(char);
      input.value = '';
    };
    cancel.before(toggle);
    view.before(input);
  }

  async function start(entry) {
    const owner = tab;
    const controller = new AbortController();
    const meter = el('div');
    meter.className = 'bkweb-meter';
    const progress = el('span', 'Loading Blood Browser…');
    progress.setAttribute('role', 'status');
    const cancel = action('Cancel', () => stop('Loading stopped.'));
    meter.append(progress, cancel);
    const view = el('div');
    view.className = 'bkweb-view';
    owner.page.replaceChildren(meter, view);
    cancel.focus({preventScroll:true});
    function stop(reason) {
      if (controller.signal.aborted) return;
      controller.abort();
      owner.stop = undefined;
      if (!reason) return;
      const notice = el('article');
      notice.setAttribute('role', 'alert');
      const actions = el('div');
      actions.className = 'bkweb-actions';
      actions.append(action('Reload', render));
      notice.append(el('small', 'Blood Browser'), el('h2', new URL(entry.url).host),
        el('p', reason), actions);
      const name = browserRoute(entry);
      const game = catalog.find(item => item.localUrl && name === 'browser/'+item.id);
      if (game) actions.append(action('Play local edition', () => visit({url:game.localUrl, title:game.title})));
      owner.page.replaceChildren(notice);
    }
    owner.stop = stop;
    const timeout = setTimeout(() => stop('The browser module took too long to load.'), 15000);
    controller.signal.onabort = () => clearTimeout(timeout);
    let committed = false;
    try {
      const engine = await import('../guest/blood.js');
      clearTimeout(timeout);
      if (controller.signal.aborted) return;
      await engine.mount(view, {
        signal:controller.signal, url:entry.url, startPage:ctx.startPage,
        onControls:press => keyboard(view, cancel, press),
        onStatus:value => progress.textContent = value,
        onError:message => stop(message),
        onNewTab(href) {
          const url = webAddress(href);
          if (!url) return stop('This page requested an unsupported address.');
          addTab({url:url.href, title:url.host});
        },
        onDocument(href, title) {
          if (controller.signal.aborted) return;
          const url = webAddress(href);
          if (!url) return stop('This page navigated to an unsupported address.');
          const label = /^https?:\/\//i.test(title) ? url.host : title.trim().slice(0,160) || url.host;
          if (committed && url.href === entry.url && label === entry.title) return;
          if (committed && url.href !== entry.url) {
            entry = {};
            owner.history.splice(++owner.index, Infinity, entry);
          }
          committed = true;
          Object.assign(entry, {url:url.href, title:label});
          updateTitle();
          if (document.activeElement !== field) field.value = entry.url;
          updateButtons();
        }
      });
      if (controller.signal.aborted) return;
      cancel.textContent = 'Stop';
      meter.classList.add('ready');
      if (document.activeElement === cancel) view.firstChild.focus({preventScroll:true});
    } catch (error) {
      stop(error.message);
    }
  }

  function updateTitle() {
    const {item} = tab;
    const entry = tab.history[tab.index];
    const title = entry.title || entry.query || 'Start';
    item.firstChild.textContent = title;
    item.firstChild.title = title;
    item.firstChild.setAttribute('aria-current', 'page');
    item.lastChild.setAttribute('aria-label', 'Close ' + title);
    item.scrollIntoView({block:'nearest', inline:'nearest'});
    ctx.setTitle(entry.title || (entry.query ? 'Search results' : 'Browser'));
    ctx.setRoute(entry,entry.key ??= ++serial);
  }
  const back = control('Back', () => { tab.index--; render(); });
  const forward = control('Forward', () => { tab.index++; render(); });
  const copyLink = control('Copy link', () => copy(tab.history[tab.index]));
  bar.append(back, forward, control('Refresh', render), control('Home', () => visit({})), field);
  function updateButtons() {
    back.disabled = !tab.index;
    forward.disabled = tab.index === tab.history.length - 1;
    if (tab.history[tab.index].url) bar.append(copyLink);
    else copyLink.remove();
  }
  function render() {
    tab.stop?.();
    updateTitle();
    updateButtons();
    const {page} = tab;
    const entry = tab.history[tab.index];
    status.value = '';
    field.value = addressText(entry);
    page.replaceChildren();
    page.scrollTop = 0;
    if (entry.url) return start(entry);
    if (entry.invalid) {
      const notice = el('article');
      notice.append(el('h2','Check the address'), el('p','Enter an HTTP or HTTPS URL without login details.'));
      page.append(notice);
      return;
    }
    if (entry.query) results(page,entry.query);
    else home(page);
  }
  function bookmark(target) {
    const address = webAddress(target.url);
    if (address) return {url:address.href, title:address.host};
    return catalog.find(p => p.id === target.id && p.url && !p.video);
  }
  ctx.onNavigate((target,key) => {
    // Host history keeps only an opaque index. Private page URLs stay in this tab.
    const name = browserRoute(target);
    for (const existing of openTabs) {
      const index = existing.history.findIndex(entry => key && entry.key === key && browserRoute(entry) === name);
      if (index < 0) continue;
      const current = existing === tab && tab.index === index;
      existing.index = index;
      if (existing !== tab) activate(existing);
      else if (!current || (!tab.stop && tab.history[index].url)) render();
      return;
    }
    addTab(bookmark(target));
  });
  addTab(bookmark(payload));
}
