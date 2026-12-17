import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';

const config = window.MY_TIMELINE_CONFIG || {};
const db = createClient(config.supabaseUrl, config.publishableKey);

const $ = id => document.getElementById(id);
const monthNames = ['januar', 'februar', 'marec', 'april', 'maj', 'junij', 'julij', 'avgust', 'september', 'oktober', 'november', 'december'];
const tagColors = {
  'šola': '#e6b83d',
  'taborniki': '#5b9b70',
  'gasilci': '#ce5b52',
  'zasebno življenje': '#9c78ba',
  'potovanja': '#4d8fd1',
  'ostalo': '#929292'
};
let events = [];
let unlockedPassword = '';
let selectedEvent = null;
let pendingAction = null;
let draftImages = ['', ''];
let draftPositions = [50, 50];

function setStatus(message, error = false) {
  const node = $('status');
  node.textContent = message;
  node.classList.toggle('error', error);
}

function showError(id, message) {
  $(id).textContent = message || '';
}

function api(payload) {
  return db.rpc('my_timeline_api', { payload }).then(({ data, error }) => {
    if (error) throw error;
    if (!data || !data.ok) throw new Error(data?.error || 'Shranjevanje ni uspelo.');
    return data;
  });
}

function parseDate(value) {
  const parts = String(value || '').split('-').map(Number);
  return { year: parts[0], month: parts[1] || null, day: parts[2] || null };
}

function sortDate(value) {
  const d = parseDate(value);
  return Date.UTC(d.year, (d.month || 1) - 1, d.day || 1);
}

function dateLabel(value) {
  if (!value) return '';
  const d = parseDate(value);
  if (!d.month) return String(d.year);
  if (!d.day) return monthNames[d.month - 1] + ' ' + d.year;
  return d.day + '. ' + monthNames[d.month - 1] + ' ' + d.year;
}

function dateRange(event) {
  return dateLabel(event.start) + (event.end ? ' – ' + dateLabel(event.end) : '');
}

function tagClass(tag) {
  return tag === 'šola' ? 'school' : tag === 'taborniki' ? 'scouts' : tag === 'gasilci' ? 'firefighters' : tag === 'zasebno življenje' ? 'private' : tag === 'potovanja' ? 'travel' : 'other';
}

function setTagColor(element, tag) {
  element.style.setProperty('--tag-color', tagColors[tag] || tagColors.ostalo);
}

function escapeText(value) {
  return String(value || '');
}

function updateImagePreview(index) {
  const name = index === 0 ? 'one' : 'two';
  const wrap = $('image-' + name + '-preview-wrap');
  const preview = $('image-' + name + '-preview');
  const position = Math.max(0, Math.min(100, Number(draftPositions[index]) || 50));
  $('image-' + name + '-position').value = String(position);
  $('image-' + name + '-position-value').value = position + ' %';
  $('image-' + name + '-position-value').textContent = position + ' %';
  if (!draftImages[index]) {
    wrap.hidden = true;
    preview.removeAttribute('src');
    return;
  }
  preview.src = draftImages[index];
  preview.style.objectPosition = 'center ' + position + '%';
  wrap.hidden = false;
}

function ensureUnlocked(action) {
  if (unlockedPassword) {
    action();
    return;
  }
  pendingAction = action;
  $('password').value = '';
  showError('auth-error', '');
  $('auth-dialog').showModal();
  setTimeout(() => $('password').focus(), 0);
}

async function loadEvents() {
  setStatus('Nalaganje časovnice …');
  try {
    const result = await api({ action: 'list' });
    events = Array.isArray(result.events) ? result.events : [];
    render();
    setStatus(events.length ? events.length + (events.length === 1 ? ' dogodek' : ' dogodkov') : '');
  } catch (error) {
    setStatus(error.message || 'Časovnice ni bilo mogoče naložiti.', true);
  }
}

function render() {
  const container = $('events');
  container.replaceChildren();
  const sorted = [...events].sort((a, b) => sortDate(a.start) - sortDate(b.start));
  sorted.forEach((event, index) => {
    const slot = document.createElement('article');
    slot.className = 'event-slot ' + (index % 2 === 0 ? 'above' : 'below');
    setTagColor(slot, event.tag);

    const card = document.createElement('button');
    card.className = 'event-card';
    card.type = 'button';
    card.setAttribute('aria-label', 'Odpri dogodek: ' + event.title);
    if (event.imageOne) {
      const image = document.createElement('img');
      image.className = 'event-thumb';
      image.src = event.imageOne;
      image.alt = '';
      image.loading = 'lazy';
      image.style.objectPosition = 'center ' + (event.imageOnePosition ?? 50) + '%';
      card.append(image);
    }
    const pill = document.createElement('span');
    pill.className = 'tag-pill';
    pill.textContent = event.tag;
    const title = document.createElement('h3');
    title.textContent = event.title;
    const date = document.createElement('div');
    date.className = 'event-date';
    date.textContent = dateRange(event);
    card.append(pill, title, date);
    if (event.description) {
      const summary = document.createElement('p');
      summary.className = 'event-summary';
      summary.textContent = event.description;
      card.append(summary);
    }
    card.addEventListener('click', () => openDetail(event));
    slot.append(card);
    container.append(slot);
  });

  $('empty-state').hidden = sorted.length > 0;
  $('timeline-scroll').hidden = sorted.length === 0;
  $('today-label').textContent = dateLabel(new Date().toISOString().slice(0, 10));
}

