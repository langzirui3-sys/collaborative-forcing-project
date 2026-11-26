const host = document.querySelector('[data-comparison]');
const $ = selector => host.querySelector(selector);
const labels = { draft: 'Draft only', target: 'Target only', sdvg: 'SDVG', ours: 'Ours' };

host.innerHTML = `
  <section class="comparison" id="comparison" aria-label="Synchronized video comparison">
    <h3 class="sr" id="scene-picker-label">Choose a scene</h3>
    <div class="scene-rail" id="scene-rail" role="group" aria-labelledby="scene-picker-label"></div>
    <div class="comparison-tools">
      <div class="selects">
        <label>Draft backend
          <select id="backend">
            <option value="self-forcing">Self-Forcing 1.3B</option>
            <option value="rolling">Rolling Forcing 1.3B</option>
            <option value="longlive">LongLive 1.3B</option>
          </select>
        </label>
        <label>Scene<select id="scene"></select></label>
      </div>
      <fieldset>
        <legend class="sr">Compare methods</legend>
        <div class="segmented">
          <button type="button" id="all-view" aria-pressed="true">All methods</button>
          <button type="button" id="focus-view" aria-pressed="false">Draft vs. Ours</button>
        </div>
      </fieldset>
    </div>
    <div class="clip-info">
      <div>
        <p class="clip-meta" id="clip-meta"></p>
        <h3 id="clip-title">Video comparison</h3>
      </div>
      <button type="button" class="icon-button fullscreen" id="fullscreen" aria-label="Expand comparison to fullscreen" title="Fullscreen">
        <span class="corners" aria-hidden="true"></span>
      </button>
    </div>
    <p class="prompt" id="clip-prompt"></p>
    <div class="video-grid" id="video-grid"></div>
    <div class="playback">
      <button type="button" class="play-button" id="play" disabled>
        <span class="play-glyph" aria-hidden="true"></span><span id="play-label">Play all</span>
      </button>
      <button type="button" class="icon-button" id="restart" aria-label="Restart all videos" title="Restart" disabled>↺</button>
      <input type="range" id="seek" aria-label="Shared playback position" min="0" max="1" step="0.0416667" value="0" disabled>
      <output id="time" for="seek">0:00 / 0:00</output>
      <label class="rate-label"><span class="sr">Playback speed</span><select id="rate"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>
    </div>
    <div class="jump-line">
      <span>Jump to time</span><div class="demo-stills" id="demo-stills" aria-label="Jump to a comparison frame"></div>
      <a class="text-link" id="demo-permalink" href="demo.html" hidden>Open dedicated demo</a>
    </div>
    <p class="play-status" id="status" role="status" aria-live="polite">Loading video comparisons…</p>
  </section>
  <details class="frame-details" id="frame-details">
    <summary>Inspect matched Draft and Ours frames</summary>
    <div class="frame-grid" id="frame-grid"></div>
  </details>
  <div class="demo-notes">
    <div><h3>What to compare</h3><p id="observation"></p></div>
    <details class="source-details">
      <summary>Clip details and original files</summary>
      <p id="source-note"></p><ul id="source-list"></ul>
      <p>These are selected development clips. Native Draft generates its own first block. The same seed can produce different initial latents. Playback uses recorded outputs.</p>
    </details>
  </div>
`;

let cases = [], active, videos = [], listeners, generation = 0, playRequest = 0;
let playing = false, raf = 0, loading = false, pendingSeek = null;
const sceneButtons = new Map();
const format = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const limit = () => Math.min(active?.duration_seconds ?? Infinity, ...videos.map(video => Number.isFinite(video.duration) ? video.duration : Infinity));

function status(message) {
  $('#status').textContent = message;
}

function setPlayButton(on) {
  $('#play').dataset.playing = String(on);
  $('#play-label').textContent = on ? 'Pause all' : 'Play all';
}

function update() {
  const duration = limit();
  const time = videos[0]?.currentTime || 0;
  if (!Number.isFinite(duration)) return;
  const timeline = $('#seek');
  timeline.max = duration;
  timeline.value = Math.min(time, duration);
  timeline.style.setProperty('--progress', `${time / duration * 100}%`);
  $('#time').textContent = `${format(time)} / ${format(duration)}`;
}

function pause(message) {
  playRequest++;
  playing = false;
  videos.forEach(video => video.pause());
  cancelAnimationFrame(raf);
  setPlayButton(false);
  if (message) status(message);
  update();
}

function tick() {
  if (!playing) return;
  const time = videos[0].currentTime;
  if (time >= limit() - 0.04) {
    pause('End of clip. Restart to watch again.');
    return;
  }
  for (const video of videos.slice(1)) {
    if (!video.seeking && Math.abs(video.currentTime - time) > 0.1) video.currentTime = time;
  }
  update();
  raf = requestAnimationFrame(tick);
}

