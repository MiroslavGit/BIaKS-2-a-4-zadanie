import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { hasOnlyKeys, prepareAggregate } from './aggregates.js';
import { listEmployees } from './employees.js';
import { checkRelease, fixedGroups, parseProtections, releaseValue } from './protections.js';
import { scenarios, runDemo } from './scenarios.js';

const experimentLifetime = 60 * 60 * 1000;
const maxExperiments = 128;
const maxQueries = 250;

export function inferenceAttackRouter(db) {
  const router = Router();
  const experiments = new Map();
  const employees = listEmployees(db);
  const departments = new Set(employees.map((employee) => employee.oddelenie));
  const employeeIds = new Set(employees.map((employee) => employee.id));
  const groups = fixedGroups(employees);

  router.get('/employees', (_req, res) => res.json({ employees, departments: [...departments] }));
  router.get('/scenarios', (_req, res) => res.json({ scenarios }));

  // Pevné výučbové scenáre nad overeným fiktívnym datasetom v tej istej DB.
  router.post('/demo', (req, res) => {
    if (!hasOnlyKeys(req.body, ['scenarioId', 'protections'])
      || typeof req.body.scenarioId !== 'string') {
      return res.status(400).json({ error: 'Vyberte pripravený výučbový scenár.' });
    }
    const protections = parseProtections(req.body.protections);
    if (!protections) return res.status(400).json({ error: 'Neplatné nastavenie ochrany.' });
    const result = runDemo(db, req.body.scenarioId, protections);
    if (!result) return res.status(404).json({ error: 'Neznámy výučbový scenár.' });
    if (result.unavailable) return res.status(409).json({ error: 'Výučbové scenáre sú dostupné iba s pôvodnými 36 fiktívnymi záznamami. Databáza im nezodpovedá.' });
    return res.json(result);
  });

  router.post('/experiment', (req, res) => {
    const protections = parseProtections(req.body);
    if (!protections) return res.status(400).json({ error: 'Neplatné nastavenie ochrany.' });
    const now = Date.now();
    for (const [id, experiment] of experiments) {
      if (experiment.expiresAt <= now) experiments.delete(id);
    }
    if (experiments.size >= maxExperiments) {
      return res.status(429).json({ error: 'Laboratórium dosiahlo limit otvorených experimentov.' });
    }

    const experimentId = randomUUID();
    experiments.set(experimentId, {
      protections,
      expiresAt: now + experimentLifetime,
      history: new Map(),
      noise: new Map(),
      queryCount: 0,
    });
    return res.status(201).json({ experimentId, protections });
  });

  router.post('/query', (req, res) => {
    const query = prepareAggregate(req.body, departments, employeeIds);
    if (query.error) return res.status(400).json({ error: query.error });

    const { experimentId } = req.body;
    const experiment = experiments.get(experimentId);
    if (!experiment || experiment.expiresAt <= Date.now()) {
      experiments.delete(experimentId);
      return res.status(404).json({ error: 'Experiment vypršal alebo neexistuje. Obnovte experiment.' });
    }
    if (experiment.queryCount >= maxQueries) {
      return res.status(429).json({ error: 'Experiment dosiahol limit dotazov. Obnovte experiment.' });
    }

    const { sql, parameters, aggregate, filters } = query;
    const members = new Set(db.prepare(query.membershipSql).pluck().all(...parameters));
    const details = { number: ++experiment.queryCount, aggregate, sql, parameters, filters };
    const rejection = checkRelease(experiment, groups, members, aggregate);
    if (rejection) return res.json({ ...details, allowed: false, rejection });

    const raw = db.prepare(sql).pluck().get(...parameters);
    const { value, applied } = releaseValue(experiment, aggregate, members, raw);
    const checks = [];
    if (aggregate !== 'COUNT') checks.push('fixedGroups');
    if (experiment.protections.minimumGroup !== null) checks.push('minimumGroup');
    if (experiment.protections.similarQueries) checks.push('similarQueries');
    return res.json({ ...details, allowed: true, value, checks, applied });
  });

  router.post('/reset', (req, res) => {
    if (!hasOnlyKeys(req.body, ['experimentId']) || typeof req.body.experimentId !== 'string') {
      return res.status(400).json({ error: 'Chýba platný identifikátor experimentu.' });
    }
    experiments.delete(req.body.experimentId);
    return res.status(204).end();
  });

  return router;
}