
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


Při návratu z písničky do seznamu zůstává pozice u otevřené skladby včetně hledání, řazení a vybraného zpěvníku. Při posouvání seznamu dolů se ovládací lišta skryje, krátkým posunem nahoru se opět vysune.

## Automatický posuv

U skladby s textem ve formátu ChordPro použij horní tlačítko **Automatický posuv**. Posun podle zpěvu používá český model přímého sledování známého textu: [FastConformer CTC Small](https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small), autor Vojtěch Drábek, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Váhy se načítají beze změny. Režim používá vlastní implementaci CTC hledání v textu, nejde o stejný trénovaný model jako na Akordy Kytary.cz. Horní tlačítko zapíná posuv a mikrofon a při prvním použití stáhne český model. Dalším klepnutím funkci vypne a ikonu mikrofonu skryje. Samotný mikrofon lze kdykoli přepnout ikonou vpravo dole. Pod ozubeným kolečkem koš odstraní český model z tohoto zařízení, nikoli písně. Na kartách bez textu se neposlouchá.

Záznam se neposílá na server, není nahráván do souboru a nepřepisuje se do uloženého nastavení. První načtení vyžaduje internet; lokální model a knihovna se ukládají do cache podle možností zařízení. Posouvání je zkušební: přesnost záleží na výslovnosti, hluku, doprovodu a výkonu zařízení. Posun začíná na prvním řádku. Potvrzený řádek zvýrazní plně, následující předznačí slaběji. Rozpoznávání hledá shodu v dalších třech řádcích a při výrazné, nové shodě může překlenout zmeškaný řádek. Při podobných nebo opakovaných řádcích dává přednost bližší poloze. Po 5 sekundách bez potvrzeného posunu rozšíří hledání na pět a při delší prodlevě postupně až na osmnáct dalších řádků; vzdálenější posun dovolí jen výrazná nová shoda slov. Přeskočit jinam jde klepnutím na řádek. Během zpěvu se v ovládací liště nevypisují průběžné hlášky; ukazatel je přímo v textu. Informace o stahování a případných potížích jsou jen v nastavení posunu. V tomto prohlížeči se zvlášť pamatuje zapnutí posuvu a mikrofonu. Funguje to při otevření kterékoliv písničky, i ze seznamu nebo playlistu. Mikrofon neposlouchá v seznamu ani na skryté stránce. Posuv respektuje skutečnou viditelnou výšku okna včetně lišt mobilního prohlížeče. Pokud se celý opakovaný refrén nevejde, má viditelnost aktuálního řádku přednost před zachováním začátku opakování; poslední řádek zůstane čitelný i po změně výšky displeje. Zapne se znovu až v otevřené písničce, pokud zůstal povolený v ovládání a prohlížeč už dříve udělil oprávnění. Přepnutí samotného mikrofonu nevypíná posuv.

Text se při sledování pohybuje plynule. Rychlost se pomalu mění podle toho, jak daleko je označený řádek; po průchodu horní třetinou se pohyb nezastaví, jen zvolní. Zastaví se tak, aby u horního okraje pod lištou zůstal celý předchozí řádek. Zvýraznění řádku je okamžité; kolečko myši nebo dotyk přeruší pohyb. Systémová volba omezení animací má přednost.

Režim se nikde nepřepíná. Pokud se hrané akordy shodují se zápisem, vedou posuv; opakovaný stejný akord je jeden úsek bez časového odhadu. Zpěv se kontroluje souběžně a naváže po ztrátě akordové posloupnosti; bez kytary posouvá podle slov. Pro akordy hraj ve stejné tónině, v jaké se zobrazují. Když zápis neobsahuje dost rozpoznatelných akordů nebo má nerozpoznanou značku, posuv se opře o hlas. Na jiný řádek lze přejít klepnutím do textu.

## Odkazové položky

Soubor v `songs/` může obsahovat pouze značky `{title: …}`, `{artist: …}`, `{source: https://…}` a `{songbook: … | číslo}`. Taková skladba odkazuje na původní zápis, neobsahuje jeho kopii a pro otevření odkazu potřebuje internet. Pro automatické posouvání musí být text písničky přímo v aplikaci.


### Sdílení posuvu s dalšími zařízeními

Připojený účastník si může otevřít vlastní píseň nebo seznam, aniž by opustil místnost. Vrátí se na píseň hlavního při jeho novém výběru; při zapnutém sledování i při skutečné změně posuvu či sdíleného vzhledu. Pravidelné obnovování stejné pozice přesměrování nevyvolá. Na konci sdíleného posuvu se účastníkům zobrazí poslední skutečné řádky písně i na kratším displeji; hlavní má prostor posunout se až k poslednímu řádku, i když se mu celá píseň vejde na tablet.

