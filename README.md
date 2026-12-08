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

Stránka zadania je na `/inference-attack`. Obranné laboratórium ukazuje vplyv ochrany na dostupnosť a presnosť mzdových štatistík. Používa existujúci Node.js, Express, SQLite cez `better-sqlite3` a samostatnú stránku v HTML, CSS a JavaScripte. Databáza `data/inference-attack.sqlite` obsahuje tabuľku `zamestnanci(id, meno, oddelenie, vek, plat)`. Pri inicializácii vznikne 36 fiktívnych záznamov, po 12 v oddeleniach IT, Personalistika a Financie.

Verejný zoznam sprístupňuje ID, meno, oddelenie a vek. Backend vykonáva parametrizované dotazy `COUNT`, `SUM` a `AVG`. Verejný počet môžete filtrovať podľa oddelenia a veku aj vylúčiť jedného zamestnanca. Finančný dotaz musí zahrnúť celé skupiny oddelení rozdelené na vek do 39 rokov a od 40 rokov. Každá pevná skupina musí mať aspoň päť členov. Priame zobrazenie individuálneho platu API nepovoľuje.

### Výučbová simulácia

Sekcia **Výučbová simulácia s fiktívnymi údajmi** vysvetľuje rozdiel súčtov, rekonštrukciu súčtu z priemeru a počtu členov a zmenu zloženia skupiny po vekovom filtrovaní. Vstupy tvoria vymyslené body a počty. Každý príklad obsahuje výpočet a vysvetlenie rizika pre dôvernosť.

### Databázové experimenty

1. **Súčet a priemer za oddelenie.** Spustite scenár v základnom režime, potom v rozšírenom režime so zaokrúhľovaním alebo šumom. V SQL inšpektore porovnajte zverejnené hodnoty za celé IT.
2. **Vekové skupiny.** V základnom režime prejdú oba priemery za celé šesťčlenné skupiny aj verejný počet dvoch zamestnancov. Finančný dotaz na časti skupín server zamietne. Doplnkové minimum 5 zamietne aj dotaz na verejný počet dvoch zamestnancov.
3. **Podobnosť verejných skupín.** Spustite dva dotazy COUNT za Personalistiku. Zapnite obmedzenie podobnosti a zopakujte scenár. Druhý dotaz zamietne serverová kontrola histórie.

Tlačidlo **Spustiť scenár** vykoná všetky jeho dotazy v novom experimente a zobrazí SQL, parametre a výsledky z tohto behu. **Porovnať ochranné opatrenia** spustí ten istý scenár v šiestich samostatných nastaveniach a vysvetlí výsledok každého z nich.

V sekcii **Vlastný agregačný dotaz** sa pod formulárom zobrazí posledný výsledok. Opakované odoslania zdieľajú dočasný kontext, aby mala kontrola podobnosti k dispozícii predchádzajúce povolené skupiny. Zmena ochrany alebo tlačidlo **Obnoviť vlastné dotazy** tento kontext vyčistí.

### Ochranné opatrenia a ich obmedzenia

| Opatrenie | Správanie a obmedzenie |
| --- | --- |
| Minimálna skupina | Nastaviteľné minimum 2 až 10 pre každý dotaz. Veľké skupiny prejdú aj pri aktívnej kontrole. |
| Podobné dotazy | Zamietne skupinu odlišnú o jedného alebo dvoch členov od skôr povolenej skupiny. Platí v rámci experimentu a aj medzi rôznymi agregáciami. |
| Zaokrúhľovanie | Mení finančný výsledok na násobok zvoleného kroku. Výsledok môže byť zhodný s presnou hodnotou. |
| Náhodný šum | Mení finančný výsledok stabilnou odchýlkou pre rovnakú množinu a agregáciu v rámci experimentu. Pri kombinácii sa šum použije pred zaokrúhlením. Nový experiment má vlastné odchýlky. Formálne záruky diferenciálnej súkromnosti presahujú možnosti tejto ukážky. |

[Dokumentácia zadania 4](docs/zadanie4.md) · [Screenshoty zadania 4](docs/screenshots/inference-attack/)
