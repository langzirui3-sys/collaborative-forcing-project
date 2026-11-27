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

const film = document.querySelector('#hero-video');
const filmToggle = document.querySelector('#hero-toggle');
const loopStart = Number(film.dataset.loopStart);
const loopEnd = Number(film.dataset.loopEnd);
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const supportsVisibility = 'IntersectionObserver' in window;
let filmVisible = !supportsVisibility;
let filmRequested = !motion.matches && !navigator.connection?.saveData;

function refreshFilm() {
  if (filmRequested && filmVisible && !document.hidden) {
    film.play().catch(() => {});
  } else {
    film.pause();
  }
}

function updateCoverFrame() {
  if (film.currentTime >= loopEnd) {
    film.dataset.visible = 'false';
    film.currentTime = loopStart;
    return;
  }
  // Fade back to the poster (the first frame of the excerpt) before seeking.
  film.dataset.visible = String(!film.seeking && film.currentTime >= loopStart && film.currentTime < loopEnd - 1);
}

film.addEventListener('loadedmetadata', () => { film.currentTime = loopStart; });
for (const event of ['loadeddata', 'seeked', 'timeupdate']) {
  film.addEventListener(event, updateCoverFrame);
}
for (const event of ['play', 'pause', 'ended']) {
  film.addEventListener(event, () => {
    filmToggle.dataset.playing = String(!film.paused);
    filmToggle.setAttribute('aria-label', film.paused ? 'Play background video' : 'Pause background video');
  });
}

filmToggle.hidden = false;
filmToggle.addEventListener('click', () => {
  filmRequested = film.paused;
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
  observer.observe(film);
} else {
  refreshFilm();
}