V dialogu **Sdílení** na stránce písně hlavní zařízení ve výchozím stavu nabízí sdílený posuv. Každý schválený účastník má vpravo dole plovoucí nabídku na písni i v seznamu: může se kdykoli vrátit k poslední písni hlavního, zapnout či vypnout **Sledovat posuv, velikost písma a akordy hlavního** a navrhnout píseň (v seznamu ji vybere). Hlavní dostane upozornění na návrhy a může je otevřít nebo zamítnout; návrh sám nepřepne nikomu píseň. Bez zaškrtnutí se dál přepínají písničky, ale text a vzhled si účastník ovládá sám. Sdílí se ruční i automatický posun podle čísla vytištěného řádku a relativní polohy v něm, nikoli pixely, zvuk, přepis ani transpozice. Přizpůsobí se velikost písma, viditelnost a relativní velikost akordů i počet sloupců; odlišná šířka displeje může text jinak zalomit. Účastník může kdykoli transponovat akordy nezávisle, vlastní hodnoty se nepřepisují. Po vypnutí sledování nebo odpojení se obnoví jeho původní zobrazení. Volba účastníka se zachovává při přepínání písní v dané relaci. Při otevření další písně se první zobrazení vykreslí přímo s ověřeným nastavením hlavního; bez dostupného spojení po krátkém čekání funguje vlastní zobrazení. Mikrofon ani stažený model nejsou potřeba. Starší zařízení nadále přepínají písně, případně přijímají původní značku automatického posuvu.


### Kytarová ladička

Ikonka ladičky na konci lišty u transpozice a velikosti písma otevře měření přes mikrofon. Ladička ukazuje okamžitou frekvenci v Hz, cílovou frekvenci a pokyn, zda strunu přitáhnout nebo povolit. Umí automaticky vybrat nejbližší strunu ve standardním ladění E–A–D–G–H–e, nebo lze strunu zvolit ručně. Zvuk zpracovává v zařízení, bez nahrávání a stahování modelu. Po otevření ladičky se posuv pozastaví; po zavření se dříve aktivní posuv obnoví podle uložených nastavení.

## Tisk zpěvníku

Tlačítko **Export do PDF** na úvodní stránce otevře výběr knihy a výchozích nebo uložených transpozic. Export nemění původní zápisy ani uživatelské nastavení. Náhled má pevný formát A5 na výšku. Tlačítko **Stáhnout PDF** vytvoří skutečný soubor A5 přímo na zařízení. Pro tištěnou knihu použij oboustranný tisk po delším okraji; volba kroužkové vazby přidá prostor u vnitřní hrany. Obsah je abecední, skladby ponechávají pořadí zpěvníku. Chybějící místní zápis se zřetelně uvede. Když se dva totožné refrény opakují bezprostředně po sobě, export vytiskne celý refrén jednou jako /: … :/. Refrény oddělené slokou nebo jinou částí vytiskne celé na každém místě. Když se píseň nevejde na jednu stránku, upraví se řádkování a případně se rozdělí do delších úseků, nikoli do osamocených řádků. Dvoustránkové písně začínají na sudé straně a pokračují na následující liché. Pokud by tak vznikla prázdná lichá strana, export ji nejdřív zkusí vyplnit předchozí písní bez změny pořadí. V tisku nejsou nadpisy refrénů, jen případné značky opakování. Export odkazuje na verzované soubory sazby, aby nový export PWA nepoužil starou sazbu z offline cache.

**Upravit písničky** uloží vlastní výběr a pořadí pro PDF do prohlížeče. Z katalogu lze přidávat písně, křížek je pouze vyřadí z výběru a ⋮ umožní tažení nebo zadání nové pozice. Čísla odpovídají pořadí v PDF; obsah zůstává řazený podle názvu. Původní zpěvník se nemění. Upravený výběr nebo vlastní obrázek přidá výchozí dodatek (upraveno); lze zadat jiný název na obálku. Obrázek se zpracuje a uloží jen v zařízení.

Sdílený posuv: stáří serverového časového razítka se na připojeném zařízení ověřuje s korekcí hodin z Firebase (.info/serverTimeOffset). Limit 120 s zůstává; změny se týkají jen platných markerů v připojeném režimu.

### Denní / noční vzhled
V otevřené písni je v nastavení (⚙) volba **Noční / Denní**. Výchozí noční režim zachovává dosavadní vzhled; denní má bílé pozadí a tmavší výchozí akordy. Volba se aplikuje okamžitě a pamatuje se v zařízení i při návratu do seznamu, další písni a offline. Barva akordů se ukládá zvlášť pro každý režim (stávající vlastní noční barva zůstává). Sdílení ani PDF export režim nepřebírají.

### Zalomení textu písní
Při přípravě zápisu zachovávej skutečné umístění akordů. Dlouhé řádky děl na přirozené významové nebo hudební fráze, ideálně před dalším akordem na začátku slov či věty. Limit 40 znaků textu je strop, nikoli cílová délka; preferuj vyvážené, kratší řádky před mechanickým dělením na poslední možné mezeře. Nenechávej na dalším řádku pouze krátký koncový fragment. Kvůli zalomení nepřesouvej změnu akordu na jinou slabiku.
