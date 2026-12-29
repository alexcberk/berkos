import catalog, {dateRange, searchText} from '../content/catalog.js';
import {element as node, button, projectArt, sections} from '../system/ui.js';
import {illustration} from './handoff.js';

function sectionOf(item) {
  return item.company ? 'work' : item.video ? 'shows' : 'personal';
}

function metadata(item) {
  if (item.video) return [item.host, item.period, item.length].join(' · ');
  if (item.company) return [item.company, item.period].join(' · ');
  return [item.type, item.period].join(' · ');
}

function newest(a, b) {
  const left = dateRange(a), right = dateRange(b);
  return right.end.localeCompare(left.end) || right.start.localeCompare(left.start);
}

function oldest(a, b) {
  const left = dateRange(a), right = dateRange(b);
  return left.start.localeCompare(right.start) || left.end.localeCompare(right.end);
}

function groupEntries(items, order) {
  const company = order === 'company' || order === 'az';
  const groups = new Map();
  items.sort((a,b) => {
    if (!company) return order === 'oldest' ? oldest(a,b) : newest(a,b);
    if (order === 'az' && a.company !== b.company) return a.company.localeCompare(b.company, 'en');
    return newest(a,b);
  });
  for (const item of items) {
    const key = company ? item.company : order === 'category' ? item.category : '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

function companyPeriod(items) {
  const years = items.flatMap(item => item.period.split('–'));
  const first = Math.min(...years);
  const last = Math.max(...years);
  return first === last ? String(first) : first + '–' + last;
}

function story(item) {
  const article = node('div', 'story');
  article.append(
    node('h2', '', 'Keeping a drone connected between ground stations'),
    node('p', '', 'In April 2021, a drone flew south along a country road in North Dakota. One radio station was behind it. Another was up ahead. Just past the halfway point, control passed from one station to the other. From the ground, there was almost nothing to see.'),
    projectArt(item),
    node('h3', '', 'The handoff'),
    node('p', '', 'A straight line on a map can be misleading. The closest station isn’t always the one with the strongest signal. As the aircraft moved, SkyLine weighed position and link quality to choose the next station. It established the new connection before releasing the old one.'),
    node('h3', '', 'Back at the desk'),
    node('p', '', 'I wanted operators to be able to answer two questions. Where’s the aircraft now? What happened a minute ago?'),
    node('p', '', 'The live map showed the flight as it unfolded. Playback let the team go back to a point along the route and see the flight again. A handoff that was easy to miss in the field became something an operator could revisit.')
  );
  return article;
}

export function mount(root, ctx, payload = {}) {
  let section;
  const pane = node('div', 'collection');
  const toolbar = node('div', 'filters');
  const search = node('input', '');
  search.type = 'search';
  search.placeholder = 'Search';
  search.setAttribute('aria-label', 'Search collection');
  const count = node('span', 'meta');
  count.setAttribute('role', 'status');
  const order = node('select');
  order.setAttribute('aria-label', 'Sort entries');
  let preferred;
  function setOrder() {
    order.replaceChildren();
    order.append(new Option('Newest first', 'newest'), new Option('Oldest first', 'oldest'));
    if (section === 'personal') order.append(new Option('Games & apps', 'category'));
    if (section === 'work') {
      order.append(new Option('Company & date', 'company'), new Option('Company A–Z', 'az'));
    }
    if ([...order.options].some(option => option.value === preferred)) order.value = preferred;
  }
  order.onchange = () => {
    preferred = order.value;
    render();
  };
  const grid = node('div', 'entries');
  const list = node('div', 'index');
  const tabs = node('div', 'sections');
  for (const [key, label] of Object.entries(sections)) {
    const tab = button(label, () => {
      section = key;
      search.value = '';
      setOrder();
      render();
    });
    tab.dataset.section = key;
    tabs.append(tab);
  }
  search.oninput = render;
  toolbar.append(tabs, search, order, count);
  list.append(toolbar, grid);
  pane.append(list);
  root.replaceChildren(pane);

  function render() {
    ctx.setTitle(sections[section]);
    ctx.setRoute({section,query:search.value});
    for (const tab of tabs.children) {
      tab.setAttribute('aria-pressed', tab.dataset.section === section);
    }
    const words = search.value.trim().toLowerCase().split(/\s+/);
    const results = catalog.filter(item => {
      if (sectionOf(item) !== section) return false;
      const text = [searchText(item), item.detail, item.action, item.length].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
    count.textContent = results.length + (results.length === 1 ? ' entry' : ' entries');
    grid.replaceChildren();
    for (const [label, items] of groupEntries(results, order.value)) {
      const company = label === items[0].company;
      const group = node('section', 'group');
      if (label) {
        const heading = node('h2', 'group-heading', label);
        if (company) heading.append(node('span', 'meta', companyPeriod(items)));
        group.append(heading);
      }
      for (const item of items) {
        const card = button('', () => show(item, card), 'entry');
        const shelf = node('span','exhibit');
        shelf.append(projectArt(item));
        card.append(shelf);
        const copy = node('span', 'copy');
        copy.append(node('span', 'meta', company ? item.period : metadata(item)));
        copy.append(node('strong', '', item.title), node('span', 'summary', item.summary));
        card.append(copy);
        if (item.category === 'Games' && item.url) {
          const tile = node('div','playable');
          const play = button('Play', () => ctx.open('browser', {id:item.id}), 'quick-play');
          play.setAttribute('aria-label', 'Play ' + item.title + ' in Blood Browser');
          tile.append(card, play);
          group.append(tile);
        } else group.append(card);
      }
      grid.append(group);
    }
    if (!results.length) {
      grid.append(button('No matches. Clear search', () => {
        search.value = '';
        setOrder();
        render();
        search.focus();
      }, 'reset'));
    }
    pane.scrollTop = 0;
  }

  function show(item, origin) {
    ctx.setTitle(item.title);
    ctx.setRoute({id:item.id});
    const offset = pane.scrollTop;
    const page = node('article', 'details');
    const back = button('← ' + sections[section], () => {
      ctx.setTitle(sections[section]);
      ctx.setRoute({section,query:search.value});
      pane.replaceChildren(list);
      pane.scrollTop = offset;
      (origin || search).focus({ preventScroll: true });
    }, 'back');
    page.append(back);
    if (!item.report) page.append(projectArt(item));
    page.append(node('div', 'meta', metadata(item) + (item.report ? ' · ' + item.type : '')),
      node('h1', '', item.title));
    if (item.series) page.append(node('strong', '', item.series));
    page.append(node('p', 'lead', item.summary));
    if (item.report) page.append(illustration(ctx), story(item));
    else if (!item.video) page.append(node('p', '', item.detail));
    if (item.url) {
      const recording = catalog.find(entry => entry.video && entry.url === item.url);
      page.append(button(item.action + ' ↗', () => {
        if (recording) ctx.open('player', { id: recording.id });
        else ctx.open('browser', { id: item.id });
      }, 'launch'));
    } else page.append(node('span', 'meta', item.action));
    if (item.localUrl) {
      page.append(node('p','meta','Live play opens Spawn in Blood Browser. The local edition runs separately without a Spawn account.'),
        button('Play local edition ↗', () => ctx.open('browser', {url:item.localUrl}), 'report'));
    }
    if (item.report) {
      page.append(button('uAvionix · North Dakota field report ↗',
        () => ctx.open('browser', {url:item.report}), 'report'));
    }
    pane.replaceChildren(page);
    pane.scrollTop = 0;
    back.focus({ preventScroll: true });
  }

  function navigate(target) {
    const selected = catalog.find(item => item.id === target.id);
    section = selected ? sectionOf(selected) : Object.hasOwn(sections, target.section) ? target.section : 'work';
    search.value = target.query || '';
    setOrder();
    pane.replaceChildren(list);
    render();
    if (selected) show(selected);
  }
  ctx.onNavigate(navigate);
  navigate(payload);
}
