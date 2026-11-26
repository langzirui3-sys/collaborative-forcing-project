const $ = selector => document.querySelector(selector);
const labels = { draft: 'Draft only', target: 'Target only', sdvg: 'SDVG', ours: 'Ours' };
let cases = [], active, videos = [], listeners, generation = 0, playing = false, raf = 0, loading = false;
const format = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const limit = () => Math.min(active?.duration_seconds ?? Infinity, ...videos.map(v => Number.isFinite(v.duration) ? v.duration : Infinity));
function status(message) { $('#status').textContent = message; }
function update() {
  const duration = limit(), time = videos[0]?.currentTime || 0;
  if (Number.isFinite(duration)) {
    $('#seek').max = duration;
    $('#seek').value = Math.min(time, duration);
    $('#time').textContent = `${format(time)} / ${format(duration)}`;
  }
}
function pause(message) {
  playing = false; videos.forEach(v => v.pause()); cancelAnimationFrame(raf);
  $('#play').textContent = 'Play all';
  if (message) status(message);
  update();
}
function tick() {
  if (!playing) return;
  const time = videos[0].currentTime, duration = limit();
  if (time >= duration - 0.04) { pause('End of clip. Restart to watch again.'); return; }
  for (const v of videos.slice(1)) if (!v.seeking && Math.abs(v.currentTime - time) > 0.14) v.currentTime = time;
  update(); raf = requestAnimationFrame(tick);
}
async function play() {
  if (!videos.length || loading) return;
  const currentGeneration = generation;
  if (videos[0].currentTime >= limit() - 0.08) videos.forEach(v => { v.currentTime = 0; });
  const currentVideos = [...videos], time = currentVideos[0].currentTime;
  currentVideos.forEach(v => { if (Math.abs(v.currentTime - time) > 0.04) v.currentTime = time; });
  playing = true; $('#play').textContent = 'Pause all'; status('Starting synchronized playback…');
  const outcomes = await Promise.allSettled(currentVideos.map(v => v.play()));
  if (generation !== currentGeneration) { currentVideos.forEach(v => v.pause()); return; }
  if (outcomes.some(x => x.status === 'rejected')) { pause('Playback could not start. Press Play all to retry.'); return; }
  if (!playing) { currentVideos.forEach(v => v.pause()); return; }
  status('Playing the methods together.'); cancelAnimationFrame(raf); tick();
}
function seek(time) {
  pause(); videos.forEach(v => { v.currentTime = Math.max(0, Math.min(time, limit())); }); update();
  status('Paused at the selected time. Press Play all to continue.');
}
function ready() {
  if (!loading || !videos.every(v => v.readyState >= HTMLMediaElement.HAVE_METADATA)) return;
  loading = false; $('#play').disabled = false; $('#restart').disabled = false; $('#seek').disabled = false;
  $('#demo-stills').querySelectorAll('button').forEach(button => { button.disabled = false; });
  update(); status('Ready. Press Play all to compare the complete videos.');
}
function loadCase(id) {
  const item = cases.find(c => c.id === id); if (!item) return;
  pause(); generation++; listeners?.abort(); listeners = new AbortController();
  const oldVideos = [...videos]; oldVideos.forEach(v => { v.removeAttribute('src'); v.load(); });
  active = item; videos = []; loading = true;
  $('#play').disabled = true; $('#restart').disabled = true; $('#seek').disabled = true;
  $('#clip-title').textContent = item.scene;
  $('#clip-meta').textContent = `${item.backend_label} + Krea Realtime 14B · ${item.duration_seconds.toFixed(3)} s · 24 fps`;
  $('#clip-prompt').textContent = `“${item.prompt}”`;
  $('#observation').textContent = item.observation;
  $('#source-note').textContent = `Seed ${item.seed}. ${item.frame_count} original frames per method, ${item.width} × ${item.height}. ${item.scope}`;
  $('#video-grid').replaceChildren(); $('#source-list').replaceChildren();
  for (const method of ['draft', 'target', 'sdvg', 'ours']) {
    const file = item.methods[method];
    if (!file) continue;
    const card = document.createElement('article'); card.className = `video-card ${method}`;
    const heading = document.createElement('div'); heading.className = 'video-label'; heading.textContent = labels[method];
    const sub = document.createElement('span'); sub.textContent = method === 'target' ? 'Krea Realtime 14B' : method === 'ours' ? 'Collaborative Forcing' : item.backend_label;
    heading.append(sub);
    const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'metadata';
    video.src = file.playback || file.path; video.poster = file.poster; video.playbackRate = Number($('#rate').value);
    video.setAttribute('aria-label', `${labels[method]} · ${item.scene}`);
    card.append(heading, video); $('#video-grid').append(card); videos.push(video);
    video.addEventListener('loadedmetadata', ready, { signal: listeners.signal });
    video.addEventListener('error', () => { loading = true; pause('A playback file could not load. Select the scene again to retry.');
      for (const control of document.querySelectorAll('#play, #restart, #seek, #demo-stills button')) control.disabled = true; }, { signal: listeners.signal });
    video.addEventListener('waiting', () => { if (playing) status('Buffering video data…'); }, { signal: listeners.signal });
    video.addEventListener('playing', () => { if (playing) status('Playing the methods together.'); }, { signal: listeners.signal });
    video.addEventListener('ended', () => pause('End of clip. Restart to watch again.'), { signal: listeners.signal });
    const li = document.createElement('li'), a = document.createElement('a'), code = document.createElement('code');
    a.href = file.path; a.textContent = `${labels[method]}: open original MP4`;
    code.textContent = `SHA256 ${file.sha256}`; li.append(a, document.createElement('br'), code); $('#source-list').append(li);
  }
  const allButton = $('#all-view'), focusButton = $('#focus-view');
  const onlyPair = videos.length === 2;
  allButton.disabled = focusButton.disabled = onlyPair;
  $('#video-grid').classList.toggle('focus', onlyPair || focusButton.getAttribute('aria-pressed') === 'true');
  $('#demo-stills').replaceChildren(...item.stills.map(still => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'still-time';
    button.disabled = loading;
    button.textContent = `${still.seconds.toFixed(2)} s`;
    button.addEventListener('click', () => seek(still.seconds));
    return button;
  }));
  $('#time').textContent = `0:00 / ${format(item.duration_seconds)}`; $('#seek').value = 0;
  status('Loading the original videos…');
}
function populateScenes(preferred) {
  const subset = cases.filter(c => c.backend === $('#backend').value);
  $('#scene').replaceChildren(...subset.map(c => { const o = document.createElement('option'); o.value = c.id; o.textContent = `${c.scene} · ${c.nominal_seconds} s`; return o; }));
  const next = subset.find(c => c.id === preferred) || subset[0];
  if (next) { $('#scene').value = next.id; loadCase(next.id); }
}
$('#play').addEventListener('click', () => playing ? pause('Paused.') : play());
$('#restart').addEventListener('click', () => seek(0));
$('#seek').addEventListener('input', event => seek(Number(event.target.value)));
$('#rate').addEventListener('change', event => videos.forEach(v => { v.playbackRate = Number(event.target.value); }));
$('#backend').addEventListener('change', () => populateScenes());
$('#scene').addEventListener('change', event => loadCase(event.target.value));
for (const [button, focused] of [[$('#all-view'), false], [$('#focus-view'), true]]) button.addEventListener('click', () => {
  $('#video-grid').classList.toggle('focus', focused);
  $('#all-view').setAttribute('aria-pressed', String(!focused)); $('#focus-view').setAttribute('aria-pressed', String(focused));
});
$('#fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($('#comparison').requestFullscreen) await $('#comparison').requestFullscreen();
    else status('Fullscreen is unavailable in this browser. Use the browser zoom controls instead.');
  } catch { status('Fullscreen could not open. Playback controls are still available.'); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause('Paused while this tab was hidden.'); });
window.addEventListener('pagehide', () => pause());
try {
  const response = await fetch('demo-data.json'); if (!response.ok) throw new Error('catalog');
  cases = (await response.json()).cases;
  const requested = new URLSearchParams(location.search).get('case'); const chosen = cases.find(c => c.id === requested);
  if (chosen) $('#backend').value = chosen.backend;
  populateScenes(requested);
} catch { status('The clip catalog could not load. Serve the complete demo folder with a local HTTP server or open the hosted site.'); }
