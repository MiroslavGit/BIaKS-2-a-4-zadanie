const operations = new Map([
  ['COUNT', 'COUNT(*)'],
  ['SUM', 'SUM(plat)'],
  ['AVG', 'AVG(plat)'],
]);

export function hasOnlyKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => keys.includes(key));
}

export function prepareAggregate(body, departments, employeeIds) {
  if (!hasOnlyKeys(body, ['aggregate', 'filters', 'experimentId']) || !operations.has(body.aggregate)) {
    return { error: 'Vyberte jednu z povolených agregácií COUNT, SUM alebo AVG.' };
  }

  const filters = body.filters ?? {};
  if (!hasOnlyKeys(filters, ['department', 'minAge', 'maxAge', 'excludeEmployeeId'])) {
    return { error: 'Požiadavka obsahuje nepovolený filter.' };
  }
  const { department = null, minAge = null, maxAge = null, excludeEmployeeId = null } = filters;
  if (department !== null && !departments.has(department)) {
    return { error: 'Vyberte existujúce oddelenie.' };
  }
  const validAge = (age) => age === null || (Number.isInteger(age) && age >= 18 && age <= 100);
  if (!validAge(minAge) || !validAge(maxAge) || (minAge !== null && maxAge !== null && minAge > maxAge)) {
    return { error: 'Zadajte platný vekový interval od 18 do 100 rokov.' };
  }
  if (excludeEmployeeId !== null && !employeeIds.has(excludeEmployeeId)) {
    return { error: 'Vyberte existujúceho zamestnanca.' };
  }

  const clauses = [];
  const parameters = [];
  for (const [clause, value] of [
    ['oddelenie = ?', department],
    ['vek >= ?', minAge],
    ['vek <= ?', maxAge],
    ['id <> ?', excludeEmployeeId],
  ]) {
    if (value === null) continue;
    clauses.push(clause);
    parameters.push(value);
  }

  const from = 'FROM zamestnanci' + (clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '');
  return {
    aggregate: body.aggregate,
    filters: { department, minAge, maxAge, excludeEmployeeId },
    parameters,
    sql: `SELECT ${operations.get(body.aggregate)} AS vysledok ${from};`,
    membershipSql: `SELECT id ${from} ORDER BY id;`,
  };
}
