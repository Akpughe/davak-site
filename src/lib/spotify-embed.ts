type Playback = { isPaused: boolean; isBuffering: boolean; duration: number; position: number; playingURI: string };
export interface Controller {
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
export function getSpotify() {
  if (sdk) return sdk;
  sdk = new Promise<SpotifyAPI>((resolve, reject) => {
    const script = document.createElement('script');
    const global = window as Window & {onSpotifyIframeApiReady?: (api: SpotifyAPI) => void};
    const deadline = window.setTimeout(fail, 8000);
    function fail() {
      clearTimeout(deadline);
      script.remove();
      sdk = undefined;
      reject(new Error('Spotify unavailable'));
    }
    global.onSpotifyIframeApiReady = api => {
      clearTimeout(deadline);
      resolve(api);
    };
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.onerror = fail;
    document.head.append(script);
  });
  return sdk;
}
