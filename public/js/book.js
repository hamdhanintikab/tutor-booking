import { validateBooking, colomboDate, SUBJECTS, SLOTS, MAX_DAYS_AHEAD } from './validate.js';

const form = document.getElementById('booking-form');
const status = document.getElementById('form-status');
const button = document.getElementById('submit');
const done = document.getElementById('done');
const doneText = document.getElementById('done-text');
const fields = ['name', 'phone', 'email', 'level', 'subject', 'date', 'slot', 'note'];

// When the page was loaded, for the server's time-on-page check.
form.elements.started.value = String(Date.now());

// Keep the date picker inside the range the server accepts.
const dateInput = form.elements.date;
dateInput.min = colomboDate(Date.now(), 1);
dateInput.max = colomboDate(Date.now(), MAX_DAYS_AHEAD);

// Only show subjects for the chosen level.
const subjectSelect = form.elements.subject;
const allSubjectOptions = subjectSelect.innerHTML;
form.elements.level.addEventListener('change', () => {
  const level = form.elements.level.value;
  const current = subjectSelect.value;
  if (!SUBJECTS[level]) {
    subjectSelect.innerHTML = allSubjectOptions;
  } else {
    subjectSelect.replaceChildren(new Option('Choose one', ''));
    for (const [value, label] of Object.entries(SUBJECTS[level])) {
      subjectSelect.add(new Option(label, value));
    }
  }
  subjectSelect.value = SUBJECTS[level] && SUBJECTS[level][current] ? current : '';
});

function showError(field, message) {
  const input = form.elements[field];
  const box = document.getElementById(field + '-error');
  if (!input || !box) return;
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    box.textContent = message;
    box.hidden = false;
  } else {
    input.removeAttribute('aria-invalid');
    box.textContent = '';
    box.hidden = true;
  }
}

function showErrors(errors) {
  for (const field of fields) showError(field, errors[field]);
  const bad = fields.filter((f) => errors[f]);
  if (bad.length) {
    status.textContent = bad.length === 1
      ? 'One thing needs fixing before this can be sent. It is marked below.'
      : `${bad.length} things need fixing before this can be sent. They are marked below.`;
    form.elements[bad[0]].focus();
  }
  return bad.length;
}

// Clear a field's error once the person changes it.
for (const field of fields) {
  form.elements[field].addEventListener('change', () => showError(field, ''));
}

function readForm() {
  const out = {};
  for (const field of [...fields, 'website', 'started']) out[field] = form.elements[field].value;
  return out;
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.textContent = '';
  const values = readForm();
  const result = validateBooking(values);
  if (!result.ok) {
    showErrors(result.errors);
    return;
  }
  showErrors({});

  button.disabled = true;
  button.textContent = 'Sending...';
  try {
    const res = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ok) {
      const d = result.data;
      const subject = SUBJECTS[d.level][d.subject];
      const time = SLOTS[d.slot].replace(' (Saturdays)', '');
      doneText.textContent = `Thanks, ${d.name}. I have your request for ${subject} on ${formatDate(d.date)} at ${time}. I'll get back to you on ${d.phone}.`;
      form.hidden = true;
      done.hidden = false;
      done.focus();
      return;
    }
    if (body.errors && showErrors(body.errors)) return;
    status.textContent = body.error || 'Something went wrong on my side. Please try again in a few minutes.';
  } catch {
    status.textContent = 'Could not send that. Check your connection and try again.';
  } finally {
    button.disabled = false;
    button.textContent = 'Send booking request';
  }
});