async function play() {
  if (!videos.length || loading || pendingSeek !== null) return;
  const currentGeneration = generation;
  const request = ++playRequest;
  const currentVideos = [...videos];
  const time = videos[0].currentTime >= limit() - 0.08 ? 0 : videos[0].currentTime;
  for (const video of currentVideos) {
    if (Math.abs(video.currentTime - time) > 0.04) video.currentTime = time;
  }
  playing = true;
  setPlayButton(true);
  status('Starting synchronized playback…');
  const outcomes = await Promise.allSettled(currentVideos.map(video => video.play()));
  if (generation !== currentGeneration) {
    currentVideos.forEach(video => video.pause());
    return;
  }
  if (request !== playRequest) return;
  if (outcomes.some(result => result.status === 'rejected')) {
    pause('Playback could not start. Press Play all to retry.');
    return;
  }
  status('Playing the methods together.');
  cancelAnimationFrame(raf);
  tick();
}

function finishSeek() {
  if (pendingSeek === null || videos.some(video =>
    video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
      || Math.abs(video.currentTime - pendingSeek) > 0.06)) return;
  status('Paused at ' + pendingSeek.toFixed(2) + ' s.');
  pendingSeek = null;
  $('#play').disabled = false;
}

function seek(time) {
  pause();
  const destination = Math.max(0, Math.min(time, limit()));
  pendingSeek = destination;
  $('#play').disabled = true;
  status('Buffering all methods at ' + destination.toFixed(2) + ' s…');
  for (const video of videos) {
    video.preload = 'auto';
    video.currentTime = destination;
  }
  update();
  finishSeek();
}

function setAvailable(available) {
  for (const control of host.querySelectorAll('#play, #restart, #seek, #demo-stills button')) {
    control.disabled = !available;
  }
}

function ready() {
  if (!loading || !videos.length || !videos.every(video => video.readyState >= HTMLMediaElement.HAVE_METADATA)) return;
  loading = false;
  setAvailable(true);
  update();
  status(videos.length === 4 ? 'Ready for synchronized playback.' : `Ready. This scene has ${videos.length} recorded methods.`);
}

function renderFrames() {
  if (!active || !$('#frame-details').open) return;
  const frames = active.stills.map(still => {
    const pair = document.createElement('figure');
    const time = document.createElement('figcaption');
    time.textContent = still.seconds.toFixed(2) + ' s';
    pair.append(time);
    for (const method of ['draft', 'ours']) {
      const link = document.createElement('a');
      const image = document.createElement('img');
      const label = document.createElement('span');
      link.href = still[method];
      image.src = still[method];
      image.alt = [labels[method], active.scene, time.textContent].join(' · ');
      image.loading = 'lazy';
      image.width = active.width;
      image.height = active.height;
      label.textContent = labels[method];
      link.append(image, label);
      pair.append(link);
    }
    return pair;
  });
  $('#frame-grid').replaceChildren(...frames);
}

