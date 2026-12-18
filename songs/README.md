# Písničky ve zpěvníčku

Nové písničky s textem a akordy ukládáme do `songs/` ve formátu ChordPro (`.pro`). Tato složka podporuje i soubory Guitar Pro.

## Pravidla pro přidávání písniček

1. **Nejdřív ověř název, interpreta a verzi.** Zkontroluj, že písnička už v katalogu není, i pod alternativním názvem. Když není jasný interpret nebo verze, zeptej se a nevkládej ji naslepo.
2. **Stačí dodat samotný text.** Odstraň z podkladu reklamy a navigaci, zachovej znění a členění písně. Pokud akordy chybějí, dohledáš ověřitelný doprovod pro stejnou verzi. **Akord ani bod jeho změny nikdy nevkládej odhadem**, ani jako označený návrh. Pokud akordy uživatel dodal, zachovej je, pokud nechce opravu či zjednodušení. Když dostupný podklad nestačí k ověření, označ konkrétní místo k ověření a nech ho bez domyšleného akordu. Ověřené ticho označ jako místo bez doprovodu, ne jako neověřený akord.
3. **Nejvýš 40 znaků textu na řádek, včetně mezer a interpunkce.** Hranaté závorky a značky akordů se do délky textu nepočítají. Dlouhé řádky zalamuj v přirozeném místě ve větě nebo hudební frázi. Nenechávej poslední slovo samotné jen kvůli limitu; raději přesuň část sousedního řádku, ale zachovej skutečné členění slok a refrénů. Po zalomení znovu ověř, že každý akord pořád sedí u správného slova nebo slabiky. Zkontroluj i akordy na koncích řádků.
4. **České názvy tónů.** Používej C, cis, D, dis, E, F, fis, G, gis, A, B, H (pak znovu C). České `B` je půltón mezi `A` a `H`. V akordových značkách piš `B` a `H`, ne `Bb` nebo `Hb`; křížky v ChordPro zapisuj `#` (`C#` je cis).
5. **Dvě nezávislá čísla.** Celkové číslo je v katalogu jedinečné. Pokud ho uživatel určí, použij ho, je-li volné. Jinak pokračuj dalším volným číslem v příslušné celkové řadě; neřiď se nejvyšším číslem některé jiné řady. Ve zvoleném zpěvníčku použij další volné pořadové číslo za poslední položkou, pokud uživatel neřekne jinak. Číslo ve zpěvníčku patří do metadat `{songbook: Zpjěvníček 2 | 84}` (příklad); není to celkové číslo. U existující písničky při opravě čísla zachovej funkční odkaz.
6. **Akordy patří nad celý text, ne jen nad první sloku a refrén.** V ChordPro rozepiš doprovod přímo u textu každé sloky, refrénu, bridge, mezihry i závěru. Při každém opakování znovu uveď akordy na správných slovech nebo slabikách. Když akord dál zní, na začátku následujícího řádku ho neopakuj, ani když je celý řádek bez změny. Novou značku uveď jen při skutečné změně nebo při ověřeném novém nástupu po skončení doprovodu. V řádku se změnou patří další akord přesně nad místo změny. Místa skutečně bez doprovodu nech bez akordu; nejasná místa ověř, nevyplňuj je odhadem. Nepoužívej samotné odkazy typu „stejně jako první sloka“, R:, 2× ani značky opakování, kvůli kterým by hráč musel skákat zpět.
7. **Před dokončením zkontroluj živý katalog.** Spusť `node scripts/indexer.js`, zkontroluj obě čísla, délky řádků a zarovnání akordů a ověř, že písnička jde najít a otevřít. Celé texty z cizích webů nestahuj a nezveřejňuj bez svolení či jiného oprávnění.

8. **Po nasazení označ píseň zeleně v Google seznamu.** Zkontroluj všechny její výskyty ve sloupcích Zpěvníček 1, Zpěvníček 2 i Hlahol 1 + 2. Změň jen barvu buňky u potvrzené shody (pozor na stejné názvy různých písní). Píseň v seznamu nedoplňuj automaticky, pokud tam ještě není a uživatel o to nepožádal.

## Povinná hudební kontrola před přidáním

Proveď ji **u každé písně**, i když se importuje celý list nebo zpěvníček:

