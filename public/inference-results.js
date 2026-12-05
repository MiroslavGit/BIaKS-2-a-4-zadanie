const number = new Intl.NumberFormat('sk-SK');
const euro = new Intl.NumberFormat('sk-SK', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

const protectionLabels = {
  fixedGroups: 'pevné skupiny',
  minimumGroup: 'minimálna veľkosť skupiny',
  similarQueries: 'kontrola podobnosti',
  noise: 'náhodný šum',
  rounding: 'zaokrúhľovanie',
};

const filterLabels = {
  department: 'Oddelenie', minAge: 'Minimálny vek', maxAge: 'Maximálny vek', excludeEmployeeId: 'Vylúčené ID',
};

export function element(tag, value = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

export function displayValue({ aggregate, value, applied }) {
  if (value === null) return 'Žiadne záznamy';
  if (aggregate === 'COUNT') return number.format(value);
  const formatted = euro.format(value);
  return applied.length ? `≈ ${formatted}` : formatted;
}

export function queryStatus(response) {
  if (!response.allowed) return ['Zamietnutý', 'badge-green'];
  return response.applied.length ? ['Upravený výsledok', 'badge-amber'] : ['Povolený', 'badge-neutral'];
}

export function renderHistory(target, history) {
  const entries = history.map((response, index) => {
    const [label, tone] = queryStatus(response);
    const entry = element('details', '', 'history-entry');
    entry.open = index === history.length - 1;
    const header = element('summary');
    header.append(
      element('span', `#${response.number} · ${response.aggregate}`),
      element('span', label, `badge ${tone}`),
    );

    const code = element('pre', '', 'inspection-code');
    code.append(element('code', response.sql));
    const filters = Object.entries(response.filters)
      .filter(([, value]) => value !== null)
      .map(([key, value]) => `${filterLabels[key]} – ${value}`);
    const fields = element('dl', '', 'inspection-fields');
    for (const [heading, value] of [
      ['Parametre', JSON.stringify(response.parameters)],
      ['Filtre', filters.join(', ') || 'Všetci zamestnanci'],
      ['Zverejnený výsledok', response.allowed ? displayValue(response) : '—'],
      ['Kontroly', response.allowed ? (response.checks.map((key) => protectionLabels[key]).join(', ') || 'Validácia filtrov') : response.rejection.message],
      ['Úprava výsledku', response.allowed ? (response.applied.map((key) => protectionLabels[key]).join(' → ') || '—') : '—'],
    ]) {
      fields.append(element('dt', heading), element('dd', value));
    }

    let explanation = 'Backend vyhodnotil veľkosť a členstvo skupiny pred výpočtom agregácie.';
    if (response.allowed) {
      explanation = response.parameters.length
        ? 'SQLite naviazal hodnoty filtrov na parametre ? a vypočítal výsledok agregácie.'
        : 'SQLite vypočítal agregáciu nad všetkými záznamami.';
    }
    entry.append(header, code, fields, element('p', explanation, 'inspection-explanation'));
    return entry;
  });
  target.replaceChildren(...entries);
}

export function summarize(responses) {
  const allowed = responses.filter((response) => response.allowed);
  return {
    allowed,
    blocked: responses.length - allowed.length,
    modified: allowed.some((response) => response.applied.length),
  };
}

export function comparisonRow({ title, responses }) {
  const { allowed, blocked, modified } = summarize(responses);
  const [status, tone] = allowed.length === 0
    ? ['Zablokované', 'badge-green']
    : blocked > 0
      ? ['Čiastočne povolené', 'badge-green']
      : modified
        ? ['Upravené hodnoty', 'badge-amber']
        : ['Povolené', 'badge-neutral'];

  const row = element('tr');
  const heading = element('th', title);
  heading.scope = 'row';
  const values = element('td');
  const published = element('ul', '', 'released-values');
  for (const response of allowed) {
    published.append(element('li', `${response.label} · ${displayValue(response)}`));
  }
  if (allowed.length) values.append(published);
  else values.textContent = '—';
  const statusCell = element('td');
  statusCell.append(element('span', status, `badge ${tone}`));
  row.append(heading, element('td', allowed.length), element('td', blocked), values, statusCell);
  return row;
}
