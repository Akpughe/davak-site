import { navigate } from 'astro:transitions/client';

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
}

export function initSpotlight() {
  const dialog = document.querySelector<HTMLDialogElement>('.command-menu')!;
  const input = dialog.querySelector('input')!;
  const [prefix, suffix] = dialog.querySelectorAll<HTMLElement>('.completion span');
  const list = dialog.querySelector('ul')!;
  const results = dialog.querySelector<HTMLElement>('.results')!;
  const preview = dialog.querySelector<HTMLButtonElement>('.preview')!;
  const shortcuts = dialog.querySelector<HTMLElement>('.shortcuts')!;
  const clear = dialog.querySelector<HTMLButtonElement>('.clear')!;
  const scope = dialog.querySelector<HTMLButtonElement>('.scope')!;
  const empty = dialog.querySelector<HTMLElement>('.empty')!;
  const status = document.querySelector<HTMLElement>('.command-status')!;
  const items = Array.from(list.querySelectorAll('li'), node => {
    const {label, group, detail, keywords} = node.dataset;
    const title = normalize(label!);
    const terms = normalize([group, detail, keywords].join(' ')).split(/[^\p{L}\p{N}]+/u);
    return {node, title, terms, group};
  });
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
    preview.querySelector('.go span')!.textContent = action ? 'Run' : external !== undefined ? 'Open in new tab' : 'Open';
  }

  function search(browse = false) {
    const query = normalize(input.value);
    const expanded = Boolean(query || group || browse);
    input.setAttribute('aria-expanded', String(expanded));
    results.hidden = clear.hidden = !expanded;
    shortcuts.hidden = expanded;
    scope.hidden = !group;
    scope.querySelector('span')!.textContent = group;
    input.placeholder = group ? 'Search' : 'Spotlight Search';
    if (!expanded) {
      matches = [];
      select();
      return;
    }

    const words = query.split(/\s+/);
    matches = items
      .filter(item => !group || item.group === group)
      .filter(({title, terms}) => words.every(word => title.includes(word) || terms.some(term => term.startsWith(word))))
      .map(({node, title}) => ({
        node,
        rank: title === query ? 0 : title.startsWith(query) ? 1 : title.includes(query) ? 2 :
          words.every(word => title.includes(word)) ? 3 : 4,
      }))
      .sort((a,b) => a.rank - b.rank)
      .map(item => item.node);

    list.replaceChildren(...matches);
    list.scrollTop = 0;
    empty.hidden = matches.length > 0;
    list.parentElement!.hidden = preview.hidden = !matches.length;
    dialog.querySelector('.section-label')!.textContent = query ? 'Search results' : group || 'All commands';
    select(matches[0], false);
  }

  function reset(filter = '', browse = false) {
    group = filter;
    input.value = '';
    search(browse);
    input.focus({preventScroll: true});
  }

  function open() {
    if (document.querySelector('dialog[open]')) return;
    dialog.showModal();
    reset();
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
  scope.onclick = () => { group = ''; search(); input.focus(); };
  shortcuts.querySelectorAll('button').forEach(button => {
    button.onclick = () => reset(button.dataset.group, true);
  });
  preview.onclick = () => run();
  for (const {node} of items) {
    node.onclick = () => run(node);
    node.onpointermove = event => {
      if (event.pointerType === 'mouse' && active !== node) select(node, false);
    };
  }
  dialog.onclick = event => {
    if (event.target === dialog) dialog.close();
  };
  dialog.onkeydown = event => {
    if (event.key === 'Escape' && !event.isComposing) {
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
