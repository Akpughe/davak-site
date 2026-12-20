import { getSpotify, type Controller } from './spotify-embed';

export function setupPlaylistPlayer() {
  const panel = document.querySelector<HTMLElement>('#playlist-player')!;
  const mount = panel.querySelector<HTMLElement>('.embed')!;
  const link = panel.querySelector('a')!;
  const [tracks, dismiss] = panel.querySelectorAll('button');
  const message = panel.querySelector('p')!;
  let controller: Controller | undefined;
  let timeout: number;
  let request = 0;

  function expand(show: boolean) {
    tracks.setAttribute('aria-expanded', String(show));
    tracks.title = show ? 'Hide tracks' : 'Show tracks';
    tracks.setAttribute('aria-label', tracks.title);
  }

  function close() {
    request++;
    clearTimeout(timeout);
    controller?.destroy();
    controller = undefined;
    mount.replaceChildren();
    panel.hidden = true;
    expand(false);
  }

  tracks.onclick = () => expand(tracks.getAttribute('aria-expanded') !== 'true');
  dismiss.onclick = close;
  panel.onkeydown = event => { if (event.key === 'Escape') close(); };
  document.addEventListener('turntable:play', close);
  document.addEventListener('playlist:open', close);
  document.addEventListener('astro:before-swap', () => {
    close();
    document.removeEventListener('turntable:play', close);
    document.removeEventListener('playlist:open', close);
  }, {once: true});

  return async function play(id: string, title: string) {
    close();
    document.dispatchEvent(new Event('spotlight:play'));
    document.querySelectorAll('main audio').forEach(audio => {
      if (audio instanceof HTMLAudioElement) audio.pause();
    });
    const current = request;
    link.href = 'https://open.spotify.com/playlist/' + id;
    panel.hidden = false;
    message.textContent = 'Loading ' + title + '…';
    function fallback() {
      if (current !== request) return;
      clearTimeout(timeout);
      request++;
      controller?.destroy();
      controller = undefined;
      const iframe = document.createElement('iframe');
      iframe.src = 'https://open.spotify.com/embed/playlist/' + id;
      iframe.allow = 'autoplay; encrypted-media; fullscreen';
      iframe.title = title + ' on Spotify';
      mount.replaceChildren(iframe);
      message.textContent = 'Press play above or open the playlist in Spotify.';
    }
    timeout = window.setTimeout(fallback, 10000);
    try {
      const api = await getSpotify();
      if (request !== current) return;
      const node = document.createElement('div');
      mount.replaceChildren(node);
      api.createController(node, {uri: 'spotify:playlist:' + id, width: mount.clientWidth, height: 352}, player => {
        if (request !== current) return player.destroy();
        controller = player;
        player.addListener('ready', () => {
          if (request !== current) return;
          clearTimeout(timeout);
          message.textContent = '';
          player.resume();
        });
      });
    } catch {
      fallback();
    }
  };
}