1. Najdi stejnou zpívanou verzi a doprovod. Projdi sloky, refrény i mezihry od začátku do konce. Před zveřejněním projdi i všechna opakování a zkontroluj, že je vyznačen nástup doprovodu a každá skutečná změna, i když některé řádky žádnou změnu nemají. Porovnej **sled i druh akordů** (např. G, G7 a Gm nejsou totéž) a ověř, že v opakování nic nechybí. U odlišných aranží nekombinuj doprovody naslepo.
2. **Ověř každou skutečnou změnu akordu na konkrétní době a slabice.** Pokud jsou k dispozici noty, čti takt, délky not, předtaktí, pomlky a ligatury. Samotná poloha vytištěné značky nad notami ani mezery v internetovém zápisu nejsou důkaz, kam akord patří. Porovnej noty s nahrávkou stejné verze nebo s úplným spolehlivým zápisem. Pokud se zdroje rozcházejí, nepřebírej jeden plošně: pro zvolenou verzi rozhoduje ověřený okamžik změny (v notované verzi podle dob v taktu, u konkrétní nahrávky podle jejího zvuku). Části bez not ověř zvlášť; shodný sled akordů ještě neznamená stejné místo změny v textu.
   - Změnu na zpívané slabice vlož v ChordPro přesně k ní, i doprostřed slova. Změnu na držené slabice označ u jejího doznívání; změnu v pomlce nebo mezihře zapiš samostatně, nepřilepuj ji k dalšímu slovu. Pokračující akord na začátku zalomeného řádku znovu nevypisuj.
   - Znovu projdi zalomené řádky i každé opakování. Přenes opravu do všech míst, kde je stejná, ale u jinak zpívané sloky ověř slabiky znovu. Když změnu nejde ověřit, označ místo k ověření a žádnou značku tam odhadem nevkládej.
3. Při transpozici posuň o stejný počet půltónů všechny akordy i basový tón za lomítkem. Zachovej typ akordu (mol, septima apod.), zamýšlené změny tóniny a český zápis B/H.
4. V náhledu ověř, že značky skutečně sedí nad příslušnou slabikou a text je čitelný i na mobilu. Nejasný akord nebo místo označ k ověření, nejistý doprovod nevydávej za potvrzený. Samotný úspěšný import nebo kontrola formátu tuto kontrolu nenahrazují.

## YouTube nahrávka ke každé nové písni

1. U každé nové písně, i při hromadném importu, vyhledej veřejnou nahrávku přímo na YouTube. Přednost má oficiální kanál interpreta, souboru nebo vydavatele. Když není k dispozici, použij jinou spolehlivě ověřenou nahrávku.
2. Ověř, že video odpovídá skladbě a zvolené verzi (název, interpret nebo tradice, jazyk a zpívaný text); u stejně pojmenovaných písní nehádej. Dej přednost samostatné nahrávce před směsí nebo návodem. Zkontroluj, že je veřejná a jde přehrát ve vloženém přehrávači, ne pouze na YouTube.
3. Připiš video ID ke správnému katalogovému ID do `data/song-videos.json`, ostatní videa neměň. Na webu ověř, že se otevře správný záznam. Pokud spolehlivá shoda není nebo vložení není povolené, nepřiřazuj náhodné video: ponech hledání a zapiš píseň do `data/song-videos-unmatched.json` k ověření. Nahrávka může být v jiné tónině; kvůli videu neměň schválené akordy ani posouvání textu.

## Sloky, refrény a mezihry na obrazovce

Odděl přirozené části jedním prázdným řádkem. Do znějícího textu nepiš
`Sloka`, `R:` ani `Bridge`; barvy při zobrazení tyto popisky nahrazují.
Posloupnost při zobrazení není závislá na podbarvení. Jestliže automatické
členění nesedí, upřesni blok v `data/song-section-overrides.json` nebo
použij neviditelné ChordPro značky `{start_of_chorus}` / `{end_of_chorus}`
(obdobně `verse`, `bridge` nebo `intro` / `outro`). Po změně spusť
`node scripts/index-song-sections.js`. Na soubor bez odpovídajícího otisku
se příruční mapování nepoužije, aby po úpravě nevznikly posunuté barvy.
