import { comparisonRow, describeRun, element, publishedValues, renderQueries } from './inference-results.js';

const byId = (id) => document.getElementById(id);
const modes = [byId('mode-base'), byId('mode-extended')];
const protectionOptions = byId('protection-options');
const minimumValue = byId('minimum-value');
const roundingValue = byId('rounding-value');
const noiseValue = byId('noise-value');
const scenarioCards = byId('scenario-cards');
const runButton = byId('run-scenario');
const compareButton = byId('compare-protections');
const queryForm = byId('query-form');
const resetManualButton = byId('reset-manual');
let scenario;
let manualExperimentId;
let busy = false;
let extended = false;

async function request(path, body) {
  let response;
  try {
    response = await fetch('/api/inference-attack' + path, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Spojenie s laboratóriom sa nepodarilo.');
  }
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Požiadavka zlyhala.');
  return data;
}

function readOptions() {
  return {
    minimumGroup: minimumValue.valueAsNumber,
    similarQueries: true,
    rounding: Number(roundingValue.value),
    noise: Number(noiseValue.value),
  };
}

function activeProtections() {
  if (!extended) return {};
  const settings = readOptions();
  return {
    minimumGroup: byId('minimum-group').checked ? settings.minimumGroup : null,
    similarQueries: byId('similar-queries').checked,
    rounding: byId('rounding').checked ? settings.rounding : null,
    noise: byId('noise').checked ? settings.noise : null,
  };
}

function updateControls() {
  const available = Boolean(scenario) && !busy;
  for (const [index, button] of modes.entries()) {
    const selected = index === Number(extended);
    button.disabled = !available;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  for (const button of scenarioCards.children) button.disabled = busy;
  protectionOptions.hidden = !extended;
  protectionOptions.disabled = busy || !extended;
  minimumValue.disabled = !byId('minimum-group').checked;
  roundingValue.disabled = !byId('rounding').checked;
  noiseValue.disabled = !byId('noise').checked;
  byId('query-fields').disabled = !available;
  resetManualButton.disabled = !available || !manualExperimentId;
  runButton.disabled = !available;
  compareButton.disabled = !available;
}

function clearError(id) {
  const target = byId(id);
  target.hidden = true;
  target.textContent = '';
}

async function perform(operation, errorId = 'lab-status') {
  if (busy) return;
  busy = true;
  updateControls();
  clearError(errorId);
  try {
    await operation();
  } catch (error) {
    const target = byId(errorId);
    target.hidden = false;
    target.textContent = error.message;
  } finally {
    busy = false;
    updateControls();
  }
}

function displayScenario(responses = [], pending = false) {
  const summary = byId('run-summary');
  const values = byId('run-values');
  summary.className = 'inference-summary';
  values.hidden = true;
  values.replaceChildren();
  byId('scenario-inspector').hidden = responses.length === 0;
  renderQueries(byId('scenario-queries'), responses);
  if (!responses.length) {
    summary.textContent = pending ? 'Vykonávajú sa dotazy scenára…' : 'Zatiaľ bez výsledku.';
    return;
  }

  const { allowed, title, tone, explanation } = describeRun(responses);
  summary.classList.add(tone);
  summary.replaceChildren(element('strong', title), element('p', explanation));
  values.replaceChildren(...publishedValues(allowed));
  values.hidden = allowed.length === 0;
}

function clearComparison() {
  byId('comparison-table').hidden = true;
  byId('comparison-rows').replaceChildren();
  byId('comparison-summary').hidden = true;
  byId('comparison-summary').textContent = '';
  clearError('comparison-error');
}

function selectScenario(selected) {
  scenario = selected;
  for (const card of scenarioCards.children) {
    const active = card.dataset.scenario === scenario.id;
    card.classList.toggle('loaded', active);
    card.setAttribute('aria-pressed', String(active));
  }
  byId('selected-scenario').textContent = scenario.name;
  clearError('run-error');
  displayScenario();
  clearComparison();
  updateControls();
}

async function resetManual() {
  const previous = manualExperimentId;
  manualExperimentId = null;
  byId('manual-result').replaceChildren();
  clearError('manual-error');
  if (previous) await request('/reset', { experimentId: previous });
}

async function changeProtection() {
  clearError('run-error');
  displayScenario();
  clearComparison();
  await resetManual();
}

function executeQuery({ aggregate, filters }, experimentId) {
  return request('/query', { aggregate, filters, experimentId });
}

async function executeScenario(settings) {
  const { experimentId } = await request('/experiment', settings);
  const responses = [];
  try {
    for (const query of scenario.queries) {
      const response = await executeQuery(query, experimentId);
      responses.push({ ...response, label: query.label });
    }
  } finally {
    await request('/reset', { experimentId });
  }
  return responses;
}

async function compareProtections() {
  const all = readOptions();
  const configurations = [
    ['Základná ochrana', {}],
    [`Minimálna skupina (${all.minimumGroup})`, { minimumGroup: all.minimumGroup }],
    ['Podobné dotazy', { similarQueries: true }],
    [`Zaokrúhľovanie (${all.rounding} €)`, { rounding: all.rounding }],
    [`Náhodný šum (±${all.noise} €)`, { noise: all.noise }],
    ['Všetky opatrenia', all],
  ];

  clearComparison();
  const progress = byId('comparison-summary');
  progress.hidden = false;
  progress.textContent = `Prebieha porovnanie – ${scenario.name}.`;
  try {
    for (const [title, settings] of configurations) {
      const responses = await executeScenario(settings);
      byId('comparison-rows').append(comparisonRow(title, responses));
      byId('comparison-table').hidden = false;
    }
  } finally {
    progress.textContent = scenario.name;
  }
}

function populateEmployees({ employees, departments }) {
  byId('employee-count').textContent = employees.length;
  byId('department-count').textContent = departments.length;
  byId('department').append(...departments.map((department) => new Option(department, department)));
  byId('exclude-employee').append(...employees.map(({ id, meno }) => new Option(meno, id)));
  byId('employee-rows').append(...employees.map(({ id, meno, oddelenie, vek }) => {
    const row = element('tr');
    row.append(...[id, meno, oddelenie, vek].map((value) => element('td', value)));
    return row;
  }));
}

function populateScenarios({ scenarios }) {
  for (const item of scenarios) {
    const card = element('button', '', 'scenario-card');
    card.type = 'button';
    card.dataset.scenario = item.id;
    const content = element('span', '', 'scenario-content');
    content.append(
      element('strong', item.name),
      element('span', item.description),
      element('code', `Počet dotazov · ${item.queries.length}`),
    );
    card.append(content);
    card.addEventListener('click', () => selectScenario(item));
    scenarioCards.append(card);
  }
  if (scenarios.length) selectScenario(scenarios[0]);
}

for (const [index, button] of modes.entries()) {
  button.addEventListener('click', () => {
    if (extended === Boolean(index)) return;
    extended = Boolean(index);
    perform(changeProtection);
  });
}

protectionOptions.addEventListener('change', () => {
  if (!minimumValue.validity.valid) minimumValue.value = minimumValue.defaultValue;
  perform(changeProtection);
});

runButton.addEventListener('click', () => perform(async () => {
  displayScenario([], true);
  try {
    displayScenario(await executeScenario(activeProtections()));
  } catch (error) {
    displayScenario();
    throw error;
  }
}, 'run-error'));

compareButton.addEventListener('click', () => perform(compareProtections, 'comparison-error'));
resetManualButton.addEventListener('click', () => perform(resetManual, 'manual-error'));

queryForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { aggregate, department, minAge, maxAge, excludeEmployeeId } = Object.fromEntries(new FormData(queryForm));
  perform(async () => {
    const result = byId('manual-result');
    result.replaceChildren();
    if (!manualExperimentId) {
      ({ experimentId: manualExperimentId } = await request('/experiment', activeProtections()));
    }
    const response = await executeQuery({
      aggregate,
      filters: {
        department: department || null,
        minAge: minAge === '' ? null : Number(minAge),
        maxAge: maxAge === '' ? null : Number(maxAge),
        excludeEmployeeId: excludeEmployeeId === '' ? null : Number(excludeEmployeeId),
      },
    }, manualExperimentId);
    renderQueries(result, [response]);
  }, 'manual-error');
});

perform(async () => {
  const [employees, scenarios] = await Promise.all([request('/employees'), request('/scenarios')]);
  populateEmployees(employees);
  populateScenarios(scenarios);
});
