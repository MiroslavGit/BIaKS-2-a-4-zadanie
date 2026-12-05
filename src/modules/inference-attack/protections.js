import { randomInt } from 'node:crypto';
import { hasOnlyKeys } from './aggregates.js';

const protectedGroupMinimum = 5;

export function fixedGroups(employees) {
  const groups = new Map();
  for (const { id, oddelenie, vek } of employees) {
    const key = JSON.stringify([oddelenie, vek < 40]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  return [...groups.values()];
}

export function parseProtections(body) {
  if (!hasOnlyKeys(body, ['minimumGroup', 'similarQueries', 'rounding', 'noise'])) return null;
  const { minimumGroup = null, similarQueries = false, rounding = null, noise = null } = body;
  if (minimumGroup !== null && (!Number.isInteger(minimumGroup) || minimumGroup < 2 || minimumGroup > 10)) return null;
  if (typeof similarQueries !== 'boolean') return null;
  if (rounding !== null && ![50, 100, 500, 1000].includes(rounding)) return null;
  if (noise !== null && ![50, 100, 200, 500].includes(noise)) return null;
  return { minimumGroup, similarQueries, rounding, noise };
}

export function checkRelease(experiment, groups, members, aggregate) {
  const { minimumGroup, similarQueries } = experiment.protections;
  if (minimumGroup !== null && members.size < minimumGroup) {
    return { code: 'minimumGroup', message: `Skupina nespĺňa nastavené minimum ${minimumGroup} zamestnancov.` };
  }

  if (aggregate !== 'COUNT') {
    let covered = 0;
    for (const group of groups) {
      const selected = group.filter((id) => members.has(id)).length;
      if (selected === group.length && group.length >= protectedGroupMinimum) covered += selected;
    }
    if (covered !== members.size) {
      return {
        code: 'fixedGroups',
        message: 'Finančný dotaz musí zahrnúť celé skupiny podľa oddelenia a veku (do 39 rokov alebo od 40 rokov). Každá skupina musí mať aspoň päť členov.',
      };
    }
  }

  if (similarQueries) {
    for (const previous of experiment.history.values()) {
      let difference = 0;
      for (const id of members) if (!previous.has(id)) difference++;
      for (const id of previous) if (!members.has(id)) difference++;
      if (difference === 1 || difference === 2) {
        return { code: 'similarQueries', message: 'Skupina sa od predchádzajúceho povoleného dotazu líši iba o jedného alebo dvoch zamestnancov.' };
      }
    }
  }
  return null;
}

export function releaseValue(experiment, aggregate, members, value) {
  const key = JSON.stringify([...members]);
  experiment.history.set(key, members);
  const applied = [];
  if (aggregate === 'COUNT' || value === null) return { value, applied };

  const { noise, rounding } = experiment.protections;
  if (noise !== null) {
    const noiseKey = `${aggregate}:${key}`;
    if (!experiment.noise.has(noiseKey)) {
      experiment.noise.set(noiseKey, randomInt(-noise, noise + 1));
    }
    value += experiment.noise.get(noiseKey);
    applied.push('noise');
  }
  if (rounding !== null) {
    value = Math.round(value / rounding) * rounding;
    applied.push('rounding');
  }
  return { value, applied };
}
