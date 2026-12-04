import { tracks } from './audio-textes.mjs';
import { recordings } from './audio-reperes.mjs';

function clock(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export function mountAudio(container, toggle) {
  const playback = container.querySelector('[data-playback]');
  const transcript = container.querySelector('ol');
  const status = container.querySelector('[data-voice-status]');
  const time = container.querySelector('[data-audio-time]');
  let key = '', audio = null;

  function update() {
    if (!audio) return;
    const active = !audio.paused && !audio.ended && !audio.error;
    const at = audio.currentTime;
    const { starts, seconds } = recordings[key];
    const label = audio.error ? 'Réessayer' : active ? 'Pause' : audio.ended ? 'Réécouter' : at > 0 ? 'Reprendre' : 'Écouter';
    if (playback.textContent !== label) playback.textContent = label;
    const duration = Number.isFinite(audio.duration) ? audio.duration : seconds;
    const timestamp = clock(at) + ' / ' + clock(duration);
    if (time.textContent !== timestamp) time.textContent = timestamp;
    let paragraph = 0;
    while (paragraph + 1 < starts.length && starts[paragraph + 1] <= at) paragraph++;
    for (const [i, line] of Array.from(transcript.children).entries()) {
      line.classList.toggle('reading', active && i === paragraph);
    }
  }

  function failure() {
    status.textContent = 'La piste n’a pas pu être lue. Vous pouvez réessayer ou suivre la transcription.';
    update();
  }

  function pause() {
    audio?.pause();
    update();
  }

  function close() {
    pause();
    container.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', () => {
    if (!container.hidden) { close(); return; }
    container.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    container.querySelector('h2').focus({preventScroll: true});
  });
  playback.addEventListener('click', async () => {
    const current = audio;
    if (!current) return;
    if (!current.paused && !current.error) { pause(); return; }
    status.textContent = '';
    if (!current.hasAttribute('src') || current.error) {
      current.src = new URL('./assets/audio/' + key + '.mp3', import.meta.url).href;
    }
    if (current.ended) current.currentTime = 0;
    try {
      await current.play();
    } catch (error) {
      if (current === audio && error.name !== 'AbortError') failure();
    }
  });
  container.querySelector('[data-close-audio]').addEventListener('click', () => { close(); toggle.focus(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause);

  return {
    route(id, title) {
      if (key === id) return;
      close();
      if (audio) {
        const previous = audio;
        audio = null;
        previous.removeAttribute('src');
        previous.load();
        previous.remove();
      }
      key = id;
      const current = document.createElement('audio');
      current.preload = 'none';
      audio = current;
      container.append(current);
      for (const event of ['play', 'pause', 'timeupdate', 'seeked', 'ended', 'loadedmetadata']) {
        current.addEventListener(event, () => { if (current === audio) update(); });
      }
      current.addEventListener('error', () => { if (current === audio) failure(); });
      container.querySelector('h2').textContent = title;
      transcript.replaceChildren(...tracks[id].map(text => {
        const line = document.createElement('li');
        line.textContent = text;
        return line;
      }));
      status.textContent = '';
      update();
    },
    stop: pause
  };
}