function loadCase(id) {
  const item = cases.find(candidate => candidate.id === id);
  if (!item) return;
  pause();
  generation++;
  listeners?.abort();
  listeners = new AbortController();
  for (const video of videos) {
    video.removeAttribute('src');
    video.load();
  }
  active = item;
  videos = [];
  loading = true;
  pendingSeek = null;
  $('#clip-title').textContent = item.scene;
  $('#clip-meta').textContent = `${item.backend_label} · ${item.nominal_seconds} s · ${item.fps} fps`;
  $('#clip-prompt').textContent = `“${item.prompt}”`;
  $('#observation').textContent = item.observation;
  $('#source-note').textContent = `Seed ${item.seed}. ${item.frame_count} frames per method at ${item.width} × ${item.height}. Original MP4s verified by SHA256.`;
  $('#video-grid').replaceChildren();
  $('#source-list').replaceChildren();
  for (const [scene, button] of sceneButtons) button.setAttribute('aria-pressed', String(scene === id));
  if ('linkDemo' in host.dataset) {
    $('#demo-permalink').href = `demo.html?case=${encodeURIComponent(id)}`;
    $('#demo-permalink').hidden = false;
  }

  for (const [method, label] of Object.entries(labels)) {
    const file = item.methods[method];
    if (!file) continue;
    const card = document.createElement('article');
    card.className = `video-card ${method}`;
    const heading = document.createElement('div');
    heading.className = 'video-label';
    heading.textContent = label;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.poster = file.poster;
    video.playbackRate = Number($('#rate').value);
    video.setAttribute('aria-label', `${label} · ${item.scene}`);
    const signal = listeners.signal;
    video.addEventListener('loadedmetadata', ready, { signal });
    video.addEventListener('seeked', finishSeek, { signal });
    video.addEventListener('loadeddata', finishSeek, { signal });
    video.addEventListener('error', () => {
      loading = true;
      pendingSeek = null;
      pause('A playback file could not load. Select the scene again to retry.');
      setAvailable(false);
    }, { signal });
    video.addEventListener('waiting', () => {
      if (playing) status('Buffering video data…');
    }, { signal });
    video.addEventListener('playing', () => {
      if (playing) status('Playing the methods together.');
    }, { signal });
    video.addEventListener('ended', () => pause('End of clip. Restart to watch again.'), { signal });
    card.append(video, heading);
    $('#video-grid').append(card);
    videos.push(video);
    video.src = file.playback || file.path;

    const entry = document.createElement('li');
    const link = document.createElement('a');
    const hash = document.createElement('code');
    link.href = file.path;
    link.textContent = `${label} MP4`;
    hash.textContent = file.sha256;
    entry.append(link, hash);
    $('#source-list').append(entry);
  }

  const grid = $('#video-grid');
  grid.dataset.count = String(videos.length);
  const onlyPair = videos.length === 2;
  $('#all-view').disabled = $('#focus-view').disabled = onlyPair;
  grid.classList.toggle('focus', onlyPair || $('#focus-view').getAttribute('aria-pressed') === 'true');
  $('#demo-stills').replaceChildren(...item.stills.map(still => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'still-time';
    button.textContent = `${still.seconds.toFixed(2)} s`;
    button.addEventListener('click', () => seek(still.seconds));
    return button;
  }));
  setAvailable(false);
  update();
  status('Loading synchronized video streams…');
  renderFrames();
}

function populateScenes(preferred) {
  const subset = cases.filter(item => item.backend === $('#backend').value);
  $('#scene').replaceChildren(...subset.map(item => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = `${item.scene} · ${item.nominal_seconds} s`;
    return option;
  }));
  const next = subset.find(item => item.id === preferred) || subset[0];
  if (next) {
    $('#scene').value = next.id;
    loadCase(next.id);
  }
}

function chooseCase(item) {
  $('#backend').value = item.backend;
  populateScenes(item.id);
}

function renderScenes() {
  for (const item of cases) {
    const button = document.createElement('button');
    const poster = document.createElement('img');
    const title = document.createElement('span');
    button.type = 'button';
    button.className = 'scene-tile';
    button.setAttribute('aria-pressed', 'false');
    poster.src = item.methods.ours.poster;
    poster.alt = '';
    poster.loading = 'lazy';
    poster.width = 832;
    poster.height = 480;
    title.textContent = item.scene;
    button.append(poster, title);
    button.addEventListener('click', () => chooseCase(item));
    $('#scene-rail').append(button);
    sceneButtons.set(item.id, button);
  }
}

$('#play').addEventListener('click', () => playing ? pause('Paused.') : play());
$('#restart').addEventListener('click', () => seek(0));
$('#seek').addEventListener('input', event => seek(Number(event.target.value)));
$('#rate').addEventListener('change', event => videos.forEach(video => { video.playbackRate = Number(event.target.value); }));
$('#backend').addEventListener('change', () => populateScenes());
$('#scene').addEventListener('change', event => loadCase(event.target.value));
$('#frame-details').addEventListener('toggle', renderFrames);
for (const [button, focused] of [[$('#all-view'), false], [$('#focus-view'), true]]) {
  button.addEventListener('click', () => {
    $('#video-grid').classList.toggle('focus', focused);
    $('#all-view').setAttribute('aria-pressed', String(!focused));
    $('#focus-view').setAttribute('aria-pressed', String(focused));
  });
}

$('#fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($('#comparison').requestFullscreen) await $('#comparison').requestFullscreen();
    else status('This browser does not support fullscreen comparison.');
  } catch {
    status('Fullscreen could not open.');
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) pause('Paused while the tab was hidden.');
});
window.addEventListener('pagehide', () => pause());

try {
  const response = await fetch('demo-data.json');
  if (!response.ok) throw new Error('Missing video catalog');
  cases = (await response.json()).cases;
  if (!cases.length) throw new Error('Empty video catalog');
  renderScenes();
  const requested = new URLSearchParams(location.search).get('case');
  const chosen = cases.find(item => item.id === requested)
    || cases.find(item => item.id === host.dataset.defaultCase)
    || cases[0];
  chooseCase(chosen);
} catch {
  status('The video catalog could not load. Open the hosted page or serve the preview over HTTP.');
}
