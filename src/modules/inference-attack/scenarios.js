// Všetky príklady skúšajú pravidlá zverejňovania skupinových štatistík.
export const scenarios = [
  {
    id: 'department',
    name: 'Súčet a priemer za oddelenie',
    description: 'Dve rôzne štatistiky nad rovnakou skupinou v oddelení IT ukážu účinok zaokrúhľovania a šumu.',
    queries: [
      { label: 'Súčet za celé IT', aggregate: 'SUM', filters: { department: 'IT' } },
      { label: 'Priemer za celé IT', aggregate: 'AVG', filters: { department: 'IT' } },
    ],
  },
  {
    id: 'age-groups',
    name: 'Vekové skupiny',
    description: 'Porovnajte priemery za pevné vekové skupiny a účinok minimálnej veľkosti na malý verejný počet.',
    queries: [
      { label: 'Financie do 39 rokov', aggregate: 'AVG', filters: { department: 'Financie', maxAge: 39 } },
      { label: 'Financie od 40 rokov', aggregate: 'AVG', filters: { department: 'Financie', minAge: 40 } },
      { label: 'Financie od 30 do 54 rokov', aggregate: 'AVG', filters: { department: 'Financie', minAge: 30, maxAge: 54 } },
      { label: 'Počet vo financiách od 45 do 58 rokov', aggregate: 'COUNT', filters: { department: 'Financie', minAge: 45, maxAge: 58 } },
    ],
  },
  {
    id: 'similarity',
    name: 'Podobnosť verejných skupín',
    description: 'Dva dotazy COUNT nad skupinami rôznej veľkosti otestujú históriu na verejných údajoch o veku.',
    queries: [
      { label: 'Počet v personalistike', aggregate: 'COUNT', filters: { department: 'Personalistika' } },
      { label: 'Počet v personalistike od 28 do 59 rokov', aggregate: 'COUNT', filters: { department: 'Personalistika', minAge: 28, maxAge: 59 } },
    ],
  },
];
