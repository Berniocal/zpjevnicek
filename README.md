
# Zpěvník na GitHub Pages

- Čistý statický web (Pages), bez serveru.
- Písně (Guitar Pro) vkládáš tak, že je nahraješ do složky `/songs`.
- GitHub Action po každém commitu přegeneruje `data/songs.json`.
- `index.html` = seznam + hledání + řazení (číslo / název / autor).
- `song.html` = zobrazení + přehrávání (alphaTab).

## Jak zprovoznit
1) **Vytvoř repo** na GitHubu (např. `zpevnik`).  
2) **Nahraj soubory** z této složky do repa (přes *Add file → Upload files* nebo Git).  
3) V *Settings → Pages* zapni GitHub Pages: *Deploy from branch → main → /(root)*.  
4) Vlož první skladbu do `/songs` (třeba `001-wonderwall-oasis.gpx`).  
5) Po doběhnutí GitHub Action otevři `https://<user>.github.io/<repo>/`.

### Pojmenování souborů
`NNN-nazev-pisne-autor.gpx`  
- `NNN` = číslo pro pořadí (volitelné).  
- `nazev-pisne` a `autor` slouží k zobrazení a vyhledávání.

### Poznámky
- Podporované formáty: `.gp, .gp3, .gp4, .gp5, .gpx`.
- Lze rozšířit o YAML s metadaty, nebo Issues → Action → PR (pohodlné vkládání).


## Posun podle zpěvu

U skladby s textem ve formátu ChordPro použij horní tlačítko **Posun podle zpěvu**. Posun podle zpěvu používá český model přímého sledování známého textu: [FastConformer CTC Small](https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small), autor Vojtěch Drábek, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Váhy se načítají beze změny. Režim používá vlastní implementaci CTC hledání v textu, nejde o stejný trénovaný model jako na Akordy Kytary.cz. První klepnutí stáhne model a zpřístupní ikonu mikrofonu vpravo dole. S uloženým modelem horní tlačítko jedním klepnutím aktivuje posun i mikrofon; dalším klepnutím funkci vypne a ikonu skryje. Samotný mikrofon lze kdykoli přepnout ikonou vpravo dole. Pod ozubeným kolečkem koš odstraní český model z tohoto zařízení, nikoli písně. Na kartách bez textu se neposlouchá.

Záznam se neposílá na server, není nahráván do souboru a nepřepisuje se do uloženého nastavení. První načtení vyžaduje internet; lokální model a knihovna se ukládají do cache podle možností zařízení. Posouvání je zkušební: přesnost záleží na výslovnosti, hluku, doprovodu a výkonu zařízení. Posun začíná na prvním řádku. Potvrzený řádek zvýrazní plně, následující předznačí slaběji. Rozpoznávání hledá shodu v dalších třech řádcích a při výrazné, nové shodě může překlenout zmeškaný řádek. Při podobných nebo opakovaných řádcích dává přednost bližší poloze. Po 5 sekundách bez potvrzeného posunu rozšíří hledání na pět a při delší prodlevě postupně až na osmnáct dalších řádků; vzdálenější posun dovolí jen výrazná nová shoda slov. Přeskočit jinam jde klepnutím na řádek. Během zpěvu se v ovládací liště nevypisují průběžné hlášky; ukazatel je přímo v textu. Informace o stahování a případných potížích jsou jen v nastavení posunu. Při skrytí stránky se mikrofon vypne. Při přechodu na jinou skladbu uvnitř zpěvníčku se zapnutý posun předá v téže kartě a poslech se obnoví jen s předem uděleným oprávněním pro mikrofon; při čerstvém otevření aplikace je vypnutý.

Text se při sledování pohybuje plynule. Rychlost se pomalu mění podle toho, jak daleko je označený řádek; po průchodu horní třetinou se pohyb nezastaví, jen zvolní. Zastaví se tak, aby u horního okraje pod lištou zůstal celý předchozí řádek. Zvýraznění řádku je okamžité; kolečko myši nebo dotyk přeruší pohyb. Systémová volba omezení animací má přednost.

U skladby **Srdce jako kníže Rohan** lze v nastavení zkusit společný režim **Zpěv a akordy** (`kytara=spolu`, funguje i původní odkaz `kytara=1`). Posuv vedou potvrzené změny akordů. Stejné akordy za sebou, i přes několik řádků, jsou jeden úsek bez časového odhadu; další odlišný akord označí svůj řádek. Zpěv se kontroluje průběžně, ale polohu upraví až při vynechané nebo nezachycené změně či když kytara ztichne. Bez kytary posouvá podle slov.

## Odkazové položky

Soubor v `songs/` může obsahovat pouze značky `{title: …}`, `{artist: …}`, `{source: https://…}` a `{songbook: … | číslo}`. Taková skladba odkazuje na původní zápis, neobsahuje jeho kopii a pro otevření odkazu potřebuje internet. Pro automatické posouvání musí být text písničky přímo v aplikaci.


V nastavení posunu u skladby **Srdce jako kníže Rohan** lze vyzkoušet také samostatný **posun jen podle akordů** (`kytara=akordy`). Nepoužívá ani nestahuje řečový model. Zapni mikrofon a začni od prvního napsaného akordu; případně klepni na řádek a nastav začátek ručně. Hraj ve stejné tónině, v jaké se akordy zobrazují. Posuv se orientuje podle pořadí stabilně rozpoznaných změn, ne podle samotného opakování téhož akordu. Přes opakování a řádky bez změny dojde až k nejbližšímu odlišnému akordu; označenou mezihru nepřeskakuje. Místní rozpoznávač poslouchá základní durové a mollové akordy a zvuk nikam neposílá.


### Sdílení posuvu s dalšími zařízeními

V dialogu **Sdílení** na stránce písně může hlavní zařízení zapnout **Sdílet i posuv textu**. Každý schválený účastník se může nezávisle rozhodnout volbou **Posouvat text podle hlavního**. Bez zaškrtnutí se dál přepínají písničky, ale text si účastník posouvá sám. Sdílí se číslo aktuálního řádku, ne zvuk, přepis ani poloha v pixelech. To funguje pro zpěv i zkušební posun podle akordů; účastník nepotřebuje mikrofon ani stažený model.
