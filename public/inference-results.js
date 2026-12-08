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

export function element(tag, value = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function displayValue({ aggregate, value, applied }) {
  if (value === null) return 'Žiadne záznamy';
  if (aggregate === 'COUNT') return number.format(value);
  const formatted = euro.format(value);
  return applied.length ? `≈ ${formatted}` : formatted;
}

export function publishedValues(responses) {
  return responses.map((response) => element('li', `${response.label} · ${displayValue(response)}`));
}

export function renderQueries(target, responses) {
  const entries = responses.map((response) => {
    const entry = element('article', '', 'query-record');
    const header = element('div', '', 'query-record-heading');
    const status = response.allowed ? 'Povolený' : 'Zamietnutý';
    const tone = response.allowed ? 'badge-neutral' : 'badge-green';
    header.append(
      element('h3', `#${response.number} · ${response.label ?? response.aggregate}`),
      element('span', status, `badge ${tone}`),
    );

    const code = element('pre', '', 'inspection-code');
    code.append(element('code', response.sql));
    const details = [['Parametre', JSON.stringify(response.parameters)]];
    if (response.allowed) {
      details.push(['Výsledok', displayValue(response)]);
      if (response.checks.length) {
        details.push(['Kontroly', response.checks.map((key) => protectionLabels[key]).join(', ')]);
      }
      if (response.applied.length) {
        details.push(['Úprava výsledku', response.applied.map((key) => protectionLabels[key]).join(' → ')]);
      }
    } else {
      details.push(['Dôvod', response.rejection.message]);
    }

    const fields = element('dl', '', 'inspection-fields');
    for (const [label, value] of details) fields.append(element('dt', label), element('dd', value));
    entry.append(header, code, fields);
    return entry;
  });
  target.replaceChildren(...entries);
}

export function describeRun(responses) {
  const allowed = responses.filter((response) => response.allowed);
  const rejected = responses.filter((response) => !response.allowed);
  const adjustments = new Set(allowed.flatMap((response) => response.applied));
  const messages = [...new Set(rejected.map((response) => response.rejection.message))];
  if (adjustments.size) {
    messages.push(`Úpravy finančných výsledkov – ${[...adjustments].map((key) => protectionLabels[key]).join(' → ')}.`);
  }

  let title = 'Dotazy povolené';
  let tone = 'result-neutral';
  if (rejected.length) {
    title = allowed.length ? 'Časť dotazov zamietnutá' : 'Dotazy zamietnuté';
    tone = 'result-protected';
  } else if (adjustments.size) {
    title = 'Hodnoty upravené';
    tone = 'result-modified';
  }
  return {
    allowed,
    title,
    tone,
    explanation: messages.join(' ') || 'Všetky dotazy splnili platné pravidlá.',
  };
}

export function comparisonRow(title, responses) {
  const result = describeRun(responses);
  const row = element('tr');
  const heading = element('th', title);
  heading.scope = 'row';
  const values = element('td');
  if (result.allowed.length) {
    const published = element('ul', '', 'released-values');
    published.append(...publishedValues(result.allowed));
    values.append(published);
  } else {
    values.textContent = '—';
  }
  const status = element('td', '', `comparison-outcome ${result.tone}`);
  status.append(element('strong', result.title), element('p', result.explanation));
  row.append(heading, values, status);
  return row;
}
