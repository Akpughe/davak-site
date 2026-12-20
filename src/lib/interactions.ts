const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const hover = matchMedia('(hover: hover) and (pointer: fine)');
let audio: AudioContext | undefined;
let enabled = false;
try { enabled = localStorage.getItem('interface-sounds') === 'on'; } catch {}

function tone(frequency: number, gain: number) {
  if (!enabled || !audio || audio.state !== 'running') return;
  const t = audio.currentTime;
  const voice = audio.createOscillator();
  const volume = audio.createGain();
  voice.frequency.setValueAtTime(frequency, t);
  voice.frequency.exponentialRampToValueAtTime(frequency * .74, t + .085);
  volume.gain.setValueAtTime(0, t);
  volume.gain.linearRampToValueAtTime(gain, t + .004);
  volume.gain.exponentialRampToValueAtTime(.0001, t + .11);
  voice.connect(volume).connect(audio.destination);
  voice.start(t);
  voice.stop(t + .12);
}

function syncSound() {
  const button = document.querySelector<HTMLButtonElement>('button.sound')!;
  button.setAttribute('aria-pressed', String(enabled));
  button.querySelector('span')!.textContent = enabled ? 'Sound on' : 'Sound off';
}

document.addEventListener('click', async event => {
  const button = (event.target as Element).closest('a,button,summary,[role=option]');
  if (!button) return;
  const toggle = button.matches('.sound');
  if (toggle) {
    enabled = !enabled;
    syncSound();
    try { localStorage.setItem('interface-sounds', enabled ? 'on' : 'off'); } catch {}
  }
  if (!enabled || !window.AudioContext || button.closest('.turntable')) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') await audio.resume();
  tone(toggle ? 880 : 560, .045);
});

let cursor: HTMLElement | null = null;
let tracedName: HTMLElement | null = null;
let lastX: number | undefined;
let settle: number;

function clearTrace() {
  tracedName?.classList.remove('tracing');
  tracedName = null;
}

function hidePointer() {
  clearTrace();
  document.documentElement.classList.remove('custom-pointer');
  cursor?.classList.remove('pressed');
  lastX = undefined;
}

function movePointer(event: PointerEvent) {
  const target = event.target as Element;
  if (!cursor || !hover.matches || !motion.matches || event.pointerType !== 'mouse'
      || target.closest('input,textarea,select,[contenteditable],iframe,dialog,audio,video,[role=slider]')
      || (event.buttons && !getSelection()?.isCollapsed)) {
    return hidePointer();
  }
  const {clientX: x, clientY: y} = event;
  const tilt = Math.max(-18, Math.min(18, (x - (lastX ?? x)) * 1.2));
  lastX = x;
  cursor.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  cursor.style.setProperty('--lean', tilt + 'deg');
  document.documentElement.classList.add('custom-pointer');
  clearTimeout(settle);
  settle = window.setTimeout(() => cursor?.style.removeProperty('--lean'), 100);

  const name = target.closest<HTMLElement>('.identity h1');
  if (!name || event.buttons) return clearTrace();
  tracedName = name;
  name.style.setProperty('--x', event.offsetX + 'px');
  name.style.setProperty('--y', event.offsetY + 'px');
  name.classList.add('tracing');
}

document.addEventListener('pointermove', movePointer);
document.addEventListener('pointerdown', event => {
  clearTrace();
  if (event.pointerType === 'mouse') cursor?.classList.add('pressed');
  else hidePointer();
});
document.addEventListener('pointerup', () => cursor?.classList.remove('pressed'));
document.addEventListener('pointerleave', hidePointer);
document.addEventListener('pointercancel', hidePointer);
document.addEventListener('astro:before-swap', hidePointer);
document.addEventListener('astro:after-swap', () => {
  // Chromium can reject audio sources while Astro parses the next page off-screen.
  document.querySelectorAll<HTMLAudioElement>('audio[src]').forEach(audio => {
    if (audio.error) audio.load();
  });
});
window.addEventListener('blur', hidePointer);
document.addEventListener('scroll', clearTrace, {passive: true});

let label: HTMLElement;
let lastHint: Element | null = null;
function clearHint() {
  lastHint = null;
  label?.classList.remove('visible');
}
document.addEventListener('pointermove', event => {
  if (!hover.matches || !motion.matches || event.pointerType === 'touch') return;
  const el = (event.target as Element).closest<HTMLElement>('[data-hint]');
  if (!el || !label || document.querySelector('dialog[open]')) return clearHint();
  if (lastHint !== el) {
    lastHint = el;
    label.textContent = el.dataset.hint!;
    label.classList.add('visible');
    tone(1050, .012);
  }
  const x = Math.min(event.clientX + 16, innerWidth - label.offsetWidth - 10);
  const y = event.clientY + 48 > innerHeight ? event.clientY - 40 : event.clientY + 14;
  label.style.translate = `${x}px ${y}px`;
});
document.addEventListener('scroll', clearHint, { passive: true });
document.addEventListener('pointerdown', clearHint);
document.addEventListener('pointerleave', clearHint);
window.addEventListener('blur', clearHint);
let reveals: IntersectionObserver;
document.addEventListener('astro:page-load', () => {
  syncSound();
  cursor = document.querySelector<HTMLElement>('.pointer');
  label = document.querySelector('.cursor-label')!;
  reveals?.disconnect();
  if (!motion.matches || !('IntersectionObserver' in window)) return;
  reveals = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('arrive');
      reveals.unobserve(entry.target);
    }
  });
  document.querySelectorAll('[data-reveal]').forEach(el => reveals.observe(el));
});
