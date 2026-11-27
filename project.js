const components = {
  rankpulse: {
    title: 'Use the Draft’s own signal.',
    copy: 'RankPulse reads relative drops in Draft feature eRank and uses them to assign future chunks to Target within a fixed budget. The current Draft chunk is kept.',
    detail: 'The routing readout uses layer-15 features on the first denoising step.',
    visual: 'Draft eRank schedules a future Target burst',
  },
  statebridge: {
    title: 'Keep the accepted history.',
    copy: 'After the Target burst, StateBridge retains valid Draft KV and incorporates the missing committed Target latents so Draft can continue from the emitted video.',
    detail: 'Each backend keeps its native cache semantics. A changed or missing prefix is replayed when correctness requires it.',
    visual: 'Draft reuses its valid prefix and fills the accepted Target blocks',
  },
  fusestep: {
    title: 'Fuse the resumed forward.',
    copy: 'FuseStep combines prefill of missing Target history with the first resumed Draft denoising step in a single block-causal forward.',
    detail: 'In a fixed-prefix H800 experiment, fusion saves 42.66 ms per handoff. The reported H200 end-to-end comparison also includes prefix-cache reuse.',
    visual: 'The first resumed Draft step includes the missing-history prefill',
  },
};

const tabs = [...document.querySelectorAll('[role="tab"]')];
const panel = document.querySelector('#method-panel');
function select(tab) {
  for (const item of tabs) {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  }
  const key = tab.dataset.component;
  const content = components[key];
  panel.setAttribute('aria-labelledby', tab.id);
  panel.dataset.step = key;
  document.querySelector('#component-title').textContent = content.title;
  document.querySelector('#component-copy').textContent = content.copy;
  document.querySelector('#component-detail').textContent = content.detail;
  document.querySelector('#component-visual-label').textContent = content.visual;
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else if (['ArrowRight', 'ArrowDown'].includes(event.key)) next = (index + 1) % tabs.length;
    else if (['ArrowLeft', 'ArrowUp'].includes(event.key)) next = (index + tabs.length - 1) % tabs.length;
    else return;
    event.preventDefault();
    select(tabs[next]);
    tabs[next].focus();
  });
});

const scenes = [
  { id: 'M4', title: 'Snowy canyon', model: 'Rolling Forcing', focus: 50, end: 7 },
  { id: 'M6', title: 'Rabbit in a tulip garden', model: 'LongLive', focus: 60, end: 7 },
  { id: 'self-forcing-050', title: 'Eiffel Tower at night', model: 'Self-Forcing', focus: 52, end: 4 },
  { id: 'rolling-033', title: 'Running horses', model: 'Rolling Forcing', focus: 48, end: 7 },
  { id: 'M5', title: 'Giraffe on the savanna', model: 'LongLive', focus: 54, end: 7 },
];
const firstSecond = 1;
const film = document.querySelector('#hero-video');
const poster = document.querySelector('#hero-poster');
const credit = document.querySelector('#hero-credit');
const filmToggle = document.querySelector('#hero-toggle');
const nextScene = document.querySelector('#hero-next');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const supportsVisibility = 'IntersectionObserver' in window;
let filmVisible = !supportsVisibility;
let filmRequested = !motion.matches && !navigator.connection?.saveData;
let sceneIndex = 0;
let changingScene = false;

function refreshFilm() {
  filmToggle.dataset.playing = String(filmRequested);
  filmToggle.setAttribute('aria-label', filmRequested ? 'Pause background video' : 'Play background video');
  if (filmRequested && filmVisible && !document.hidden && !changingScene) {
    if (!film.hasAttribute('src')) film.src = 'playback/' + scenes[sceneIndex].id + '-ours.mp4';
    film.play().catch(error => {
      if (error.name === 'NotAllowedError') {
        filmRequested = false;
        refreshFilm();
      }
    });
  } else {
    film.pause();
  }
}

async function advanceScene() {
  if (changingScene) return;
  changingScene = true;
  nextScene.disabled = true;
  const nextIndex = (sceneIndex + 1) % scenes.length;
  const scene = scenes[nextIndex];
  const nextPoster = new Image();
  nextPoster.src = 'assets/' + scene.id + '-ours-f24.webp';
  try {
    // Reveal the next scene's first frame underneath the outgoing video.
    await nextPoster.decode();
    poster.src = nextPoster.src;
    poster.style.objectPosition = scene.focus + '% center';
    film.dataset.visible = 'false';
    await Promise.allSettled((film.getAnimations?.() ?? []).map(animation => animation.finished));
    film.pause();
    film.removeAttribute('src');
    film.load();
    film.style.objectPosition = poster.style.objectPosition;
    sceneIndex = nextIndex;
    credit.href = 'demo.html?case=' + scene.id;
    credit.querySelector('strong').textContent = scene.title;
    credit.querySelector('span').textContent = scene.model + ' · Collaborative Forcing';
  } catch {
    filmRequested = false;
  } finally {
    changingScene = false;
    nextScene.disabled = false;
    refreshFilm();
  }
}

function updateCoverFrame() {
  if (changingScene || film.seeking || film.currentTime < firstSecond || film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
  film.dataset.visible = 'true';
  if (!film.paused && film.currentTime >= scenes[sceneIndex].end) void advanceScene();
}

film.addEventListener('loadedmetadata', () => { film.currentTime = firstSecond; });
for (const event of ['loadeddata', 'seeked', 'timeupdate']) {
  film.addEventListener(event, updateCoverFrame);
}
film.addEventListener('error', () => {
  film.dataset.visible = 'false';
  filmRequested = false;
  refreshFilm();
});

filmToggle.hidden = false;
nextScene.hidden = false;
nextScene.addEventListener('click', advanceScene);
filmToggle.addEventListener('click', () => {
  filmRequested = !filmRequested;
  if (filmRequested && film.error) film.load();
  refreshFilm();
});
motion.addEventListener('change', event => {
  filmRequested = !event.matches && !navigator.connection?.saveData;
  refreshFilm();
});
document.addEventListener('visibilitychange', refreshFilm);

if (supportsVisibility) {
  const observer = new IntersectionObserver(([entry]) => {
    filmVisible = entry.isIntersecting;
    refreshFilm();
  }, { threshold: 0.18 });
  observer.observe(poster);
} else {
  refreshFilm();
}
