const content = {
  rankpulse: ["Use the Draft’s own signal.", "RankPulse observes changes in the effective rank of Draft features and assigns future chunks to Target within a fixed budget. The current Draft chunk is retained.", "Routing uses layer-15 features at the first denoising step, without decoding candidates for an external quality scorer."],
  statebridge: ["Keep the accepted history.", "When Target finishes a burst, StateBridge preserves valid Draft KV and incorporates the missing committed Target latents. Draft then resumes conditioned on the emitted video.", "Each backend keeps its native cache semantics. A changed or missing prefix is replayed when correctness requires it."],
  fusestep: ["Fuse the resumed forward.", "FuseStep combines prefill of the missing history with the first resumed Draft denoising step in one block-causal forward pass.", "The fixed-prefix H800 microbenchmark saves 42.66 ms. The separately reported H200 full-video reduction includes prefix reuse and fusion together."]
};
const tabs = [...document.querySelectorAll('[role="tab"]')];
function select(tab) {
  tabs.forEach(t => { t.setAttribute("aria-selected", String(t === tab)); t.tabIndex = t === tab ? 0 : -1; });
  const key = tab.dataset.component, [title, copy, detail] = content[key];
  document.querySelector('#method-panel').setAttribute('aria-labelledby', tab.id);
  document.querySelector('#component-label').textContent = key.toUpperCase();
  document.querySelector('#component-title').textContent = title;
  document.querySelector('#component-copy').textContent = copy;
  document.querySelector('#component-detail').textContent = detail;
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (i + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + tabs.length) % tabs.length;
    select(tabs[next]); tabs[next].focus();
  });
});

const gallery = document.querySelector('#gallery-cases');
try {
  const response = await fetch('demo-data.json');
  if (!response.ok) throw new Error('Gallery data unavailable');
  const { cases } = await response.json();
  for (const item of cases) {
    const card = document.createElement('article');
    card.className = 'gallery-case';
    const heading = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = item.scene;
    const meta = document.createElement('p');
    meta.textContent = `${item.backend_label} · ${item.nominal_seconds} s`;
    const link = document.createElement('a');
    link.className = 'text-link';
    link.href = `demo.html?case=${encodeURIComponent(item.id)}`;
    link.textContent = 'Watch synchronized videos';
    heading.append(title, meta, link);
    const note = document.createElement('p');
    note.className = 'gallery-note';
    note.textContent = item.observation;
    const strip = document.createElement('div');
    strip.className = 'gallery-strip';
    for (const still of item.stills) {
      const pair = document.createElement('figure');
      const time = document.createElement('figcaption');
      time.textContent = `${still.seconds.toFixed(2)} s`;
      pair.append(time);
      for (const [method, label] of [['draft', 'Draft'], ['ours', 'Ours']]) {
        const frameLink = document.createElement('a');
        frameLink.href = still[method];
        const photo = document.createElement('img');
        photo.src = still[method];
        photo.alt = `${label} · ${item.scene} · ${time.textContent}`;
        photo.width = item.width;
        photo.height = item.height;
        photo.loading = 'lazy';
        const caption = document.createElement('span');
        caption.textContent = label;
        frameLink.append(photo, caption);
        pair.append(frameLink);
      }
      strip.append(pair);
    }
    card.append(heading, note, strip);
    gallery.append(card);
  }
} catch {
  document.querySelector('#gallery-status').textContent = 'The comparison gallery could not load.';
}
