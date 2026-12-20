export const githubUser = 'Akpughe';

/** @typedef {{year:number, counts:number[], levels:string}} Calendar */

/** @param {Calendar} calendar @param {string} from @param {string} to */
export function calendarRange(calendar, from, to) {
  const { year, counts, levels } = calendar;
  const offset = new Date(Date.UTC(year,0,1)).getUTCDay();
  let total = 0;
  const days = counts.map((count, i) => {
    const date = new Date(Date.UTC(year,0,i+1)).toISOString().slice(0,10);
    const active = date >= from && date <= to;
    if (active) total += count;
    return {date, count, active, level: levels[i]};
  });
  return {year, days, total, offset, weeks: Math.ceil((days.length + offset) / 7)};
}
