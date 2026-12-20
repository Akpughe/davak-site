import test from 'node:test';
import assert from 'node:assert/strict';
import { groupByYear, playlistDate, playlistSearchInfo, mergePlaylists, shuffledPicks } from '../src/lib/playlists.mjs';
import { makeSnapshot, publicPlaylists, playlistTracks } from '../scripts/spotify-source.mjs';

const item = (n, title) => ({id: String(n).padStart(22,'0'), title, cover: 'https://i.scdn.co/image/' + n});

test('recognizes month names, abbreviations and different apostrophe placement', () => {
  for (const [title, year, month] of [
    ["NOV'26",2026,10], ['NOV 24',2024,10], ['AUG 25',2025,7],
    ['Jan23',2023,0], ["Aug 23'",2023,7], ['Sept’26',2026,8], ['April 26’',2026,3],
    ['Dec Init ‘26',2026,11], ["Nov'16 '24",2024,10], ["Nov'23 Christ (God Is)",2023,10],
    ['February 2027',2027,1],
  ]) assert.deepEqual(playlistDate(title), {year, month}, title);
  for (const title of ['November fav', 'The A List', 'Top Afrobeat 2025', 'Novena 25', 'March 20255'])
    assert.equal(playlistDate(title), null, title);
});

test('a new year appears first and multiple mixes in one month stay together', () => {
  const nov = item(2,"Nov'24");
  const saved = [nov, item(3, "Nov'16 '24"), item(4,'Dec 24'), item(5, 'The A List')];
  const latest = [item(1,'JAN 27'), nov];
  const groups = groupByYear(mergePlaylists(latest,saved));
  assert.deepEqual(groups.map(g => g.year), [2027,2024]);
  assert.deepEqual(groups[1].entries, [[11,[saved[2]]],[10,saved.slice(0,2)]]);
  assert.equal(groupByYear([nov,nov])[0].entries[0][1].length, 1);
});

test('profile cards are decoded, deduplicated and validated', () => {
  const card = `<a href="/playlist/${item(1).id}"><img src="https://mosaic.scdn.co/60/a"><span>Nov&#39;26</span></a>`;
  assert.deepEqual(publicPlaylists(card + card + '<a href="/playlist/bad">bad</a>'),
    [{...item(1, "Nov'26"), cover: 'https://mosaic.scdn.co/300/a'}]);
  assert.throws(() => publicPlaylists('unavailable'));
});

test('full refresh picks up backfills and renames and rejects incomplete reads', async () => {
  const recent = [item(1,'New playlist')];
  const saved = [item(2,'Feb 25'), item(3,'Jan 25')];
  const cards = [...recent, saved[0], item(3, 'Renamed'), item(4,'Jan 24')];
  assert.deepEqual(await makeSnapshot(recent,cards,saved, async () => item(4).cover),
    [recent[0],saved[0],cards[2],cards[3]]);
  await assert.rejects(makeSnapshot(recent,recent,saved), /Incomplete/);
});

test('turntable ignores Spotify recommendations and reads the playlist artist credits', () => {
  const id = item(3).id;
  const row = suffix => `<div data-testid="track-row" aria-labelledby="track-spotify:track:${id}${suffix}">
    <img src="https://image-cdn-fa.spotifycdn.com/image/${'b'.repeat(40)}">
    <a href="/track/${id}">Rain &amp; Shine</a>
    <a href="/artist/1">Star</a><a href="/artist/2">Moon</a>
  </div>`;
  assert.deepEqual(playlistTracks(row('-1') + row('')), [
    {id, title: 'Rain & Shine', artist: 'Star, Moon', image: 'b'.repeat(40)},
  ]);
});

test('shuffle visits every song before repeating and handles an empty list', () => {
  const songs = [item(1),item(2),item(3)];
  const next = shuffledPicks(songs);
  const first = [next(),next(),next()];
  assert.deepEqual(new Set(first),new Set(songs));
  assert.notEqual(next().id, first.at(-1).id);
  assert.equal(shuffledPicks([])(),undefined);
});

test('playlist search includes long and compact month aliases without changing the original title', () => {
  const mix = playlistSearchInfo("August'25");
  assert.equal(mix.detail, 'August 2025');
  assert.match(mix.keywords, /Aug25 25/);
  assert.equal(playlistSearchInfo("Nov'16 '24").detail, 'November 2024');
  assert.equal(playlistSearchInfo('Calm').detail, 'Spotify playlist');
});
