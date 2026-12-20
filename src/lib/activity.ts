import snapshot from '../data/github.json';
import { calendarRange } from './contributions.mjs';

const dayLabel = new Intl.DateTimeFormat('en-GB', {dateStyle: 'medium', timeZone: 'UTC'});
const number = new Intl.NumberFormat('en-GB');
const label = (n: number) => number.format(n) + (n === 1 ? ' contribution' : ' contributions');

export function setupActivity(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const paper = find('.paper');
  const charts = find('.charts');
  const tip = find('.tip');
  const reset = find<HTMLButtonElement>('.reset');
  const [earlier, later] = root.querySelectorAll<HTMLButtonElement>('.browse button');
  let {calendars, asOf} = snapshot;
  let start = 0;
  const windowSize = 4;

  function hideTip() {
    tip.hidden = true;
    charts.querySelector('.current')?.classList.remove('current');
  }

  function addYear({year, days, offset, total, weeks}: ReturnType<typeof calendarRange>) {
    const heading = document.createElement('div');
    heading.className = 'annual';
    const stamp = document.createElement('b');
    stamp.textContent = String(year);
    heading.append(stamp, label(total));
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.gridTemplateColumns = 'repeat(' + weeks + ', 1fr)';
    grid.tabIndex = 0;
    grid.setAttribute('role','slider');
    grid.setAttribute('aria-label', 'Explore daily contributions for ' + year);
    const first = days.findIndex(d => d.active);
    const last = days.findLastIndex(d => d.active);
    const cells = days.map((day, i) => {
      const cell = document.createElement('i');
      if (!i) cell.style.gridRowStart = String(offset + 1);
      if (day.active) cell.dataset.level = day.level;
      else cell.className = 'muted';
      return cell;
    });
    grid.append(...cells);
    charts.append(heading,grid);
    let selected = last;
    const describe = (i: number) => label(days[i].count) + ' · ' + dayLabel.format(new Date(days[i].date));
    grid.setAttribute('aria-valuemin', String(first + 1));
    grid.setAttribute('aria-valuemax', String(last + 1));
    grid.setAttribute('aria-valuenow', String(last + 1));
    grid.setAttribute('aria-valuetext', describe(last));

    function show(i: number) {
      if (!days[i]?.active) return hideTip();
      selected = i;
      hideTip();
      const cell = cells[i];
      const text = describe(i);
      grid.setAttribute('aria-valuenow', String(i + 1));
      grid.setAttribute('aria-valuetext', text);
      tip.textContent = text;
      tip.hidden = false;
      const x = grid.offsetLeft + cell.offsetLeft + cell.offsetWidth/2;
      const margin = tip.offsetWidth/2 + 4;
      tip.style.left = Math.max(margin, Math.min(x, paper.clientWidth - margin)) + 'px';
      tip.style.top = (grid.offsetTop + cell.offsetTop - 7) + 'px';
      cell.classList.add('current');
    }
    function inspect(event: PointerEvent) {
      const rect = grid.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(grid).columnGap);
      const week = Math.floor((event.clientX - rect.left + gap/2) / (rect.width + gap) * weeks);
      const day = Math.floor((event.clientY - rect.top + gap/2) / (rect.height + gap) * 7);
      const i = week * 7 + day - offset;
      if (i !== selected || tip.hidden) show(i);
    }
    grid.onpointermove = grid.onpointerdown = inspect;
    grid.onpointerleave = event => { if (event.pointerType !== 'touch') hideTip(); };
    grid.onfocus = () => show(selected);
    grid.onblur = hideTip;
    grid.onkeydown = event => {
      const moves: Record<string,number> = {ArrowRight: selected + 7, ArrowLeft: selected - 7,
        ArrowUp: selected - 1, ArrowDown: selected + 1, Home: first, End: last};
      if (event.key === 'Escape') return hideTip();
      if (!(event.key in moves)) return;
      event.preventDefault();
      show(Math.max(first, Math.min(last, moves[event.key])));
    };
  }

  function render() {
    hideTip();
    const role = root.querySelector<HTMLDetailsElement>('details[open]');
    const from = role?.dataset.from ?? calendars[start + windowSize - 1].year + '-01-01';
    const to = role?.dataset.to ?? (role || !start ? asOf : calendars[start].year + '-12-31');
    const years = calendars.filter(c => c.year >= Number(from.slice(0,4)) && c.year <= Number(to.slice(0,4)))
      .map(c => calendarRange(c,from,to));
    const sum = years.reduce((n,y) => n + y.total,0);
    find('.total').textContent = label(sum);
    find('.range').textContent = role?.dataset.period ?? (from.slice(0,4) + ' – ' + to.slice(0,4));
    find('.as-of').textContent = 'Through ' + dayLabel.format(new Date(to));
    earlier.disabled = start + windowSize >= calendars.length;
    later.disabled = start === 0;
    find('.browse').hidden = !!role;
    reset.hidden = !role;
    charts.replaceChildren();
    years.forEach(addYear);
  }

  reset.onclick = () => {
    const active = root.querySelector('details[open]');
    active?.removeAttribute('open');
    active?.querySelector('summary')?.focus({preventScroll: true});
  };
  earlier.onclick = () => { start++; render(); };
  later.onclick = () => { start--; render(); };
  root.querySelectorAll('details').forEach(job => job.ontoggle = () => {
    if (job.open || !root.querySelector('details[open]')) render();
  });
  render();

  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try {
      const response = await fetch('/api/contributions', {signal: AbortSignal.timeout(8500)});
      if (!response.ok) return;
      const latest: typeof snapshot = await response.json();
      if (!root.isConnected || latest.asOf < asOf || !latest.calendars?.length) return;
      const updated = [...latest.calendars, ...calendars.filter(c => !latest.calendars.some(y => y.year === c.year))];
      if (asOf === latest.asOf && JSON.stringify(calendars) === JSON.stringify(updated)) return;
      calendars = updated;
      asOf = latest.asOf;
      render();
    } catch { /* The checked-in calendar remains visible when GitHub is unavailable. */ }
  }, {rootMargin: '480px'});
  observer.observe(root);
  document.addEventListener('astro:before-swap', () => observer.disconnect(), {once:true});
}
