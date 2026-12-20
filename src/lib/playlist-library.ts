import saved from '../data/spotify.json';
import { mergePlaylists } from './playlists.mjs';

let catalog = saved;
let expires = 0;
let pending: Promise<typeof saved> | undefined;

export function currentPlaylists() {
  return catalog;
}

// Home and Spotlight share the live cards and fall back to the daily snapshot.
export function refreshPlaylists() {
  if (pending) return pending;
  if (Date.now() < expires) return Promise.resolve(catalog);
  pending = fetch('/api/playlists', {signal: AbortSignal.timeout(7000)})
    .then(async response => {
      if (!response.ok) throw new Error('Unavailable playlist feed');
      const latest: typeof saved = await response.json();
      const next = mergePlaylists(latest, saved);
      if (JSON.stringify(next) !== JSON.stringify(catalog)) catalog = next;
      expires = Date.now() + 300_000;
      return catalog;
    })
    .catch(() => {
      expires = Date.now() + 30_000;
      return catalog;
    })
    .finally(() => { pending = undefined; });
  return pending;
}
