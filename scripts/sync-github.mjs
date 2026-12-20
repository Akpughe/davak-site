import { writeFile } from 'node:fs/promises';
import { fetchCalendar } from './github-source.mjs';

const calendars = [];
for (let year = new Date().getUTCFullYear(); year >= 2021; year--) {
  calendars.push(await fetchCalendar(year));
}
const file = new URL('../src/data/github.json', import.meta.url);
await writeFile(file, JSON.stringify({asOf: new Date().toISOString().slice(0,10), calendars}) + '\n');
