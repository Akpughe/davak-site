import { fetchCalendar } from '../scripts/github-source.mjs';

let cached;
let expires = 0;

// Only the public calendar for this portfolio, never arbitrary GitHub accounts.
export default async function contributions(req, res) {
  if (req.method !== 'GET') return res.writeHead(405, {Allow: 'GET'}).end();
  const asOf = new Date().toISOString().slice(0,10);
  if (Date.now() >= expires) {
    const year = Number(asOf.slice(0,4));
    expires = Date.now() + 3_600_000;
    cached = Promise.all([fetchCalendar(year), fetchCalendar(year - 1)]).then(calendars => ({asOf, calendars}));
  }
  try {
    const result = await cached;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=600',
    }).end(JSON.stringify(result));
  } catch {
    expires = Date.now() + 60_000;
    res.writeHead(503, {'Cache-Control':'no-store'}).end();
  }
}
