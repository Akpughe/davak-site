import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { spotifyProfile } from '../src/lib/playlists.mjs';
import { makeSnapshot, recentPlaylists, trackSelection } from './spotify-source.mjs';

// The signed-out profile HTML only includes the first ten cards. The full
// public list is rendered by Spotify's web player after page load.
async function allCards() {
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    const page = await browser.newPage({locale: 'en-GB'});
    await page.goto(spotifyProfile + '/playlists', {waitUntil: 'domcontentloaded'});
    const links = page.locator('a[href^="/playlist/"]');
    await links.first().waitFor({state: 'attached'});
    const catalog = new Map();
    for (let idle = 0; idle < 3;) {
      const before = catalog.size;
      const entries = await links.evaluateAll(nodes => nodes.map(node => ({
        id: node.pathname.split('/')[2], title: node.textContent.trim(),
      })));
      for (const entry of entries) catalog.set(entry.id, entry);
      idle = catalog.size === before ? idle + 1 : 0;
      await links.last().scrollIntoViewIfNeeded();
      await delay(1000);
    }
    return [...catalog.values()];
  } finally {
    await browser.close();
  }
}

const file = new URL('../src/data/spotify.json', import.meta.url);
const saved = JSON.parse(await readFile(file, 'utf8'));
const recent = await recentPlaylists();
const next = await makeSnapshot(recent, await allCards(), saved);
await writeFile(file, JSON.stringify(next, null, 2) + '\n');
console.log('Saved ' + next.length + ' recent and monthly playlists.');

const tracksFile = new URL('../src/data/tracks.json', import.meta.url);
const picks = await trackSelection(next, JSON.parse(await readFile(tracksFile, 'utf8')));
await writeFile(tracksFile, JSON.stringify(picks, null, 2) + '\n');
console.log('Saved ' + picks.length + ' tracks for the turntable.');
