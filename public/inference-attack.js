import { comparisonRow, displayValue, element, queryStatus, renderHistory, summarize } from './inference-results.js';

const byId = (id) => document.getElementById(id);
const modes = [byId('mode-base'), byId('mode-extended')];
const protectionOptions = byId('protection-options');
const queryForm = byId('query-form');
const scenarioCards = byId('scenario-cards');
const scenarioSteps = byId('scenario-steps');
const runButton = byId('run-scenario');
const resetButton = byId('reset-experiment');
const compareButton = byId('compare-protections');
const inspectorContext = byId('inspector-context');
const statusMessage = byId('lab-status');
let experimentId;
let scenario;
let busy = false;
let initialized = false;
let extended = false;
let history = [];
let scenarioResults = [];
let comparison = [];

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

function showStatus(message, error = false) {
  statusMessage.hidden = !message;
  statusMessage.classList.toggle('error', error);
  statusMessage.textContent = message;
}

function updateControls() {
  const hasExperiment = Boolean(experimentId) && !busy;
  for (const [index, button] of modes.entries()) {
    const selected = index === Number(extended);
    button.disabled = busy || !initialized;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  for (const button of scenarioCards.querySelectorAll('button')) button.disabled = busy;
  for (const [index, button] of [...scenarioSteps.querySelectorAll('button')].entries()) {
    button.disabled = !hasExperiment || index !== scenarioResults.length;
  }
  for (const key of ['minimum', 'rounding', 'noise']) {
    const checkbox = byId(key === 'minimum' ? 'minimum-group' : key);
    byId(key + '-value').disabled = !checkbox.checked;
  }
  protectionOptions.disabled = busy || !extended;
  byId('query-fields').disabled = !hasExperiment;
  runButton.disabled = !hasExperiment || !scenario || scenarioResults.length === scenario.queries.length;
  resetButton.disabled = busy || !initialized;
  compareButton.disabled = busy || !scenario;
}

async function perform(operation) {
  if (busy) return;
  busy = true;
  updateControls();
  showStatus('');
  try {
    await operation();
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    busy = false;
    updateControls();
  }
}

function readProtections() {
  return {
    minimumGroup: byId('minimum-group').checked ? byId('minimum-value').valueAsNumber : null,
    similarQueries: byId('similar-queries').checked,
    rounding: byId('rounding').checked ? Number(byId('rounding-value').value) : null,
    noise: byId('noise').checked ? Number(byId('noise-value').value) : null,
  };
}

function displayHistory() {
  const selectedHistory = inspectorContext.value === 'current'
    ? history : comparison[Number(inspectorContext.value)]?.responses ?? history;
  byId('query-count').textContent = `Dotazy · ${selectedHistory.length}`;
  byId('empty-history').hidden = selectedHistory.length > 0;
  renderHistory(byId('query-history'), selectedHistory);
}

function displayComparison(message) {
  byId('comparison-summary').textContent = message;
  byId('comparison-table').hidden = comparison.length === 0;
  byId('comparison-rows').replaceChildren(...comparison.map(comparisonRow));
  byId('inspector-source').hidden = comparison.length === 0;
  inspectorContext.replaceChildren(
    new Option('Aktuálny experiment', 'current'),
    ...comparison.map(({ title }, index) => new Option(`Porovnanie – ${title}`, index)),
  );
  displayHistory();
}

function displayScenarioResult() {
  for (const [index, step] of [...scenarioSteps.children].entries()) {
    const output = step.querySelector('span');
    const result = scenarioResults[index];
    if (!result) {
      output.className = '';
      output.textContent = '';
      continue;
    }
    const [label, tone] = queryStatus(result);
    output.className = `badge ${tone}`;
    output.textContent = result.allowed ? displayValue(result) : label;
  }

  const summary = byId('run-summary');
  const { allowed, blocked, modified } = summarize(scenarioResults);
  summary.className = 'inference-summary';
  if (!scenarioResults.length) {
    summary.textContent = 'Zatiaľ bez výsledku.';
    return;
  }
  const messages = [`Povolené dotazy – ${allowed.length}. Zamietnuté dotazy – ${blocked}.`];
  if (modified) messages.push('Zverejnené mzdové štatistiky zahŕňajú šum alebo zaokrúhľovanie.');
  if (blocked) {
    summary.classList.add('result-protected');
    messages.push(scenarioResults.find((result) => !result.allowed).rejection.message);
  } else if (modified) {
    summary.classList.add('result-modified');
  }
  summary.textContent = messages.join(' ');
}

function selectScenario(selected) {
  scenario = selected;
  scenarioResults = [];
  comparison = [];
  for (const card of scenarioCards.children) {
    const active = card.dataset.scenario === scenario.id;
    card.classList.toggle('loaded', active);
    card.setAttribute('aria-pressed', String(active));
  }
  byId('selected-scenario').textContent = scenario.name;
  scenarioSteps.replaceChildren(...scenario.queries.map((query) => {
    const step = element('li');
    const button = element('button', `${query.aggregate} · ${query.label}`, 'text-button');
    button.type = 'button';
    button.addEventListener('click', () => perform(runNextQuery));
    step.append(button, element('span'));
    return step;
  }));
  displayScenarioResult();
  displayComparison('Spustite porovnanie vybraného scenára.');
  updateControls();
}

async function restartExperiment() {
  const previousId = experimentId;
  experimentId = null;
  history = [];
  scenarioResults = [];
  comparison = [];
  displayScenarioResult();
  displayComparison('Spustite porovnanie vybraného scenára.');
  if (previousId) await request('/reset', { experimentId: previousId });
  ({ experimentId } = await request('/experiment', extended ? readProtections() : {}));
}

async function executeQuery({ aggregate, filters }, id = experimentId) {
  return request('/query', { aggregate, filters, experimentId: id });
}

function recordQuery(response) {
  history.push(response);
  inspectorContext.value = 'current';
  displayHistory();
}

async function runNextQuery() {
  const query = scenario.queries[scenarioResults.length];
  const response = await executeQuery(query);
  scenarioResults.push(response);
  recordQuery(response);
  displayScenarioResult();
}

async function compareProtections() {
  const all = {
    minimumGroup: byId('minimum-value').valueAsNumber,
    similarQueries: true,
    rounding: Number(byId('rounding-value').value),
    noise: Number(byId('noise-value').value),
  };
  const configurations = [
    ['Základná ochrana', {}],
    [`Minimálna skupina (${all.minimumGroup})`, { minimumGroup: all.minimumGroup }],
    ['Podobné dotazy', { similarQueries: true }],
    [`Zaokrúhľovanie (${all.rounding} €)`, { rounding: all.rounding }],
    [`Náhodný šum (±${all.noise} €)`, { noise: all.noise }],
    ['Všetky opatrenia', all],
  ];

  comparison = [];
  displayComparison(`Prebieha porovnanie – ${scenario.name}.`);
  for (const [title, settings] of configurations) {
    const context = await request('/experiment', settings);
    const responses = [];
    try {
      for (const query of scenario.queries) {
        const response = await executeQuery(query, context.experimentId);
        responses.push({ ...response, label: query.label });
      }
    } finally {
      await request('/reset', { experimentId: context.experimentId });
    }
    comparison.push({ title, responses });
    displayComparison(`${scenario.name} · ${comparison.length} z ${configurations.length} experimentov.`);
  }
  byId('comparison-summary').textContent = `${scenario.name} · Šesť samostatných experimentov. Jednotlivé dotazy si môžete vybrať v SQL inšpektore.`;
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
      element('code', `Dotazy · ${item.queries.length}`),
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
    perform(restartExperiment);
  });
}

