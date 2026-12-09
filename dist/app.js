import { decide, decisionConfig } from './adapter.js';
import { objects, samples } from './demo-data.js';
import { voiceInput } from './voice.js';
import { showRequestDefinition, showInspection } from './request-inspector.js';

const paths = {
  brand: '<path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/>',
  route: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  see: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  react: '<circle cx="12" cy="12" r="9"/><path d="M8 14c2 4 6 4 8 0M9 10h.01M15 10h.01"/>',
  act: '<path d="M3 15h18v5H3zM6 17.5h.01m6 0h.01m6 0h.01M5 5h5v6H5zM15 11l3-6 3 6z"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2-13-4 16"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6"/>',
  play: '<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>'
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(element => {
  element.innerHTML = icon(element.dataset.icon);
});

const demos = {
  route: { name: 'Route', title: 'Smart Inbox', description: 'Type a customer message or choose a sample. Select <strong>Route message</strong> to send it to Sales, Support, or Billing.', field: 'Incoming message', placeholder: 'Type a customer message…', action: 'Route message', stage: 'Team inboxes', examples: ['Sales inquiry', 'Support issue', 'Billing question'] },
  see: { name: 'See', title: 'Fruit Inspector', description: 'Choose a sample photo, upload one, or describe the fruit. Select <strong>Inspect fruit</strong> to classify it as Fresh, Ripe, or Spoiled.', field: 'Fruit description (optional with a photo)', placeholder: 'Describe the fruit, or choose an image…', action: 'Inspect fruit', stage: 'Fruit preview', examples: ['Fresh sample', 'Ripe sample', 'Spoiled sample'] },
  react: { name: 'React', title: 'Expressive Companion', description: 'Type a message or choose a sample, then select <strong>Show reaction</strong>. To speak instead, select <strong>Use microphone</strong> and say a short phrase.', field: 'What would you like to say?', placeholder: 'Type something or use your microphone…', action: 'Show reaction', stage: 'Companion', examples: ['Good news', 'Hard day', 'Surprise'] },
  act: { name: 'Act', title: 'Smart Sorter', description: 'Choose a sample or type a rule such as “Put circles in bin A.” Select <strong>Sort objects</strong> to watch the shapes move into bins.', field: 'Sorting instruction', placeholder: 'For example, sort by color…', action: 'Sort objects', stage: 'Conveyor and destination bins', examples: ['By color', 'By shape', 'Assign bins'] }
};

const tabs = document.querySelector('#tabs');
const panel = document.querySelector('#demo');
const liveStatus = document.querySelector('#live-status');
const accessLink = document.querySelector('#access-link');
const walkthrough = document.querySelector('#walkthrough');
const walkthroughTitle = document.querySelector('#walkthrough-title');
const walkthroughInstruction = document.querySelector('#walkthrough-instruction');
const nextStep = document.querySelector('#walkthrough-next');
const exitWalkthrough = document.querySelector('#walkthrough-exit');
const guide = [
  { demo: 'route', example: 2, instruction: 'Select Route message and watch the Billing inbox receive the sample.' },
  { demo: 'see', fruit: 'banana', instruction: 'Select Inspect fruit to classify the sample banana photo.' },
  { demo: 'react', example: 0, instruction: 'Select Show reaction and watch the companion’s expression change.' },
  { demo: 'act', example: 2, instruction: 'Select Sort objects and watch the circles go to bin A and the other shapes go to bin B.' }
];
let guideStep = -1;
let activeDriver = null;
let driverModule;
let liveReady = false;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let closeDemo = () => {};

function setAccess(config) {
  liveReady = config?.liveAvailable === true;
  accessLink.hidden = !config?.accessCodeRequired;
  liveStatus.hidden = liveReady || Boolean(config?.accessCodeRequired);
  if (!liveReady && activeDriver) activeDriver.destroy();
  if (!liveReady && guideStep >= 0) finishGuide();
  walkthrough.hidden = !liveReady || Boolean(activeDriver) || guideStep < 0;
  if (liveReady && new URLSearchParams(location.search).get('walkthrough') === '1') {
    history.replaceState(null, '', location.pathname);
    startGuide();
  }
  setSubmitAvailability();
}

function setSubmitAvailability() {
  const submit = panel.querySelector('[type=submit]');
  if (submit) submit.disabled = !liveReady;
}

function prepareGuideStep(index) {
  guideStep = index;
  const step = guide[index];
  openDemo(step.demo);
  if (step.fruit) panel.querySelector(`[data-fruit="${step.fruit}"]`).click();
  else panel.querySelector('#message').value = samples[step.demo][step.example];
}

function showInlineStep(index) {
  walkthrough.hidden = false;
  prepareGuideStep(index);
  const step = guide[index];
  walkthroughTitle.textContent = `Step ${index + 1} of ${guide.length} · ${demos[step.demo].name}`;
  walkthroughInstruction.textContent = step.instruction;
  nextStep.textContent = index + 1 === guide.length ? 'Finish walkthrough' : `Next · ${demos[guide[index + 1].demo].name}`;
  exitWalkthrough.hidden = false;
  walkthroughTitle.focus({ preventScroll: true });
  walkthrough.scrollIntoView({ block: 'nearest' });
}

async function startGuide() {
  if (!liveReady || activeDriver || nextStep.disabled) return;
  nextStep.disabled = true;
  try {
    driverModule ??= import('./driver-tour.js').then(async module => {
      await module.loadDriverStyles();
      return module;
    });
    const { createDriverTour } = await driverModule;
    if (!liveReady) return;
    activeDriver = createDriverTour({
      steps: guide.map(step => ({ title: demos[step.demo].title, description: step.instruction })),
      target: () => panel.querySelector('.columns'),
      prepare: prepareGuideStep,
      onFinish: finishGuide,
      reducedMotion: reducedMotion.matches
    });
    prepareGuideStep(0);
    walkthrough.hidden = true;
    activeDriver.drive(0);
  } catch {
    driverModule = undefined;
    activeDriver?.destroy();
    activeDriver = null;
    if (liveReady) {
      walkthrough.hidden = false;
      showInlineStep(0);
    }
  } finally {
    nextStep.disabled = false;
  }
}

function finishGuide(completed = false) {
  activeDriver = null;
  guideStep = -1;
  walkthrough.hidden = true;
  if (liveReady) {
    if (completed) openDemo('route');
    tabs.querySelector('[aria-selected="true"]')?.focus();
  }
  else if (!accessLink.hidden) accessLink.focus();
}

nextStep.addEventListener('click', () => {
  if (guideStep < 0) return;
  if (guideStep + 1 === guide.length) finishGuide(true);
  else showInlineStep(guideStep + 1);
});
exitWalkthrough.addEventListener('click', () => finishGuide());

Object.entries(demos).forEach(([id, demo]) => {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'tab';
  tab.id = `tab-${id}`;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', 'demo');
  tab.innerHTML = `<span class="tab-icon">${icon(id)}</span><span>${demo.name}<small>${demo.title}</small></span>`;
  tab.addEventListener('click', () => {
    if (activeDriver) return;
    if (guideStep >= 0) showInlineStep(guide.findIndex(step => step.demo === id));
    else openDemo(id);
  });
  tabs.append(tab);
});

tabs.addEventListener('keydown', event => {
  const list = [...tabs.children];
  const index = list.indexOf(event.target);
  const next = { ArrowLeft: (index + 3) % 4, ArrowRight: (index + 1) % 4, Home: 0, End: 3 }[event.key];
  if (next === undefined || index < 0) return;
  event.preventDefault();
  list[next].click();
  list[next].focus();
});

function binMarkup(labels) {
  return `<div class="bins">${labels.map(label => `<div class="bin" data-bin="${label}"><strong>${label.length === 1 ? 'Bin ' : ''}${label}</strong><div class="bin-content"></div></div>`).join('')}</div>`;
}

const fruitNames = ['apple', 'banana', 'orange'];
const stageMarkup = {
  route: () => '<div class="tray">Incoming message</div>' + binMarkup(['Sales', 'Support', 'Billing']),
  see: () => '<div class="fruit-preview">Choose a sample or upload a fruit image.</div>',
  react: () => '<div class="face-wrap"></div>',
  act: () => '<div class="belt" aria-label="Conveyor objects"></div>' + binMarkup(['A', 'B', 'C'])
};

function openDemo(id) {
  closeDemo();
  showRequestDefinition(id);
  const demo = demos[id];
  let active = true;
  let stopListening;
  let selection = null;
  let pendingUpload = null;
  const routeTimers = new Set();
  const animations = new Set();
  closeDemo = () => {
    active = false;
    stopListening?.();
    animations.forEach(animation => animation.cancel());
    routeTimers.forEach(token => token.remove());
  };
  for (const tab of tabs.children) {
    const selected = tab.id === `tab-${id}`;
    tab.setAttribute('aria-selected', selected);
    tab.tabIndex = selected ? 0 : -1;
  }
  panel.setAttribute('aria-labelledby', `tab-${id}`);
  panel.innerHTML = `
    <header class="demo-head"><span class="section-icon">${icon(id)}</span><div><h2>${demo.title}</h2><p>${demo.description}</p></div></header>
    <div class="columns"><form>
      ${id === 'see' ? `<p class="field-label">Choose a photo</p><div class="fruit-options" role="group" aria-label="Fruit photos">${fruitNames.map(name => `<button type="button" class="sample-image" data-fruit="${name}" aria-pressed="false"><img src="./${name}.webp" alt="">${name[0].toUpperCase() + name.slice(1)}</button>`).join('')}<label class="upload">Upload image<input type="file" accept="image/png,image/jpeg,image/webp"></label></div>` : ''}
      <label class="field-label" for="message">${demo.field}</label>
      <textarea id="message" maxlength="1000" placeholder="${demo.placeholder}"></textarea>
      <div class="samples" aria-label="Sample text">${demo.examples.map((label, index) => `<button type="button" class="chip" data-example="${index}">${label}</button>`).join('')}</div>
      <div class="actions"><button class="primary" type="submit">${icon('play')}${demo.action}</button>
      ${id === 'react' ? `<button type="button" class="secondary mic">${icon('mic')} Use microphone</button>` : ''}
      ${id === 'see' ? '<button type="button" class="secondary clear-image" hidden>Remove image</button>' : ''}
</div>
    </form>
    <div class="stage"><h3 class="stage-title">${demo.stage}</h3>${stageMarkup[id]()}<p class="status" role="status"></p></div></div>`;
  setSubmitAvailability();
  const form = panel.querySelector('form');
  const input = form.querySelector('textarea');
  const stage = panel.querySelector('.stage');
  const status = stage.querySelector('.status');
  function announce(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }
  for (const chip of form.querySelectorAll('[data-example]')) {
    chip.addEventListener('click', () => { input.value = samples[id][chip.dataset.example]; input.focus(); });
  }
  const animate = async (element, frames, duration) => {
    if (reducedMotion.matches) return;
    const animation = element.animate(frames, { duration, easing: 'ease-in-out' });
    animations.add(animation);
    try { await animation.finished; } catch { /* Demo changed. */ }
    animations.delete(animation);
  };

  if (id === 'see') {
    const preview = stage.querySelector('.fruit-preview');
    const clear = form.querySelector('.clear-image');
    const upload = form.querySelector('input[type=file]');
    function showPhoto(photo) {
      selection = photo;
      clear.hidden = !photo;
      for (const button of form.querySelectorAll('[data-fruit]')) {
        button.setAttribute('aria-pressed', String(button.dataset.fruit === photo?.sample));
      }
      preview.textContent = photo ? '' : 'Choose a sample or upload a fruit image.';
      if (photo) {
        const image = new Image();
        image.src = photo.image;
        image.alt = photo.sample ? `Sample ${photo.sample}` : 'Uploaded fruit';
        preview.append(image);
      }
    }
    async function loadPhoto(source, sample) {
      const task = preparePhoto(source, sample);
      pendingUpload = task;
      try {
        const photo = await task;
        if (active && pendingUpload === task) { showPhoto(photo); announce(''); }
      } catch {
        if (active && pendingUpload === task) announce('Could not read this image. Try a PNG, JPEG, or WebP file.', true);
      } finally {
        if (pendingUpload === task) pendingUpload = null;
      }
    }
    for (const button of form.querySelectorAll('[data-fruit]')) {
      button.addEventListener('click', () => loadPhoto(`./${button.dataset.fruit}.webp`, button.dataset.fruit));
    }
    upload.addEventListener('change', async () => {
      const file = upload.files[0];
      if (!file) return;
      if (file.size > 12_000_000) { announce('Choose an image under 12 MB.', true); return; }
      const url = URL.createObjectURL(file);
      try { await loadPhoto(url); } finally { URL.revokeObjectURL(url); upload.value = ''; }
    });
    clear.addEventListener('click', () => { pendingUpload = null; showPhoto(null); announce(''); });
  }

  if (id === 'react') {
    drawFace(stage, 'Listening');
    const mic = form.querySelector('.mic');
    mic.style.display = 'inline-flex';
    mic.style.gap = '6px';
    mic.addEventListener('click', () => {
      if (!voiceInput.available) { announce('Speech recognition is unavailable in this browser. Type your message instead.', true); return; }
      if (stopListening) { stopListening(); return; }
      try {
        stopListening = voiceInput.listen({
          onTranscript(transcript) { if (active) { input.value = transcript; form.requestSubmit(); } },
          onError(error) { if (active && error !== 'aborted') announce('Microphone input is unavailable. Check browser permissions or type your message.', true); },
          onEnd() {
            stopListening = null;
            mic.lastChild.textContent = ' Use microphone';
            if (active && status.textContent === 'Listening…') announce('');
          }
        });
        mic.lastChild.textContent = ' Stop listening';
        announce('Listening…');
      } catch {
        announce('Could not start the microphone. Type your message instead.', true);
      }
    });
  }

  function resetBelt() {
    const belt = stage.querySelector('.belt');
    belt.replaceChildren(...objects.map(drawObject));
    stage.querySelectorAll('.bin-content').forEach(bin => bin.replaceChildren());
    stage.querySelectorAll('.hit').forEach(bin => bin.classList.remove('hit'));
  }
  if (id === 'act') resetBelt();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled = true;
    const text = input.value.trim();
    let request;
    try {
      if (pendingUpload) await pendingUpload;
      if (!active) return;
      if (!text && !(id === 'see' && selection)) throw new Error('Enter text or choose an image to continue.');
      if (id === 'act') resetBelt();
      request = { demo: id, text, ...selection };
      if (id === 'act') request.image = captureObjects(stage);
      const tray = stage.querySelector('.tray');
      if (tray) tray.textContent = text;
      announce('Deciding…');
      const result = await decide(request);
      if (!active) return;
      const { decision } = result;
      showInspection(request, result);
      if (id === 'route') {
        const bin = stage.querySelector(`[data-bin="${CSS.escape(decision.label)}"]`);
        if (!bin) throw new Error('The decision did not name a valid inbox.');
        const token = document.createElement('span');
        token.className = 'token flying';
        token.textContent = text;
        const start = tray.getBoundingClientRect();
        const end = bin.getBoundingClientRect();
        token.style.left = `${start.left + 8}px`;
        token.style.top = `${start.top + 8}px`;
        document.body.append(token);
        routeTimers.add(token);
        await animate(token, [{ transform: 'translate(0,0)' }, { transform: `translate(${end.left - start.left}px,${end.top - start.top + 18}px)` }], 430);
        routeTimers.delete(token);
        if (!active) return;
        for (const previous of stage.querySelectorAll('.hit')) previous.classList.remove('hit');
        token.classList.remove('flying');
        bin.classList.add('hit');
        bin.querySelector('.bin-content').replaceChildren(token);
        tray.textContent = 'Incoming message';
      }
      if (id === 'react') drawFace(stage, decision.label, true);
      if (id === 'act') {
        const assignments = decision.assignments;
        if (!Array.isArray(assignments) || assignments.length !== objects.length ||
            objects.some(object => assignments.filter(entry => entry.id === object.id && ['A', 'B', 'C'].includes(entry.bin)).length !== 1)) {
          throw new Error('The decision did not assign every object to a valid bin.');
        }
        await Promise.all(assignments.map(async ({ id: objectId, bin: name }) => {
          const object = stage.querySelector(`[data-object="${objectId}"]`);
          const bin = stage.querySelector(`[data-bin="${name}"]`);
          const start = object.getBoundingClientRect();
          const end = bin.getBoundingClientRect();
          await animate(object, [{ transform: 'translate(0,0)' }, { transform: `translate(${end.left + end.width / 2 - start.left - start.width / 2}px,${end.top + 31 - start.top}px)` }], 490);
          if (!active) return;
          bin.querySelector('.bin-content').append(object);
          bin.classList.add('hit');
        }));
      }
      if (!active) return;
      const message = id === 'route' ? `Routed to ${decision.label}` : id === 'act' ? 'Sorted all six objects' : decision.label;
      const fruitHelp = id === 'see' && decision.label === 'No identifiable fruit'
        ? '. Try a clear fruit photo or remove the image and describe the fruit.'
        : '';
      announce(`${message}${fruitHelp} · ${Math.round(result.latencyMs)} ms live API`);
    } catch (error) {
      if (error.status === 403) setAccess({ accessCodeRequired: true });
      if (active) {
        if (request) showInspection(request, { error: error.message });
        announce(error.message, true);
      }
    } finally {
      if (active) setSubmitAvailability();
    }
  });
}

