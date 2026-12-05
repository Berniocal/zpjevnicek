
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

U skladby s textem ve formátu ChordPro rozbal **Posun podle zpěvu**. Pro češtinu je výchozí režim přímého sledování známého textu: [FastConformer CTC Small](https://huggingface.co/comodoro/stt_cs_fastconformer_ctc_small), autor Vojtěch Drábek, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Váhy se načítají beze změny. Režim používá vlastní implementaci CTC hledání v textu, nejde o stejný trénovaný model jako na Akordy Kytary.cz. Whisper zůstává volitelný pro češtinu a pro další dostupné jazyky. První tlačítko načte rozpoznávač (české sledování asi 32 MB, Whisper přesnější asi 100 MB, úsporný asi 65 MB včetně běhových souborů). Teprve samostatným zapnutím mikrofonu se začne živě poslouchat. Na kartách bez textu se ovládání nezobrazuje.

Záznam se neposílá na server, není nahráván do souboru a nepřepisuje se do uloženého nastavení. První načtení vyžaduje internet; lokální model a knihovna se ukládají do cache podle možností zařízení. Posouvání je zkušební: přesnost záleží na výslovnosti, hluku, doprovodu a výkonu zařízení. Posun začíná na prvním řádku a postupuje po jednom řádku, jakmile se ve zvuku najde část následujícího. Přeskočit jinam jde klepnutím na řádek. Stav rozlišuje ticho na vstupu, probíhající rozpoznání a chybějící shodu s řádkem. Při skrytí stránky se mikrofon vypne.

## Odkazové položky

Soubor v `songs/` může obsahovat pouze značky `{title: …}`, `{artist: …}`, `{source: https://…}` a `{songbook: … | číslo}`. Taková skladba odkazuje na původní zápis, neobsahuje jeho kopii a pro otevření odkazu potřebuje internet. Pro automatické posouvání musí být text písničky přímo v aplikaci.
