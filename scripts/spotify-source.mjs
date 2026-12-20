import { parse } from 'node-html-parser';
import { spotifyProfile, mergePlaylists, playlistDate } from '../src/lib/playlists.mjs';

export function publicPlaylists(html) {
  const results = new Map();
  for (const link of parse(html).querySelectorAll('a[href^="/playlist/"]')) {
    const id = link.getAttribute('href').split('/')[2];
    const title = link.querySelector('span')?.text.trim();
    const cover = link.querySelector('img')?.getAttribute('src')?.replace('mosaic.scdn.co/60/', 'mosaic.scdn.co/300/');
    if (/^[a-zA-Z0-9]{22}$/.test(id) && title && /^https:\/\/(i|mosaic)\.scdn\.co\//.test(cover)) {
      results.set(id, { id, title, cover });
    }
  }
  if (!results.size) throw new Error('Spotify did not return public playlist cards');
  return [...results.values()];
}

export async function recentPlaylists() {
  const response = await fetch(spotifyProfile, {signal: AbortSignal.timeout(5000)});
  if (!response.ok) throw new Error('Spotify profile returned ' + response.status);
  return publicPlaylists(await response.text());
}

async function playlistCover(id) {
  const url = 'https://open.spotify.com/oembed?url=https://open.spotify.com/playlist/' + id;
  const response = await fetch(url, {signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('Spotify embed returned ' + response.status);
  const {thumbnail_url} = await response.json();
  if (!/^https:\/\/(i|mosaic)\.scdn\.co\//.test(thumbnail_url)) throw new Error('Missing playlist cover');
  return thumbnail_url;
}

export async function makeSnapshot(recent, cards, saved, getCover = playlistCover) {
  const catalog = new Map(cards.filter(p => /^[a-zA-Z0-9]{22}$/.test(p.id) && p.title).map(p => [p.id, p]));
  const oldMonths = saved.filter(p => playlistDate(p.title));
  // Never replace the archive with a loading screen or just the first page.
  const overlap = oldMonths.filter(p => catalog.has(p.id)).length;
  if (!catalog.size || overlap < oldMonths.length * 0.9 || recent.some(p => !catalog.has(p.id))) {
    throw new Error('Incomplete public Spotify catalog. Keeping the previous archive.');
  }
  const covers = new Map([...saved, ...recent].map(p => [p.id, p.cover]));
  const archive = [];
  for (const {id, title} of catalog.values()) {
    if (!playlistDate(title)) continue;
    archive.push({id, title, cover: covers.get(id) || await getCover(id)});
  }
  return mergePlaylists(recent, archive);
}

// Numbered rows belong to the playlist. Unnumbered rows below it are Spotify recommendations.
export function playlistTracks(html) {
  const tracks = [];
  for (const row of parse(html).querySelectorAll('[data-testid="track-row"]')) {
    const link = row.querySelector('a[href^="/track/"]');
    const id = link?.getAttribute('href').split('/')[2];
    const label = row.getAttribute('aria-labelledby') || '';
    if (!id || !/^[a-zA-Z0-9]{22}$/.test(id) || label.match(/:track:(\w+)-\d+$/)?.[1] !== id) continue;
    const title = link.text.trim();
    const artist = row.querySelectorAll('a[href^="/artist/"]').map(a => a.text.trim()).join(', ');
    const image = row.querySelector('img')?.getAttribute('src')?.match(/\/image\/([a-f0-9]{40})$/)?.[1];
    if (title && artist && image) tracks.push({id, title, artist, image});
  }
  return tracks;
}

export async function trackSelection(playlists, previous) {
  const tracks = new Map();
  let failures = 0;
  for (const playlist of playlists.filter(p => playlistDate(p.title))) {
    let songs;
    try {
      const response = await fetch('https://open.spotify.com/playlist/' + playlist.id, {signal: AbortSignal.timeout(7000)});
      if (response.status === 429) return previous;
      if (!response.ok) throw new Error(String(response.status));
      songs = playlistTracks(await response.text());
      if (!songs.length) throw new Error('No track rows');
    } catch (error) {
      console.warn('Keeping last song picks for', playlist.title, error.message);
      songs = previous.filter(t => t.playlist === playlist.id);
      failures++;
    }
    // Keep a small, stable sample from each month so the player can start on the first tap.
    let count = 0;
    for (const song of songs) {
      if (tracks.has(song.id)) continue;
      tracks.set(song.id, {...song, playlist: playlist.id});
      if (++count === 3) break;
    }
  }
  if (failures && tracks.size < previous.length * .9) return previous;
  return [...tracks.values()];
}
