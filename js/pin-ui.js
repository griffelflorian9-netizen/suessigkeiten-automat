// Oberfläche der PIN-Sperre (Zifferntastatur über der ganzen App).

const SPERRE_NACH_HINTERGRUND_MS = 2 * 60 * 1000; // nach 2 Minuten im Hintergrund sperren

const sperreEl = document.getElementById("sperre");
const sperreTitel = document.getElementById("sperre-titel");
const sperreText = document.getElementById("sperre-text");
const sperrePunkte = document.getElementById("sperre-punkte");
const sperreMeldung = document.getElementById("sperre-meldung");
const sperreAbbrechen = document.getElementById("sperre-abbrechen");
const sperreVergessen = document.getElementById("sperre-vergessen");
const sperreTasten = Array.from(document.querySelectorAll("#sperre .taste"));

// Modus: "entsperren" | "neu1" (neue PIN eingeben) | "neu2" (wiederholen) | "alt" (alte PIN vor Änderung)
let sperreModus = null;
let eingabe = "";
let erstePin = "";
let wartezeitTimer = null;
let ausgeblendetSeit = null;
let aenderungAbbrechbar = false;

function punkteZeichnen() {
  sperrePunkte.textContent = "";
  for (let i = 0; i < PIN_MAX_LAENGE; i++) {
    const punkt = document.createElement("span");
    punkt.className = "punkt" + (i < eingabe.length ? " voll" : "");
    sperrePunkte.appendChild(punkt);
  }
}

function sperreAnzeigen() {
  sperreEl.classList.remove("versteckt");
}

function sperreVerstecken() {
  sperreEl.classList.add("versteckt");
  eingabe = "";
  sperreModus = null;
}

function tastenSperren(gesperrt) {
  sperreTasten.forEach((t) => { t.disabled = gesperrt; });
}

function modusSetzen(modus) {
  sperreModus = modus;
  eingabe = "";
  punkteZeichnen();
  sperreMeldung.textContent = "";
  sperreAbbrechen.hidden = !(aenderungAbbrechbar && modus !== "entsperren");
  sperreVergessen.hidden = !(modus === "entsperren" || modus === "alt");

  if (modus === "entsperren") {
    sperreTitel.textContent = "Süßigkeiten-Automat";
    sperreText.textContent = "Bitte PIN eingeben.";
  } else if (modus === "alt") {
    sperreTitel.textContent = "PIN ändern";
    sperreText.textContent = "Erst die aktuelle PIN eingeben.";
  } else if (modus === "neu1") {
    sperreTitel.textContent = aenderungAbbrechbar ? "Neue PIN" : "PIN festlegen";
    sperreText.textContent = "Wähle eine PIN mit 4 bis 6 Ziffern und tippe auf OK.";
  } else if (modus === "neu2") {
    sperreTitel.textContent = "PIN wiederholen";
    sperreText.textContent = "Gib dieselbe PIN noch einmal ein und tippe auf OK.";
  }
}

// Wartezeit nach zu vielen Fehlversuchen anzeigen (mit Countdown)
function wartezeitAnzeigen(sekunden) {
  clearInterval(wartezeitTimer);
  tastenSperren(true);
  let rest = sekunden;
  const aktualisieren = () => {
    if (rest <= 0) {
      clearInterval(wartezeitTimer);
      tastenSperren(false);
      sperreMeldung.textContent = "";
      return;
    }
    sperreMeldung.textContent = "Zu viele Fehlversuche. Bitte warte noch " + rest + " Sekunden.";
    rest--;
  };
  aktualisieren();
  wartezeitTimer = setInterval(aktualisieren, 1000);
}

async function eingabeBestaetigen() {
  if (!pinFormGueltig(eingabe)) {
    sperreMeldung.textContent = "Die PIN muss aus 4 bis 6 Ziffern bestehen.";
    return;
  }
  const pin = eingabe;

  if (sperreModus === "entsperren" || sperreModus === "alt") {
    const ergebnis = await pinPruefen(pin);
    if (ergebnis.status === "ok") {
      if (sperreModus === "entsperren") {
        sperreVerstecken();
      } else {
        modusSetzen("neu1");
      }
    } else if (ergebnis.status === "gesperrt") {
      eingabe = "";
      punkteZeichnen();
      wartezeitAnzeigen(ergebnis.sekunden);
    } else {
      eingabe = "";
      punkteZeichnen();
      sperreMeldung.textContent = "Falsche PIN. Noch " + ergebnis.uebrig + " Versuche.";
    }
  } else if (sperreModus === "neu1") {
    erstePin = pin;
    modusSetzen("neu2");
  } else if (sperreModus === "neu2") {
    if (pin !== erstePin) {
      erstePin = "";
      modusSetzen("neu1");
      sperreMeldung.textContent = "Die beiden PINs waren verschieden. Bitte noch einmal von vorn.";
      return;
    }
    await pinSetzen(pin);
    erstePin = "";
    aenderungAbbrechbar = false;
    sperreVerstecken();
    document.dispatchEvent(new CustomEvent("pin-gespeichert"));
  }
}