function openDetail(event) {
  selectedEvent = event;
  const dialog = $('detail-dialog');
  setTagColor(dialog, event.tag);
  $('detail-tag').textContent = event.tag;
  $('detail-title').textContent = event.title;
  $('detail-date').textContent = dateRange(event);
  $('detail-description').textContent = event.description || 'Za ta dogodek ni opisa.';
  const images = $('detail-images');
  images.replaceChildren();
  [event.imageOne, event.imageTwo].filter(Boolean).forEach((source, index) => {
    const image = document.createElement('img');
    image.src = source;
    image.alt = event.title + ' – slika ' + (index + 1);
    const position = index === 0 ? event.imageOnePosition : event.imageTwoPosition;
    image.style.objectPosition = 'center ' + (position ?? 50) + '%';
    images.append(image);
  });
  images.hidden = images.children.length === 0;
  dialog.showModal();
}

function populateMonths() {
  document.querySelectorAll('select[id$="-month"]').forEach(select => {
    select.replaceChildren(new Option('—', ''));
    monthNames.forEach((name, index) => select.append(new Option(name, String(index + 1))));
  });
}

function updatePrecisionFields(prefix) {
  const precision = $(prefix + '-precision').value;
  $(prefix + '-month-wrap').hidden = precision === 'year';
  $(prefix + '-day-wrap').hidden = precision !== 'day';
  const active = prefix !== 'end' || $('has-end').checked;
  $(prefix + '-year').required = active;
  $(prefix + '-month').required = active && precision !== 'year';
  $(prefix + '-day').required = active && precision === 'day';
}

function formDate(prefix) {
  const precision = $(prefix + '-precision').value;
  const year = String($(prefix + '-year').value).padStart(4, '0');
  if (!year || year === '0000') throw new Error('Vpiši veljavno leto.');
  if (precision === 'year') return year;
  const month = String($(prefix + '-month').value).padStart(2, '0');
  if (!month || month === '00') throw new Error('Izberi mesec.');
  if (precision === 'month') return year + '-' + month;
  const day = String($(prefix + '-day').value).padStart(2, '0');
  if (!day || day === '00') throw new Error('Vpiši dan.');
  const check = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (check.getUTCFullYear() !== Number(year) || check.getUTCMonth() !== Number(month) - 1 || check.getUTCDate() !== Number(day)) {
    throw new Error('Vpisan datum ne obstaja.');
  }
  return year + '-' + month + '-' + day;
}

function fillDate(prefix, value) {
  const date = parseDate(value);
  $(prefix + '-year').value = date.year || '';
  if (!date.month) $(prefix + '-precision').value = 'year';
  else if (!date.day) $(prefix + '-precision').value = 'month';
  else $(prefix + '-precision').value = 'day';
  $(prefix + '-month').value = date.month ? String(date.month) : '';
  $(prefix + '-day').value = date.day || '';
  updatePrecisionFields(prefix);
}

function updateEndFieldset() {
  const enabled = $('has-end').checked;
  $('end-fieldset').hidden = !enabled;
  $('end-fieldset').disabled = !enabled;
  updatePrecisionFields('end');
}

function openForm(event = null) {
  selectedEvent = event;
  $('event-form').reset();
  draftImages = ['', ''];
  draftPositions = [50, 50];
  $('event-id').value = event?.id || crypto.randomUUID();
  $('event-revision').value = event?.revision || '';
  $('form-eyebrow').textContent = event ? 'UREDI VNOS' : 'NOVI VNOS';
  $('form-title').textContent = event ? 'Uredi dogodek' : 'Dodaj dogodek';
  $('save-event').textContent = event ? 'Shrani spremembe' : 'Shrani dogodek';
  showError('event-error', '');
  $('has-end').checked = Boolean(event?.end);
  updateEndFieldset();
  if (event) {
    $('title').value = event.title;
    $('tag').value = event.tag;
    fillDate('start', event.start);
    if (event.end) fillDate('end', event.end);
    $('description').value = event.description || '';
    draftImages = [event.imageOne || '', event.imageTwo || ''];
    draftPositions = [event.imageOnePosition ?? 50, event.imageTwoPosition ?? 50];
    $('image-one-note').textContent = event.imageOne ? 'Obstoječa slika bo ohranjena.' : '';
    $('image-two-note').textContent = event.imageTwo ? 'Obstoječa slika bo ohranjena.' : '';
  } else {
    fillDate('start', '2008-09-06');
    fillDate('end', '2008-09-06');
    updateEndFieldset();
  }
  updatePrecisionFields('start');
  updatePrecisionFields('end');
  updateImagePreview(0);
  updateImagePreview(1);
  $('event-dialog').showModal();
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Slike ni bilo mogoče prebrati.'));
    reader.readAsDataURL(file);
  });
}

function compressImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      let scale = Math.min(1, 1200 / Math.max(image.width, image.height));
      let output = '';
      for (let attempt = 0; attempt < 8; attempt++) {
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        output = canvas.toDataURL('image/jpeg', 0.78);
        if (output.length <= 280000) break;
        scale *= 0.75;
      }
      if (output.length > 300000) reject(new Error('Slika je prevelika. Izberi manjšo sliko.'));
      else resolve(output);
    };
    image.onerror = () => reject(new Error('Slike ni bilo mogoče odpreti.'));
    image.src = dataUrl;
  });
}

async function processImage(input, index) {
  const file = input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) throw new Error('Izbrana datoteka ni slika.');
  const data = await readFile(file);
  draftImages[index] = await compressImage(data);
  $('image-' + (index === 0 ? 'one' : 'two') + '-note').textContent = 'Nova slika pripravljena.';
  updateImagePreview(index);
}

$('auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const password = $('password').value;
  showError('auth-error', '');
  try {
    await api({ action: 'auth', password });
    unlockedPassword = password;
    $('auth-dialog').close();
    const action = pendingAction;
    pendingAction = null;
    if (action) action();
  } catch (error) {
    showError('auth-error', error.message || 'Napačno geslo.');
  }
});

$('event-form').addEventListener('submit', async event => {
  event.preventDefault();
  showError('event-error', '');
  const saveButton = $('save-event');
  saveButton.disabled = true;
  try {
    const start = formDate('start');
    const end = $('has-end').checked ? formDate('end') : '';
    if (end && sortDate(end) < sortDate(start)) throw new Error('Konec ne sme biti pred začetkom.');
    const payload = {
      action: 'save',
      password: unlockedPassword,
      event: {
        id: $('event-id').value,
        revision: $('event-revision').value,
        title: $('title').value.trim(),
        tag: $('tag').value,
        start,
        end,
        description: $('description').value.trim(),
        imageOne: draftImages[0],
        imageTwo: draftImages[1],
        imageOnePosition: draftPositions[0],
        imageTwoPosition: draftPositions[1]
      }
    };
    await api(payload);
    $('event-dialog').close();
    await loadEvents();
  } catch (error) {
    showError('event-error', error.message || 'Dogodka ni bilo mogoče shraniti.');
  } finally {
    saveButton.disabled = false;
  }
});

$('delete-event').addEventListener('click', () => {
  if (!selectedEvent) return;
  const eventToDelete = selectedEvent;
  $('detail-dialog').close();
  ensureUnlocked(async () => {
    if (!confirm('Ali res želiš izbrisati dogodek "' + eventToDelete.title + '"?')) return;
    try {
      await api({ action: 'delete', password: unlockedPassword, id: eventToDelete.id, revision: eventToDelete.revision });
      await loadEvents();
    } catch (error) {
      setStatus(error.message || 'Dogodka ni bilo mogoče izbrisati.', true);
    }
  });
});

$('edit-event').addEventListener('click', () => {
  const eventToEdit = selectedEvent;
  $('detail-dialog').close();
  ensureUnlocked(() => openForm(eventToEdit));
});

$('add-event').addEventListener('click', () => ensureUnlocked(() => openForm()));
$('empty-add').addEventListener('click', () => ensureUnlocked(() => openForm()));
$('close-auth').addEventListener('click', () => $('auth-dialog').close());
$('close-event').addEventListener('click', () => $('event-dialog').close());
$('cancel-event').addEventListener('click', () => $('event-dialog').close());
$('close-detail').addEventListener('click', () => $('detail-dialog').close());
$('has-end').addEventListener('change', updateEndFieldset);
['start', 'end'].forEach(prefix => $(prefix + '-precision').addEventListener('change', () => updatePrecisionFields(prefix)));
$('image-one').addEventListener('change', () => processImage($('image-one'), 0).catch(error => showError('event-error', error.message)));
$('image-two').addEventListener('change', () => processImage($('image-two'), 1).catch(error => showError('event-error', error.message)));
[0, 1].forEach(index => {
  const name = index === 0 ? 'one' : 'two';
  $('image-' + name + '-position').addEventListener('input', event => {
    draftPositions[index] = Number(event.target.value);
    updateImagePreview(index);
  });
});

populateMonths();
updatePrecisionFields('start');
updatePrecisionFields('end');
loadEvents();
