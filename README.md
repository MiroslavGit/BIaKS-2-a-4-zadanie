# Bezpečnostné laboratórium BIaKS

Laboratórium spája dve zadania predmetu BIaKS v jednej lokálnej aplikácii. Každá časť má vlastnú stránku a SQLite databázu.

## Spustenie oboch častí

Požiadavky: **Node.js 22 alebo novší**, npm a webový prehliadač. V priečinku `zadanie 2 a 4` spustite:

```powershell
npm install
npm start
```

Otvorte **http://localhost:3000** a kliknite na **Otvoriť** pri vybranom zadaní. Server počúva iba na `127.0.0.1:3000`; ukončíte ho cez `Ctrl+C`. Ak PowerShell blokuje `npm.ps1`, používajte namiesto `npm` príkaz `npm.cmd`.

## Časť 1 – Zadanie 2 (SQL injekcia)

Stránka zadania je na `/sql-injection`. Na skutočnej SQLite databáze demonštruje výpis účtov a hesiel, cielené obídenie prihlasovania a neoprávnenú zmenu hesla. Používa jeden formulár, prepínač Zraniteľný/Zabezpečený a SQL inšpektor.

Databáza `data/sql-injection.sqlite` sa vytvorí automaticky. Obsahuje iba syntetické účty `admin/admin123`, `student/student123` a `guest/guest123`. Čitateľné heslá slúžia výhradne na školskú demonštráciu, nie na produkčné použitie.

### Demonštrácia

1. Vyberte **Zraniteľný**, načítajte **Bežné prihlásenie** a kliknite na **Prihlásiť sa**. Prihlásenie uspeje. **Nesprávne heslo** bude zamietnuté.
2. **Obídenie prihlásenia** po kliknutí na **Prihlásiť sa** vypíše všetky účty vrátane uložených hesiel. **Cielené obídenie prihlásenia** vráti len účet admin a jeho skutočné heslo. `wrong-password` je vstup útočníka; SELECT heslo nemení.
3. **Zmena hesla** vyplní do poľa Používateľské meno celý payload obsahujúci `UPDATE`. Kliknite na rovnaké **Prihlásiť sa**: vložený príkaz zmení heslo účtu student na `changed123`.
4. Na overenie načítajte **Bežné prihlásenie**, zmeňte heslo na `changed123` a prihláste sa ako student. Pôvodné `student123` nebude fungovať, kým nepoužijete reset.
5. Pri každom útoku prepnite na **Zabezpečený** a odošlite rovnaké vstupy. Všetky tri útoky budú odmietnuté. Zabezpečený vždy vykoná iba parametrizovaný prihlasovací SELECT; celý payload je hodnota username.

| Útok | Používateľské meno | Heslo |
| --- | --- | --- |
| Obídenie prihlásenia | `' OR 1=1 --` | `anything` |
| Cielené obídenie prihlásenia | `admin' --` | `wrong-password` |
| Zmena hesla | `'; UPDATE users SET password = 'changed123' WHERE username = 'student'; --` | `anything` |

Karty iba vyplnia formulár. Všetky príklady používajú to isté tlačidlo Prihlásiť sa a ten istý endpoint pre zvolený režim. Backend vždy zostaví rovnaký prihlasovací SELECT. Pri treťom útoku vstup ukončí SELECT bodkočiarkou a pridá vlastný UPDATE; žiadny UPDATE sa nevytvára podľa vybranej karty. Meno aj nové heslo môžete zmeniť priamo v payloade.

Jeden SELECT sa vykoná cez `.all()`. Na dva príkazy SQLite potrebuje `.exec()`, ktorému aplikácia odovzdá presne celý SQL z inšpektora. Laboratórium povoľuje iba obmedzenú dávku pôvodného SELECT a jedného UPDATE hesla v tabuľke users s podmienkou na jedno meno; ostatné zápisy a deštruktívne príkazy odmieta. Inšpektor po dávke ukáže skutočný počet dotknutých riadkov a stav účtov.

### Reset databázy

Použite tlačidlo **Obnoviť databázu** alebo:

```powershell
npm run reset-db
```

Reset obnoví tri pôvodné účty. Bežný reštart servera zachová existujúce údaje.

[Screenshoty zadania 2](docs/screenshots/sql-injection/)

## Časť 2 – Zadanie 4 (Inferenčný útok)

