import { parse } from 'node-html-parser';
import { githubUser } from '../src/lib/contributions.mjs';

export function parseCalendar(html, year) {
  const doc = parse(html);
  const tips = new Map(doc.querySelectorAll('tool-tip[for]').map(el => [el.getAttribute('for'), el.text.trim()]));
  const rows = doc.querySelectorAll('td[data-date]').map(cell => {
    const text = tips.get(cell.id);
    const match = text?.match(/^(No|[\d,]+) contributions? on /i);
    const count = match?.[1] === 'No' ? 0 : Number(match?.[1].replaceAll(',', ''));
    const level = cell.getAttribute('data-level');
    if (!Number.isSafeInteger(count) || !/^[0-4]$/.test(level)) throw new Error('Invalid contribution cell');
    return {date: cell.getAttribute('data-date'), count, level};
  }).sort((a,b) => a.date.localeCompare(b.date));
  const expected = Number(doc.querySelector('h2')?.text.trim().split(/\s/)[0].replaceAll(',', ''));
  const length = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365;
  if (rows.length !== length || rows.some(({date},i) => date !== new Date(Date.UTC(year,0,i+1)).toISOString().slice(0,10))
      || rows.reduce((sum,row) => sum + row.count,0) !== expected) {
    throw new Error('Incomplete GitHub contribution calendar for ' + year);
  }
  return {year, counts: rows.map(row => row.count), levels: rows.map(row => row.level).join('')};
}

export async function fetchCalendar(year) {
  const url = 'https://github.com/users/' + githubUser + '/contributions?from=' + year + '-01-01&to=' + year + '-12-31';
  const response = await fetch(url, {headers:{'Accept-Language':'en','User-Agent':'Davak-Portfolio'}, signal: AbortSignal.timeout(6000)});
  if (!response.ok) throw new Error('GitHub returned ' + response.status);
  return parseCalendar(await response.text(), year);
}
