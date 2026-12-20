import tracks from '../data/tracks.json';
import playlists from '../data/spotify.json';
import { shuffledPicks } from './playlists.mjs';

type Song = typeof tracks[number];
type Playback = { isPaused: boolean; isBuffering: boolean; duration: number; position: number; playingURI: string };
interface Controller {
  resume(): void;
  pause(): void;
  destroy(): void;
  addListener(event: 'ready', callback: () => void): void;
  addListener(event: 'playback_update', callback: (event: {data: Playback}) => void): void;
}
interface SpotifyAPI {
  createController(node: HTMLElement, options: {uri: string; width: number; height: number}, callback: (controller: Controller) => void): void;
}

let sdk: Promise<SpotifyAPI> | undefined;
function getSpotify() {
  if (sdk) return sdk;
  sdk = new Promise<SpotifyAPI>((resolve, reject) => {
    const script = document.createElement('script');
    const global = window as Window & {onSpotifyIframeApiReady?: (api: SpotifyAPI) => void};
    global.onSpotifyIframeApiReady = resolve;
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.onerror = () => { sdk = undefined; script.remove(); reject(new Error('Spotify unavailable')); };
    document.head.append(script);
  });
  return sdk;
}

export function setupTurntable(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const deck = find<HTMLButtonElement>('[data-player]');
  const note = find('.note span');
  const island = find('.island');
  const toggle = find<HTMLButtonElement>('.toggle');
  const details = find<HTMLButtonElement>('.details');
  const frame = find('.spotify');
  // Spotify's sign-in prompt clips on narrow embeds. Fit the complete player to the panel.
  const embedWidth = 392;
  const sizing = new ResizeObserver(([entry]) => {
    frame.style.setProperty('--fit', String(entry.contentRect.width / embedWidth));
  });
  sizing.observe(frame);
  const audio = find<HTMLAudioElement>('audio');
  const source = find<HTMLAnchorElement>('.source a');
  const fullTrack = find<HTMLAnchorElement>('.full-track');
  const demo = find<HTMLButtonElement>('.demo');
  const art = find<HTMLImageElement>('.art');
  const nextSong = shuffledPicks(tracks);
  const tilt = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
  let song: Song | undefined;
  let controller: Controller | undefined;
  let status: 'idle' | 'loading' | 'playing' | 'paused' | 'ended' = 'idle';
  let timeout: number;
  let request = 0;

  deck.onpointermove = event => {
    if (!tilt.matches) return;
    const rect = deck.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - .5;
    const y = (event.clientY - rect.top) / rect.height - .5;
    deck.style.setProperty('--tilt', 'rotateX(' + (-14*y) + 'deg) rotateY(' + (14*x) + 'deg)');
  };
  deck.onpointerleave = () => deck.style.removeProperty('--tilt');

  function expand(open: boolean) {
    details.setAttribute('aria-expanded', String(open));
    details.setAttribute('aria-label', open ? 'Hide player details' : 'Show player details');
    find('#song-details').inert = !open;
    island.classList.toggle('expanded', open);
  }

  function state(value: typeof status, message?: string) {
    status = value;
    if (status !== 'loading') clearTimeout(timeout);
    const playing = status === 'playing';
    const pending = status === 'loading';
    const fresh = status === 'idle' || status === 'ended';
    const action = fresh ? 'Play a random song from my playlists' : pending ? 'Cancel loading' : playing ? 'Pause song' : 'Resume song';
    deck.setAttribute('aria-label', action);
    toggle.setAttribute('aria-label', fresh ? 'Play another song' : action);
    deck.dataset.hint = fresh ? 'Shuffle my playlists' : action;
    deck.classList.toggle('playing', playing || pending);
    deck.classList.toggle('loading', pending);
    island.dataset.status = status;
    island.hidden = status === 'idle';
    note.textContent = playing ? 'Now spinning' : pending ? 'Cueing…' : fresh ? 'Give it a spin' : 'Play again';
    const byline = message ?? (pending ? 'Connecting to Spotify…' : song?.artist ?? 'Mango Shade → After Hours');
    if (find('.info small').textContent !== byline) find('.info small').textContent = byline;
  }

  function progress(fraction: number) {
    island.style.setProperty('--played', String(fraction));
  }

  function reset() {
    ++request;
    clearTimeout(timeout);
    controller?.destroy();
    controller = undefined;
    frame.replaceChildren();
    audio.pause();
    if (audio.currentTime) audio.currentTime = 0;
    progress(0);
  }

  function close() {
    reset();
    expand(false);
    state('idle');
  }

  function identify(track?: Song) {
    song = track;
    audio.hidden = !!track;
    frame.hidden = !track;
    demo.hidden = !track;
    fullTrack.hidden = !track;
    if (track) fullTrack.href = 'https://open.spotify.com/track/' + track.id;
    art.src = track ? 'https://i.scdn.co/image/' + track.image : '/images/turntable.webp';
    find('.info strong').textContent = track?.title ?? 'In the Mix';
    const playlist = playlists.find(p => p.id === track?.playlist);
    source.href = playlist ? 'https://open.spotify.com/playlist/' + playlist.id : '/projects/in-the-mix/';
    find('.source span').textContent = playlist ? 'From ' + playlist.title : 'About In the Mix';
  }

  function playDemo(fallback = false) {
    reset();
    identify();
    const current = request;
    state('loading', fallback ? 'Spotify unavailable · Loading mix…' : 'Loading mix…');
    if (audio.error) audio.load();
    audio.play().catch(() => {
      if (current !== request) return;
      state('paused', 'Try the player below');
      expand(true);
    });
  }

  function playSpotify(player: Controller) {
    state('loading', status === 'paused' ? 'Resuming…' : 'Connecting to Spotify…');
    clearTimeout(timeout);
    timeout = window.setTimeout(() => {
      state('paused', 'Tap play below');
      expand(true);
    }, 5000);
    player.resume();
  }

  async function shuffle() {
    reset();
    const track = nextSong();
    if (!track) return playDemo(true);
    identify(track);
    state('loading');
    const current = request;
    const uri = 'spotify:track:' + track.id;
    timeout = window.setTimeout(() => {
      if (!controller) sdk = undefined;
      playDemo(true);
    }, 8000);
    try {
      const api = await getSpotify();
      if (request !== current) return;
      const mount = document.createElement('div');
      frame.replaceChildren(mount);
      api.createController(mount, {uri, width: embedWidth, height: 152}, player => {
        if (request !== current) return player.destroy();
        controller = player;
        player.addListener('ready', () => {
          if (request === current) playSpotify(player);
        });
        player.addListener('playback_update', ({data}) => {
          if (request !== current || data.playingURI !== uri || data.isBuffering) return;
          if (data.duration > 0) progress(data.position / data.duration);
          if (data.duration > 0 && data.position >= data.duration) state('ended', 'Shuffle for another song');
          else if (!data.isPaused && data.position > 0) state('playing');
          else if (data.isPaused && status !== 'loading' && status !== 'ended') state('paused');
        });
      });
    } catch {
      if (request === current) playDemo(true);
    }
  }

  function pause() {
    if (status === 'loading') return close();
    if (status !== 'playing') return;
    if (song) controller?.pause();
    else audio.pause();
    state('paused');
  }

  deck.onclick = toggle.onclick = () => {
    if (status === 'idle' || status === 'ended') return shuffle();
    if (status !== 'paused') return pause();
    if (controller) return playSpotify(controller);
    if (audio.error) return playDemo();
    audio.play().catch(() => expand(true));
  };
  audio.onplaying = () => { if (!song && !island.hidden) state('playing'); };
  audio.onpause = () => { if (!song && !island.hidden && !audio.ended) state('paused'); };
  audio.onended = () => state('ended', 'Shuffle for another song');
  audio.ontimeupdate = () => { if (!song && audio.duration) progress(audio.currentTime / audio.duration); };
  details.onclick = () => expand(!island.classList.contains('expanded'));
  demo.onclick = () => playDemo();
  find('.shuffle').onclick = shuffle;
  find('.dismiss').onclick = () => { close(); deck.focus({preventScroll: true}); };
  island.onkeydown = event => {
    if (event.key !== 'Escape') return;
    if (island.classList.contains('expanded')) { expand(false); details.focus(); }
    else { close(); deck.focus({preventScroll: true}); }
  };
  document.addEventListener('playlist:open', pause);
  document.addEventListener('astro:before-swap', () => {
    sizing.disconnect();
    document.removeEventListener('playlist:open', pause);
    close();
  }, {once: true});
}
