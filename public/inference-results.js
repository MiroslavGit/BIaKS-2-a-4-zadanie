const number = new Intl.NumberFormat('sk-SK');
const average = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 6 });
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
  const formatted = aggregate === 'AVG' ? `${average.format(value)} €` : euro.format(value);
  return applied.length ? `≈ ${formatted}` : formatted;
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

const resultLabels = {
  inferred: { title: 'Útok úspešný', tone: 'result-exposed' },
  blocked: { title: 'Útok zablokovaný', tone: 'result-protected' },
  estimate: { title: 'Získaný odhad', tone: 'result-modified' },
};

export function renderDemoResult(summary, values, { result, responses }) {
  const { title, tone } = resultLabels[result.status];
  summary.classList.add(tone);
  summary.replaceChildren(
    element('strong', title),
    element('p', `Fiktívny cieľ: ${result.target}`),
  );
  if (result.value !== null) {
    summary.append(element('div', euro.format(result.value), 'derived-salary'),
      element('p', result.status === 'estimate' ? 'Odhadovaný plat' : 'Odvodený plat'));
    const { fromAverage, sumA, sumB } = result.calculation;
    if (fromAverage) {
      const [nA, avgA, nB, avgB] = responses.map(({ value }) => value);
      values.append(
        element('li', `Súčet A = AVG(A) × COUNT(A) = ${average.format(avgA)} × ${nA} ≈ ${euro.format(sumA)}`),
        element('li', `Súčet B = AVG(B) × COUNT(B) = ${average.format(avgB)} × ${nB} ≈ ${euro.format(sumB)}`),
      );
    }
    values.append(element('li', `${euro.format(sumA)} − ${euro.format(sumB)} = ${euro.format(result.value)}`));
    if (fromAverage) values.append(element('li', 'Zobrazené priemery sú skrátené na najviac 6 desatinných miest; výpočet používa plnú presnosť.'));
    values.hidden = false;
  }
  summary.append(element('p', result.explanation));
}

export function comparisonRow(title, { result }) {
  const row = element('tr');
  const heading = element('th', title);
  heading.scope = 'row';
  const values = element('td', result.value === null ? '—' : `${result.status === 'estimate' ? '≈ ' : ''}${euro.format(result.value)}`);
  const { title: statusTitle, tone } = resultLabels[result.status];
  const status = element('td', '', `comparison-outcome ${tone}`);
  status.append(element('strong', statusTitle), element('p', result.explanation));
  row.append(heading, values, status);
  return row;
}