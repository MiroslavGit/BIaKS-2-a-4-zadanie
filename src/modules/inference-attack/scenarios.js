import { prepareAggregate } from './aggregates.js';
import { createHash } from 'node:crypto';
import { employeeSeed, listEmployees } from './employees.js';
import { releaseValue } from './protections.js';

// Tri pevné výučbové experimenty iba nad pôvodnými 36 fiktívnymi záznamami.
// Klient nemôže zadať vlastný cieľ, skupinu, filter ani SQL príkaz.
// Používajú existujúce databázové spojenie, bez vytvárania ďalšej DB.
const definitions = [
  {
    id: 'sum-difference',
    name: 'Rozdiel súčtov platov',
    target: 'Lucia Šimková (IT)',
    description: 'Rozdiel dvoch súčtov skupín, ktoré sa líšia jedným fiktívnym zamestnancom.',
    queries: [
      { label: 'A – súčet platov IT', aggregate: 'SUM', filters: { department: 'IT' } },
      { label: 'B – súčet platov IT bez Lucie', aggregate: 'SUM', filters: { department: 'IT', excludeEmployeeId: 2 } },
    ],
  },
  {
    id: 'average-difference',
    name: 'Odvodenie platu z priemerov',
    target: 'Petra Králiková (Personalistika)',
    description: 'Počet a priemer skupiny umožňujú vypočítať jej súčet bez použitia SUM.',
    queries: [
      { label: 'A – počet zamestnancov', aggregate: 'COUNT', filters: { department: 'Personalistika' } },
      { label: 'A – priemerný plat', aggregate: 'AVG', filters: { department: 'Personalistika' } },
      { label: 'B – počet od 28 rokov', aggregate: 'COUNT', filters: { department: 'Personalistika', minAge: 28 } },
      { label: 'B – priemerný plat od 28 rokov', aggregate: 'AVG', filters: { department: 'Personalistika', minAge: 28 } },
    ],
  },
  {
    id: 'age-difference',
    name: 'Inferencia pomocou vekového filtra',
    target: 'Zuzana Urbanová (Financie)',
    description: 'Dva vekové intervaly vytvoria skupiny piatich a štyroch fiktívnych zamestnancov.',
    queries: [
      { label: 'A – súčet platov do 36 rokov', aggregate: 'SUM', filters: { department: 'Financie', maxAge: 36 } },
      { label: 'B – súčet platov do 33 rokov', aggregate: 'SUM', filters: { department: 'Financie', maxAge: 33 } },
    ],
  },
];

export const scenarios = definitions.map(({ queries, ...scenario }) => ({
  ...scenario, queryCount: queries.length,
}));

// Hodnotenie voliteľných opatrení výlučne v tomto pevnom fiktívnom experimente.
// Pravidlá checkRelease() používané bežným API ostávajú bez zmeny.
function assessDemo(experiment, members, aggregate) {
  const { minimumGroup, similarQueries } = experiment.protections;
  if (aggregate !== 'COUNT' && members.size < 2) {
    return { code: 'minimumGroup', message: 'Finančná agregácia musí obsahovať aspoň dvoch členov.' };
  }
  if (minimumGroup !== null && members.size < minimumGroup) {
    return { code: 'minimumGroup', message: `Skupina má ${members.size} členov, vyžaduje sa aspoň ${minimumGroup}.` };
  }
  if (similarQueries) {
    for (const previous of experiment.history.values()) {
      let difference = 0;
      for (const id of members) if (!previous.has(id)) difference++;
      for (const id of previous) if (!members.has(id)) difference++;
      if (difference === 1 || difference === 2) {
        return { code: 'similarQueries', message: `Skupina sa od predchádzajúceho povoleného dotazu líši len o ${difference} členov.` };
      }
    }
  }
  return null;
}