const minimumValue = byId('minimum-value');
protectionOptions.addEventListener('change', () => {
  if (!minimumValue.validity.valid) minimumValue.value = minimumValue.defaultValue;
  perform(restartExperiment);
});
resetButton.addEventListener('click', () => perform(async () => {
  await restartExperiment();
  showStatus('Experiment bol obnovený. Databáza zamestnancov zostala zachovaná.');
}));
runButton.addEventListener('click', () => perform(async () => {
  while (scenarioResults.length < scenario.queries.length) await runNextQuery();
}));
compareButton.addEventListener('click', () => perform(compareProtections));
inspectorContext.addEventListener('change', displayHistory);

queryForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { aggregate, department, minAge, maxAge, excludeEmployeeId } = Object.fromEntries(new FormData(queryForm));
  perform(async () => {
    const response = await executeQuery({
      aggregate,
      filters: {
        department: department || null,
        minAge: minAge === '' ? null : Number(minAge),
        maxAge: maxAge === '' ? null : Number(maxAge),
        excludeEmployeeId: excludeEmployeeId === '' ? null : Number(excludeEmployeeId),
      },
    });
    recordQuery(response);
    showStatus(response.allowed ? `${aggregate} · ${displayValue(response)}` : response.rejection.message);
  });
});

perform(async () => {
  const [employees, scenarios] = await Promise.all([request('/employees'), request('/scenarios')]);
  populateEmployees(employees);
  populateScenarios(scenarios);
  initialized = true;
  await restartExperiment();
});