function ziffer(z) {
  if (!sperreModus || eingabe.length >= PIN_MAX_LAENGE) return;
  eingabe += z;
  sperreMeldung.textContent = sperreMeldung.textContent.startsWith("Zu viele") ? sperreMeldung.textContent : "";
  punkteZeichnen();
}

function loeschen() {
  eingabe = eingabe.slice(0, -1);
  punkteZeichnen();
}

function tasteGedrueckt(wert) {
  if (wert === "ok") {
    eingabeBestaetigen();
  } else if (wert === "weg") {
    loeschen();
  } else {
    ziffer(wert);
  }
}

sperreTasten.forEach((taste) => {
  taste.addEventListener("click", () => tasteGedrueckt(taste.dataset.taste));
});

// Tastatur am PC
document.addEventListener("keydown", (ereignis) => {
  if (sperreEl.classList.contains("versteckt") || !sperreModus) return;
  if (ereignis.key >= "0" && ereignis.key <= "9" && ereignis.key.length === 1) {
    if (!sperreTasten[0].disabled) tasteGedrueckt(ereignis.key);
  } else if (ereignis.key === "Backspace") {
    tasteGedrueckt("weg");
  } else if (ereignis.key === "Enter") {
    if (!sperreTasten[0].disabled) tasteGedrueckt("ok");
  }
});

sperreAbbrechen.addEventListener("click", () => {
  aenderungAbbrechbar = false;
  erstePin = "";
  sperreVerstecken();
});

// PIN vergessen: Die App kann nur komplett zurückgesetzt werden.
sperreVergessen.addEventListener("click", async () => {
  const erste = confirm(
    "PIN vergessen?\n\nDie PIN lässt sich nicht wiederherstellen. Du kannst die App nur komplett zurücksetzen. " +
    "Dabei werden ALLE Daten auf diesem Gerät gelöscht. Nur mit einer Backup-Datei kannst du sie danach wieder einspielen.\n\nFortfahren?"
  );
  if (!erste) return;
  const zweite = confirm("Wirklich ALLE Daten unwiderruflich löschen?");
  if (!zweite) return;
  await db.delete();
  location.reload();
});

// Beim Start: PIN festlegen (erster Start) oder entsperren.
async function pinUiStarten() {
  aenderungAbbrechbar = false;
  tastenSperren(false);
  sperreAnzeigen();
  if (await pinIstGesetzt()) {
    modusSetzen("entsperren");
    const rest = await pinSperreRestSekunden();
    if (rest > 0) wartezeitAnzeigen(rest);
  } else {
    modusSetzen("neu1");
  }
}

// Von der Seite aufgerufen: App sofort sperren
async function appSperrenJetzt() {
  if (!(await pinIstGesetzt())) return;
  aenderungAbbrechbar = false;
  sperreAnzeigen();
  modusSetzen("entsperren");
  const rest = await pinSperreRestSekunden();
  if (rest > 0) wartezeitAnzeigen(rest);
}

// Von der Seite aufgerufen: PIN ändern (erst alte PIN, dann neue PIN zweimal)
async function pinAendernStarten() {
  aenderungAbbrechbar = true;
  sperreAnzeigen();
  tastenSperren(false);
  modusSetzen("alt");
  const rest = await pinSperreRestSekunden();
  if (rest > 0) wartezeitAnzeigen(rest);
}

// Fehler beim Start anzeigen, statt dass die Sperre ewig "lädt"
function sperreFehlerAnzeigen(text) {
  sperreTitel.textContent = "Fehler";
  sperreText.textContent = text;
  tastenSperren(true);
}

// Automatisch sperren, wenn die App länger als 2 Minuten im Hintergrund war.
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "hidden") {
    ausgeblendetSeit = Date.now();
  } else if (ausgeblendetSeit !== null) {
    const dauer = Date.now() - ausgeblendetSeit;
    ausgeblendetSeit = null;
    if (dauer >= SPERRE_NACH_HINTERGRUND_MS && sperreEl.classList.contains("versteckt")) {
      await appSperrenJetzt();
    }
  }
});

punkteZeichnen();
