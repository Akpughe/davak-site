import { recentPlaylists } from '../scripts/spotify-source.mjs';

let cached;
let expires = 0;

// Shared by Vercel and Astro's local development server.
export default async function playlists(req, res) {
  if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end();
  if (Date.now() >= expires) {
    expires = Date.now() + 300_000;
    cached = recentPlaylists();
  }
  try {
    const items = await cached;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=60',
    }).end(JSON.stringify(items));
  } catch {
    expires = Date.now() + 30_000;
    res.writeHead(503, { 'Cache-Control': 'no-store' }).end();
  }
}