async function preparePhoto(source, sample) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { image: canvas.toDataURL('image/jpeg', 0.78), sample };
}

function drawFace(stage, expression, changed = false) {
  const mouth = {
    Happy: '<path d="M35 62Q50 82 65 62Q50 70 35 62Z" fill="currentColor"/>',
    Concerned: '<path d="M41 70q9-10 18 0" fill="none"/><path d="m31 40 11-5m16 0 11 5" fill="none"/>',
    Surprised: '<ellipse cx="50" cy="67" rx="8" ry="9" fill="none"/><path d="M32 35h9m18 0h9"/>',
    Listening: '<path d="M41 65q9 6 18 0" fill="none"/>'
  };
  const label = Object.hasOwn(mouth, expression) ? expression : 'Listening';
  stage.querySelector('.face-wrap').innerHTML = `
    <svg class="face ${changed ? 'changed' : ''}" viewBox="0 0 100 100" role="img" aria-label="${label} expression">
      <rect x="8" y="8" width="84" height="84" rx="28" fill="#dce9ff" stroke="#96bafa" stroke-width="2"/>
      <rect x="17" y="18" width="66" height="64" rx="22" fill="#f4f8ff"/>
      <g fill="currentColor"><ellipse class="eye" cx="37" cy="49" rx="4" ry="6"/><ellipse class="eye" cx="63" cy="49" rx="4" ry="6"/></g>
      <g stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${mouth[label]}</g>
      <ellipse cx="28" cy="61" rx="5" ry="2.5" fill="#a5c9ff"/><ellipse cx="72" cy="61" rx="5" ry="2.5" fill="#a5c9ff"/>
    </svg>`;
}

function drawObject(object) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 54;
  canvas.className = 'shape';
  canvas.dataset.object = object.id;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${object.color} ${object.shape}`);
  const context = canvas.getContext('2d');
  context.fillStyle = { blue: '#2871ef', purple: '#8058dd', orange: '#f87f35' }[object.color];
  context.beginPath();
  if (object.shape === 'circle') context.arc(27, 27, 25, 0, Math.PI * 2);
  if (object.shape === 'square') context.roundRect(2, 2, 50, 50, 8);
  if (object.shape === 'triangle') {
    context.moveTo(27, 2);
    context.lineTo(52, 52);
    context.lineTo(2, 52);
  }
  context.fill();
  return canvas;
}

function captureObjects(stage) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.fillStyle = '#e8f0fc';
  context.fillRect(0, 0, canvas.width, canvas.height);
  objects.forEach((object, index) => {
    const rendered = stage.querySelector(`[data-object="${object.id}"]`);
    context.drawImage(rendered, 13 + index * 80, 21);
  });
  return canvas.toDataURL('image/png');
}

openDemo('route');
decisionConfig().then(setAccess);