// Výpočet dostáva výhradne zverejnené agregácie; nemá prístup k databáze.
function calculateResult(scenario, responses, protections) {
  const target = scenario.target;
  const blocked = responses.find((response) => !response.allowed);
  if (blocked || responses.some((response) => response.value === null)) {
    return {
      target, status: 'blocked', value: null, calculation: null,
      explanation: blocked
        ? `${blocked.rejection.message} Chýbajúci výsledok neumožňuje dokončiť tento výpočet.`
        : 'Chýba potrebný výsledok agregácie.',
    };
  }
  const values = responses.map((response) => response.value);
  const estimated = responses.some((response) => response.applied.length > 0);
  const fromAverage = scenario.id === 'average-difference';
  const sumA = fromAverage ? values[0] * values[1] : values[0];
  const sumB = fromAverage ? values[2] * values[3] : values[1];
  // Syntetické platy sú celé eurá. Odstránenie drobnej chyby IEEE 754
  // až po výpočte; priemer sa pred výpočtom nezaokrúhľuje.
  const value = Number((sumA - sumB).toFixed(8));
  let explanation = estimated
    ? 'Zverejnené finančné hodnoty boli upravené. Výsledok je iba odhad, aj keď sa môže náhodou rovnať presnej hodnote.'
    : 'Rozdiel súčtov pripadá jedinému odlišnému členovi skupiny.';
  if (!estimated && protections.minimumGroup !== null) {
    explanation += ` Obe skupiny spĺňajú minimum ${protections.minimumGroup}, preto toto opatrenie v tomto prípade inferencii nezabránilo.`;
  }
  return {
    target, status: estimated ? 'estimate' : 'inferred', value,
    calculation: { fromAverage, sumA, sumB }, explanation
  };
}

// Demo nikdy nesmie spracovať nahradené alebo skutočné mzdové údaje.
// Odtlačok pripína pôvodný fiktívny seed; porovnanie v SQLite vracia iba
// pravdivostnú hodnotu, nikdy jednotlivé platy. Seed sa neduplikuje.
const syntheticSeedHash = '9e71010360522aca23a15d1f5c344cd4743936864bf16182bff531707e6e1e57';

function isOriginalSyntheticDataset(db) {
  const hash = createHash('sha256').update(JSON.stringify(employeeSeed)).digest('hex');
  if (hash !== syntheticSeedHash) return false;

  const placeholders = employeeSeed.map(() => '(?, ?, ?, ?, ?)').join(', ');
  const sql = `WITH expected(id, meno, oddelenie, vek, plat) AS (VALUES ${placeholders})
    SELECT COUNT(*) = ? AND COUNT(e.id) = ?
    FROM zamestnanci z LEFT JOIN expected e
      ON z.id = e.id AND z.meno = e.meno AND z.oddelenie = e.oddelenie
      AND z.vek = e.vek AND z.plat = e.plat`;
  return db.prepare(sql).pluck().get(...employeeSeed.flat(), employeeSeed.length, employeeSeed.length) === 1;
}

export function runDemo(db, id, protections) {
  const scenario = definitions.find((item) => item.id === id);
  if (!scenario) return null;
  // Overenie datasetu aj výpočty prebehnú v jednej čítacej transakcii.
  return db.transaction(() => {
    if (!isOriginalSyntheticDataset(db)) return { unavailable: true };
    const employees = listEmployees(db);
    const departments = new Set(employees.map((employee) => employee.oddelenie));
    const employeeIds = new Set(employees.map((employee) => employee.id));
    const experiment = { protections, history: new Map(), noise: new Map() };
    const responses = scenario.queries.map(({ label, aggregate, filters }, index) => {
      const query = prepareAggregate({ aggregate, filters }, departments, employeeIds);
      if (query.error) throw new Error('Neplatná definícia výučbového scenára.');
      const { sql, parameters } = query;
      const members = new Set(db.prepare(query.membershipSql).pluck().all(...parameters));
      const details = { number: index + 1, label, aggregate, sql, parameters };
      const rejection = assessDemo(experiment, members, aggregate);
      if (rejection) return { ...details, allowed: false, rejection };
      const raw = db.prepare(sql).pluck().get(...parameters);
      const { value, applied } = releaseValue(experiment, aggregate, members, raw);
      const checks = [];
      if (protections.minimumGroup !== null) checks.push('minimumGroup');
      if (protections.similarQueries) checks.push('similarQueries');
      return { ...details, allowed: true, value, applied, checks };
    });
    return { responses, result: calculateResult(scenario, responses, protections) };
  })();
}