Stránka `/inference-attack` demonštruje, ako sa z povolených skupinových agregácií nad výlučne fiktívnymi údajmi môže odvodiť individuálna hodnota. Projekt používa existujúci Node.js, Express, SQLite cez `better-sqlite3` a HTML, CSS a JavaScript.

Databáza `data/inference-attack.sqlite` obsahuje tabuľku `zamestnanci(id, meno, oddelenie, vek, plat)` s 36 syntetickými zamestnancami (12 v každom z troch oddelení). Verejný zoznam obsahuje iba ID, meno, oddelenie a vek.

### Tri výučbové scenáre

1. Rozdiel súčtov platov – dve skupinové finančné agregácie.
2. Odvodenie platu z priemerov – štyri dotazy COUNT a AVG; súčty vznikajú výpočtom z počtu a priemeru.
3. Inferencia pomocou vekového filtra – dve skupinové agregácie nad menšími vekovými skupinami.

Vyberte scenár, nastavte režim **Bez ochrany (demo)** a stlačte **Spustiť útok**. SQL inšpektor zobrazí skutočne vykonané dotazy, parametre a zverejnené výsledky. Výsledkový panel zobrazí matematický výpočet, odvodenú fiktívnu hodnotu, odhad alebo dôvod blokovania. Žiadny scenár nevykonáva individuálny dotaz na plat.

Všetky výučbové scenáre aj vlastné agregačné dotazy používajú jedinú databázu `data/inference-attack.sqlite` a existujúce databázové spojenie. Nevytvára sa druhá databáza. Pred výučbovým behom sa v čítacej transakcii overí zhoda údajov s pôvodnými 36 fiktívnymi záznamami. Pri nezhode sa scenár nespustí. API výučbovej ukážky prijíma iba identifikátor jedného z troch pevných scenárov a nastavenie opatrení; neprijíma vlastné filtre, SQL, cieľ ani cestu k databáze. Databázové údaje sa počas experimentu nemenia.

Zapnite **S ochranou**, vyberte opatrenie a experiment zopakujte. Tlačidlo **Porovnať ochranné opatrenia** vykoná rovnaký scenár v šiestich samostatných nastaveniach. Výsledky pochádzajú z aktuálnych SQLite dotazov a následných výpočtov; nie sú statickými odpoveďami.

| Opatrenie | Správanie a obmedzenie |
| --- | --- |
| Minimálna skupina | Predvolené minimum 5 zamestnancov. Blokuje malé skupiny, nie všetky rozdiely veľkých skupín. |
| Podobné dotazy | Zamieta skupiny, ktoré sa od predtým povolenej skupiny líšia len o jedného alebo dvoch členov. Stav sa udržiava iba v rámci konkrétneho experimentu. |
| Zaokrúhľovanie | Mení zverejnené SUM a AVG na násobok zvoleného kroku. Výsledok inferencie sa označí ako odhad. |
| Náhodný šum | Mení SUM a AVG stabilnou odchýlkou v rámci jedného experimentu. Pri kombinácii sa šum použije pred zaokrúhlením. Nejde o formálnu diferenciálnu súkromnosť. |

### Vlastný agregačný dotaz

Manuálny formulár používa bežné chránené API nad `data/inference-attack.sqlite`. Zachováva pravidlo pevných skupín podľa oddelenia a veku (do 39 rokov alebo od 40 rokov). Každá skupina musí mať aspoň päť členov. Vybrané doplnkové ochrany sa uplatňujú tiež. API nepovoľuje priamy dotaz na individuálny plat a nikdy neposiela platy v zozname zamestnancov. Opakované vlastné dotazy zdieľajú dočasný kontext; obnovením vlastných dotazov sa vyčistí.

### Orientácia v kóde

- `src/modules/inference-attack/scenarios.js` – pevné výučbové experimenty, výpočty a hodnotenie výsledku.
- `src/modules/inference-attack/protections.js` – ochrany bežného API a úprava publikovaných agregácií.
- `src/modules/inference-attack/aggregates.js` – validácia a parametrizované agregačné SQL dotazy.
- `src/modules/inference-attack/routes.js` – API, samostatný endpoint výučbových scenárov.
- `public/inference-attack.js` – ovládanie a požiadavky API.
- `public/inference-results.js` – zobrazenie SQL inšpektora, výpočtu a porovnania.

Výučbové experimenty sú určené výhradne na lokálnu demonštráciu s fiktívnymi údajmi. Nie sú určené na analýzu skutočných miezd alebo externých systémov. Pôvodné screenshoty zadania 4 môžu zobrazovať staršie rozhranie.
