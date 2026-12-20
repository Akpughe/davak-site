import { currentPlaylists, refreshPlaylists } from './playlist-library';
import { setupPlaylistPlayer } from './playlist-player';
import { playlistSearchInfo } from './playlists.mjs';
import { navigate } from 'astro:transitions/client';

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s'‘’ʼ`]+/g, ' ').trim();
}

export function initSpotlight() {
  const dialog = document.querySelector<HTMLDialogElement>('.command-menu')!;
  const input = dialog.querySelector('input')!;
  const [prefix, suffix] = dialog.querySelectorAll<HTMLElement>('.completion span');
  const list = dialog.querySelector('ul')!;
  const results = dialog.querySelector<HTMLElement>('.results')!;
  const preview = dialog.querySelector<HTMLButtonElement>('.preview')!;
  const shortcuts = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.shortcuts button'));
  const hint = dialog.querySelector<HTMLElement>('.key-hint')!;
  const template = dialog.querySelector<HTMLTemplateElement>('#playlist-option')!;
  const play = setupPlaylistPlayer();
  const clear = dialog.querySelector<HTMLButtonElement>('.clear')!;
  const empty = dialog.querySelector<HTMLElement>('.empty')!;
  const status = document.querySelector<HTMLElement>('.command-status')!;
  function index(node: HTMLLIElement) {
    const {label, group, detail, keywords} = node.dataset;
    const title = normalize(label!);
    const canonical = node.dataset.playlist && /^[a-z]+ ?(?:20)?[0-9]{2}$/.test(title) ? normalize(detail!) : '';
    const terms = normalize([group, detail, keywords].join(' ')).split(/[^\p{L}\p{N}]+/u);
    node.onclick = () => run(node);
    node.onpointermove = event => {
      if (event.pointerType === 'mouse' && active !== node) select(node, false);
    };
    return {node, title, terms, group, canonical};
  }

  const items = Array.from(list.querySelectorAll('li'), index);
  let catalog: ReturnType<typeof currentPlaylists> | undefined;
  let music: typeof items = [];
  function sync(playlists: ReturnType<typeof currentPlaylists>) {
    if (catalog === playlists || !dialog.isConnected) return;
    catalog = playlists;
    music = playlists.map(({id, title, cover}) => {
      const node = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
      node.id = 'mix-' + id;
      Object.assign(node.dataset, {label: title, image: cover, playlist: id, ...playlistSearchInfo(title)});
      node.querySelector('.title')!.textContent = title;
      node.setAttribute('aria-label', 'Play ' + title + ' on Spotify');
      return index(node);
    });
    if (dialog.open && !results.hidden) search(true, active?.id);
  }

  let group = '';
  let matches: HTMLLIElement[] = [];
  let active: HTMLLIElement | undefined;
  let feedback: number;

  function complete() {
    const value = input.value;
    const label = active?.dataset.label ?? '';
    const atEnd = input.selectionStart === value.length && input.selectionEnd === value.length;
    const suggest = value && atEnd && label.toLowerCase().startsWith(value.toLowerCase());
    prefix.textContent = suggest ? value : '';
    suffix.textContent = suggest ? label.slice(value.length) : '';
  }

  function select(option?: HTMLLIElement, scroll = true) {
    const changed = active !== option;
    active?.setAttribute('aria-selected', 'false');
    active = option;
    complete();
    if (!active) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    active.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', active.id);
    if (scroll) active.scrollIntoView({block: 'nearest', behavior: 'instant'});
    if (!changed) return;

    const {label, detail, image, action, external, group} = active.dataset;
    const art = preview.querySelector('.art')!;
    preview.dataset.group = group;
    preview.toggleAttribute('data-playlist', !!active.dataset.playlist);
    preview.setAttribute('aria-label', (active.dataset.playlist ? 'Play ' : 'Open ') + label);
    if (image) {
      const img = new Image();
      img.alt = '';
      img.src = image;
      art.replaceChildren(img);
    } else {
      art.replaceChildren(active.querySelector('.tile')!.cloneNode(true));
    }
    preview.querySelector('strong')!.textContent = label!;
    preview.querySelector('.description')!.textContent = detail!;
    preview.querySelector('.go span')!.textContent = active.dataset.playlist ? 'Play playlist' : action ? 'Run' : external !== undefined ? 'Open in new tab' : 'Open';
  }

  function hintFor(button?: HTMLButtonElement) {
    const current = button ?? shortcuts.find(b => b.dataset.group === group);
    input.placeholder = current?.dataset.group || 'Spotlight Search';
    hint.hidden = !current || !!input.value;
    hint.lastElementChild!.textContent = current ? String(shortcuts.indexOf(current) + 1) : '';
  }

  function search(browse = false, keepId?: string) {
    const query = normalize(input.value);
    const expanded = Boolean(query || group || browse);
    input.setAttribute('aria-expanded', String(expanded));
    results.hidden = clear.hidden = !expanded;
    shortcuts.forEach(button => button.setAttribute('aria-pressed', String(group === button.dataset.group)));
    hintFor();
    if (expanded && !group) hint.hidden = true;
    if (!expanded) {
      matches = [];
      select();
      return;
    }

    const words = query.split(/\s+/);
    const pool = group === 'Music' ? music : query && !group ? [...items, ...music] : items;
    matches = pool
      .filter(item => !group || item.group === group)
      .filter(({title, terms}) => words.every(word => title.includes(word) || terms.some(term => term.startsWith(word))))
      .map(({node, title, canonical}) => ({
        node,
        rank: !query || title === query || canonical === query ? 0 : title.startsWith(query) ? 1 : title.includes(query) ? 2 :
          words.every(word => title.includes(word)) ? 3 : 4,
      }))
      .sort((a,b) => a.rank - b.rank)
      .map(item => item.node);

    for (const node of matches) {
      if (!node.dataset.playlist) continue;
      const cover = node.querySelector('img')!;
      if (!cover.src) cover.src = node.dataset.image!;
    }
    list.replaceChildren(...matches);
    const retained = keepId && matches.find(node => node.id === keepId);
    if (!retained) list.scrollTop = 0;
    empty.hidden = matches.length > 0;
    list.parentElement!.hidden = preview.hidden = !matches.length;
    dialog.querySelector('.section-label')!.textContent = group === 'Music' ? 'Spotify playlists' : group || (query ? 'Search results' : 'All commands');
    select(retained || matches[0], !!retained);
  }

  function reset(filter = '', browse = false) {
    group = filter;
    input.value = '';
    search(browse);
    input.focus({preventScroll: true});
  }

  function open() {
    if (document.querySelector('dialog[open]')) return;
    reset();
    sync(currentPlaylists());
    dialog.showModal();
    void refreshPlaylists().then(sync);
    const viewport = window.visualViewport;
    if (viewport) {
      const fit = () => dialog.style.setProperty('--visible-height', viewport.height + 'px');
      fit();
      viewport.addEventListener('resize', fit);
      dialog.addEventListener('close', () => viewport.removeEventListener('resize', fit), {once: true});
    }
  }

  async function run(option = active) {
    if (!option) return;
    const {href, action, detail, external} = option.dataset;
    dialog.close();
    if (option.dataset.playlist) return play(option.dataset.playlist, option.dataset.label!);
    if (action === 'theme') window.toggleTheme();
    else if (action === 'copy-email') {
      try {
        await navigator.clipboard.writeText(detail!);
        status.textContent = 'Email copied';
      } catch {
        status.textContent = detail!;
      }
      clearTimeout(feedback);
      feedback = window.setTimeout(() => status.textContent = '', 3000);
    } else if (href && external !== undefined) window.open(href, '_blank', 'noopener');
    else if (href) navigate(href);
  }

  document.querySelector<HTMLButtonElement>('.command-trigger')!.onclick = open;
  input.oninput = () => search();
  input.addEventListener('selectionchange', complete);
  clear.onclick = () => reset();
  shortcuts.forEach(button => {
    button.onpointerenter = button.onfocus = () => {
      if (results.hidden) hintFor(button);
    };
    button.onpointerleave = button.onblur = () => {
      if (results.hidden) hintFor();
    };
    button.onclick = () => reset(group === button.dataset.group ? '' : button.dataset.group);
  });
  preview.onclick = () => run();
  dialog.onclick = event => {
    if (event.target === dialog) dialog.close();
  };
  dialog.onkeydown = event => {
    if ((event.metaKey || event.ctrlKey) && /^[1-4]$/.test(event.key)) {
      event.preventDefault();
      shortcuts[Number(event.key) - 1].click();
    } else if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
  };
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'ArrowRight' && suffix.textContent && !event.shiftKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      input.value += suffix.textContent;
      search();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (results.hidden) {
        search(true);
        if (direction === -1) select(matches.at(-1));
      } else if (active) {
        select(matches[(matches.indexOf(active) + direction + matches.length) % matches.length]);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run();
    } else if (event.key === 'Backspace' && !input.value) {
      reset();
    }
  };
  document.onkeydown = event => {
    if (event.isComposing || event.repeat || event.defaultPrevented) return;
    const typing = (event.target as HTMLElement).closest('input, textarea, [contenteditable]')?.getClientRects().length;
    if ((event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)) {
      event.preventDefault();
      dialog.open ? dialog.close() : open();
    }
  };
}
