export const spotifyProfile = 'https://open.spotify.com/user/u27kmrub9l12n5mdlhfjye7v7';
export const months = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/** @typedef {{id: string, title: string, cover: string}} Playlist */

/** @param {string} title */
export function playlistDate(title) {
  const text = title.trim().toLowerCase();
  const prefix = text.match(/^[a-z]+/)?.[0];
  const month = months.findIndex(name => {
    const lower = name.toLowerCase();
    return prefix === lower || prefix === lower.slice(0, 3) || (prefix === 'sept' && lower === 'september');
  });
  if (month < 0) return null;

  // Allow a short subtitle between the month and year, or after the date.
  // The last number in "Nov'16 '24" is the year, the first is a day.
  const rest = text.slice(prefix.length).replace(/[‘’'ʼ`.,:–—-]/g, ' ').trim();
  const match = rest.match(/^(?:(?:[a-z]+\s+){1,3}|\d{1,2}\s+(?=(?:20)?\d{2}\b))?(?:20)?(\d{2})\b/);
  return match ? { year: 2000 + Number(match[1]), month } : null;
}

/** @param {Playlist[]} playlists */
export function groupByYear(playlists) {
  /** @type {Map<number, Map<number, Playlist[]>>} */
  const grouped = new Map();
  const seen = new Set();
  for (const item of playlists) {
    const date = playlistDate(item.title);
    if (!date || seen.has(item.id)) continue;
    seen.add(item.id);
    const { year, month } = date;
    if (!grouped.has(year)) grouped.set(year, new Map());
    const yearGroup = grouped.get(year);
    if (!yearGroup.has(month)) yearGroup.set(month, []);
    yearGroup.get(month).push(item);
  }
  return [...grouped].sort(([a], [b]) => b - a).map(([year, entries]) => ({
    year, entries: [...entries].sort(([a], [b]) => b - a),
  }));
}

/** @param {Playlist[]} latest @param {Playlist[]} saved */
export function mergePlaylists(latest, saved) {
  const ids = new Set(latest.map(p => p.id));
  return [...latest, ...saved.filter(p => !ids.has(p.id))];
}

/** @template {{id: string}} T @param {T[]} tracks */
export function shuffledPicks(tracks) {
  let bag = tracks.slice();
  let last = '';
  return () => {
    if (!bag.length) bag = tracks.slice();
    if (!bag.length) return;
    let index = Math.floor(Math.random() * bag.length);
    if (bag.length > 1 && bag[index].id === last) index = (index + 1) % bag.length;
    const [pick] = bag.splice(index, 1);
    last = pick.id;
    return pick;
  };
}

/** @param {string} title */
export function playlistSearchInfo(title) {
  const date = playlistDate(title);
  const detail = date ? months[date.month] + ' ' + date.year : 'Spotify playlist';
  const shortDate = date ? months[date.month].slice(0, 3) + String(date.year).slice(-2) : '';
  const keywords = ['spotify playlists play', detail, shortDate, shortDate.slice(-2)].join(' ');
  return {detail, keywords};
}
