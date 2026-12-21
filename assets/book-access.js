(function () {
  const PASSWORD = "hutisko"; // ← změň heslo
  const KEY = "zpevnik_access_granted";

  // Zabraň zobrazení obsahu, dokud se nerozhodne
  document.documentElement.style.display = "none";

  function deny() {
    document.documentElement.innerHTML = `
      <head><title>Přístup odepřen</title></head>
      <body style="font-family:sans-serif;text-align:center;padding:2rem">
        <h2>Přístup odepřen</h2>
        <p>Tento zpěvník je určen pouze pro uzavřenou skupinu.</p>
      </body>`;
    document.documentElement.style.display = "block";
    throw new Error("Access denied");
  }

  // už jednou ověřený přístup
  let __ok=false; try{ __ok = (localStorage.getItem(KEY) === "yes"); }catch(_e){ __ok=false; }
  if (__ok) {
    document.documentElement.style.display = "block";
    window.ZPJInstallOffer?.maybeShowSoon();
    return;
  }

  const entered = prompt("Zadej heslo pro přístup ke zpěvníčku:");

  if (entered === null || entered !== PASSWORD) {
    deny();
  }

  // správné heslo
  try{ localStorage.setItem(KEY, "yes"); }catch(_e){}
  document.documentElement.style.display = "block";
  window.ZPJInstallOffer?.maybeShowSoon();
})();
