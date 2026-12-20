// PIN-Logik. Hier steht nur das Rechnen und Speichern, keine Oberfläche.
// Die PIN wird nie im Klartext gespeichert, sondern als "Hash" (Fingerabdruck der PIN).
// Wichtig: Das ist ein Sichtschutz, keine echte Verschlüsselung der Daten.

const PIN_MIN_LAENGE = 4;
const PIN_MAX_LAENGE = 6;
const PIN_MAX_FEHLVERSUCHE = 5;
const PIN_WARTEZEIT_START_SEKUNDEN = 30;   // erste Sperre: 30 Sekunden, dann jeweils doppelt so lang
const PIN_WARTEZEIT_MAX_SEKUNDEN = 300;    // höchstens 5 Minuten
const PIN_HASH_DURCHGAENGE = 150000;

function pinFormGueltig(pin) {
  return /^[0-9]{4,6}$/.test(pin);
}

function bytesZuHex(bytes) {
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hexZuBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

async function pinHashBerechnen(pin, saltHex, durchgaenge) {
  const kodierer = new TextEncoder();
  const schluessel = await crypto.subtle.importKey("raw", kodierer.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hexZuBytes(saltHex), iterations: durchgaenge, hash: "SHA-256" },
    schluessel,
    256
  );
  return bytesZuHex(bits);
}

async function pinIstGesetzt() {
  const gespeichert = await einstellungLesen("pin_hash");
  return !!gespeichert;
}

async function pinSetzen(pin) {
  if (!pinFormGueltig(pin)) {
    throw new Error("Die PIN muss aus 4 bis 6 Ziffern bestehen.");
  }
  const salt = bytesZuHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pinHashBerechnen(pin, salt, PIN_HASH_DURCHGAENGE);
  await einstellungSchreiben("pin_hash", { salt: salt, hash: hash, durchgaenge: PIN_HASH_DURCHGAENGE });
  await einstellungSchreiben("pin_fehlversuche", 0);
  await einstellungSchreiben("pin_sperre_bis", 0);
  await einstellungSchreiben("pin_sperrrunden", 0);
}

// Wie viele Sekunden dauert die Sperre noch? (0 = nicht gesperrt)
async function pinSperreRestSekunden() {
  const bis = await einstellungLesen("pin_sperre_bis");
  const rest = bis - Date.now();
  return rest > 0 ? Math.ceil(rest / 1000) : 0;
}

// Prüft eine eingegebene PIN.
// Ergebnis: { status: "ok" } oder { status: "falsch", uebrig: Zahl } oder { status: "gesperrt", sekunden: Zahl }
async function pinPruefen(pin) {
  const rest = await pinSperreRestSekunden();
  if (rest > 0) {
    return { status: "gesperrt", sekunden: rest };
  }

  const gespeichert = await einstellungLesen("pin_hash");
  if (!gespeichert) {
    return { status: "ok" };
  }

  const hash = await pinHashBerechnen(pin, gespeichert.salt, gespeichert.durchgaenge);
  if (hash === gespeichert.hash) {
    await einstellungSchreiben("pin_fehlversuche", 0);
    await einstellungSchreiben("pin_sperrrunden", 0);
    return { status: "ok" };
  }

  // Falsche PIN
  const fehlversuche = (await einstellungLesen("pin_fehlversuche")) + 1;
  if (fehlversuche >= PIN_MAX_FEHLVERSUCHE) {
    const runden = await einstellungLesen("pin_sperrrunden");
    const sekunden = Math.min(PIN_WARTEZEIT_START_SEKUNDEN * Math.pow(2, runden), PIN_WARTEZEIT_MAX_SEKUNDEN);
    await einstellungSchreiben("pin_fehlversuche", 0);
    await einstellungSchreiben("pin_sperrrunden", runden + 1);
    await einstellungSchreiben("pin_sperre_bis", Date.now() + sekunden * 1000);
    return { status: "gesperrt", sekunden: sekunden };
  }
  await einstellungSchreiben("pin_fehlversuche", fehlversuche);
  return { status: "falsch", uebrig: PIN_MAX_FEHLVERSUCHE - fehlversuche };
}
