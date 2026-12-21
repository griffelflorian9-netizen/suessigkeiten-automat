// Plausibilitätsprüfungen für einen Besuch (Spezifikation Abschnitt 8).
//
// Wie analytics.js enthält diese Datei nur Rechnungen und Regeln, keine Datenbank und keine Oberfläche.
// Sie braucht analytics.js (muss vorher geladen sein).
//
// Jede Prüfung gibt eine Liste von Meldungen zurück: { stufe, code, text }
//   stufe "fehler"  = Speichern nicht möglich, die Zahlen können so nicht stimmen
//   stufe "warnung" = auffällig; Speichern ist nach einer Rückfrage möglich
//   stufe "hinweis" = nur zur Information (z. B. Mindestbestand, MHD)

const MHD_WARNTAGE = 14;                    // MHD in weniger als 14 Tagen: Hinweis
const VERKAUF_HOCH_FAKTOR = 3;              // mehr als das Dreifache des bisherigen Durchschnitts: Warnung
const VERKAUF_HOCH_MINDESTMENGE = 3;        // erst ab 3 verkauften Stück prüfen (sonst zu viele Fehlalarme)
const ZUKUNFT_TOLERANZ_MINUTEN = 5;         // so viel Abweichung der Geräteuhr ist in Ordnung
const SCHWUND_GRUENDE = ["abgelaufen", "beschädigt", "Sonstiges"];   // erlaubte Gründe für Schwund

function pruefMeldung(stufe, code, text) {
  return { stufe: stufe, code: code, text: text };
}

// Hilfen für die Texte
function pruefEuro(betrag) {
  return betrag.toFixed(2).replace(".", ",") + " €";
}

function pruefZahl(zahl) {
  return String(Math.round(zahl * 10) / 10).replace(".", ",");
}

function pruefDatum(iso) {
  const t = String(iso).slice(0, 10).split("-");
  return t.length === 3 ? t[2] + "." + t[1] + "." + t[0] : String(iso);
}

// Bestand größer als Kapazität: gezählt, oder nach dem Auffüllen.
function pruefeBestandKapazitaet(fachNr, ist, auffuellung, kapazitaet) {
  if (ist > kapazitaet) {
    return [pruefMeldung("fehler", "ist-ueber-kapazitaet",
      "Fach " + fachNr + ": Gezählt sind " + ist + " Stück, das Fach fasst aber nur " + kapazitaet + ".")];
  }
  if (ist + auffuellung > kapazitaet) {
    return [pruefMeldung("fehler", "auffuellung-ueber-kapazitaet",
      "Fach " + fachNr + ": Nach dem Auffüllen lägen " + (ist + auffuellung) + " Stück im Fach, es fasst aber nur " + kapazitaet + ".")];
  }
  return [];
}

// Negativer Verkauf: mehr gezählt als erwartet (und nach Abzug von Schwund).
function pruefeNegativerVerkauf(fachNr, rohVerkauf) {
  if (rohVerkauf >= 0) return [];
  return [pruefMeldung("warnung", "negativer-verkauf",
    "Fach " + fachNr + ": Du hast " + (-rohVerkauf) + " Stück mehr gezählt als erwartet. Der Verkauf wird mit 0 gerechnet. " +
    "Zählfehler oder vergessene Auffüllung?")];
}

// Verkauf unrealistisch hoch: mehr als das Dreifache des bisherigen Durchschnitts (pro Tag verglichen).
// Ohne bekannten Durchschnitt (erster Besuch) wird nicht geprüft.
function pruefeVerkaufHoch(fachNr, verkauf, tage, durchschnittProTag) {
  if (durchschnittProTag === null || durchschnittProTag === undefined || durchschnittProTag <= 0) return [];
  if (verkauf < VERKAUF_HOCH_MINDESTMENGE) return [];
  const proTag = verkauf / Math.max(1, tage);
  if (proTag <= VERKAUF_HOCH_FAKTOR * durchschnittProTag) return [];
  return [pruefMeldung("warnung", "verkauf-hoch",
    "Fach " + fachNr + ": " + verkauf + " Stück verkauft. Das ist mehr als das Dreifache des bisherigen Durchschnitts " +
    "(bisher etwa " + pruefZahl(durchschnittProTag) + " Stück pro Tag, jetzt " + pruefZahl(proTag) + "). Bitte die Zählung prüfen.")];
}

// Kassendifferenz größer als die Toleranz (Standard 5 % oder 2 €, der größere Wert zählt).
function pruefeKassendifferenz(differenz, erwartet, toleranzProzent, toleranzEuro) {
  if (!kassendifferenzAuffaellig(differenz, erwartet, toleranzProzent, toleranzEuro)) return [];
  const grenze = kassentoleranzGrenze(erwartet, toleranzProzent, toleranzEuro);
  return [pruefMeldung("warnung", "kassendifferenz",
    "Die Kassendifferenz beträgt " + (differenz > 0 ? "+" : "−") + pruefEuro(Math.abs(differenz)) +
    " und ist damit größer als die Toleranz von " + pruefEuro(grenze) + ". Bitte zähle das Geld noch einmal.")];
}

// Datum des Besuchs: nicht in der Zukunft und nicht vor dem vorigen Besuch.
// besuchZeitMs / jetztMs: Zeitpunkte in Millisekunden; besuchTag / vorigerTag: "JJJJ-MM-TT".
function pruefeBesuchsdatum(besuchZeitMs, jetztMs, besuchTag, vorigerTag) {
  const meldungen = [];
  if (besuchZeitMs > jetztMs + ZUKUNFT_TOLERANZ_MINUTEN * 60000) {
    meldungen.push(pruefMeldung("fehler", "datum-zukunft",
      "Der Besuch hat ein Datum in der Zukunft (" + pruefDatum(besuchTag) + "). Prüfe Datum und Uhrzeit deines Geräts."));
  }
  if (vorigerTag && besuchTag < vorigerTag) {
    meldungen.push(pruefMeldung("fehler", "datum-vor-vorgaenger",
      "Der Besuch (" + pruefDatum(besuchTag) + ") liegt vor dem letzten Besuch (" + pruefDatum(vorigerTag) +
      "). Prüfe Datum und Uhrzeit deines Geräts."));
  }
  return meldungen;
}

// Auffüllung größer als der Lagerbestand (Spezifikation 8 und Schritt 3 des Besuchs).
function pruefeAuffuellungGegenLager(produktName, auffuellSumme, lagerbestand) {
  if (auffuellSumme <= lagerbestand) return [];
  return [pruefMeldung("warnung", "lager-zu-klein",
    "„" + produktName + "“: Du füllst " + auffuellSumme + " Stück auf, im Lager sind laut App aber nur " + lagerbestand + ".")];
}

// Warnungen für Cockpit und Auswertungen: Mindestbestand im Fach und MHD (abgelaufen oder bald).
// Eingabe: faecher (nummer, produkt_id, bestand_aktuell), produkte (id, name, mindestbestand, mhd_grob, aktiv),
// heuteIso ("JJJJ-MM-TT"). Produkte mit dem Namen "__TEST__" werden ignoriert.
// Ergebnis: Liste mit { art, stufe, code, text, produktId, ... }
// Reihenfolge: MHD abgelaufen, MHD bald, dann Mindestbestand. Dasselbe Produkt in mehreren Fächern
// ergibt beim MHD nur eine Meldung (mit allen Fachnummern).
function warnungenErmitteln(faecher, produkte, heuteIso) {
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const meldungen = [];

  const faecherNachProdukt = {};
  faecher
    .filter((f) => f.produkt_id !== null && f.produkt_id !== undefined && produktNachId[f.produkt_id])
    .sort((a, b) => a.nummer - b.nummer)
    .forEach((f) => {
      if (!faecherNachProdukt[f.produkt_id]) faecherNachProdukt[f.produkt_id] = [];
      faecherNachProdukt[f.produkt_id].push(f.nummer);
    });

  // MHD: je Produkt einmal melden. Inaktive Produkte, die in keinem Fach mehr stecken, zählen nicht.
  produkte.filter((p) => p.name !== "__TEST__").forEach((p) => {
    const fachNummern = faecherNachProdukt[p.id] || [];
    if (fachNummern.length === 0 && p.aktiv === false) return;
    const mhd = pruefeMhd(p.name, p.mhd_grob, heuteIso);
    if (mhd.length === 0) return;
    const fachText = fachNummern.length > 0
      ? " (Fach " + fachNummern.join(", ") + ")"
      : " (nicht im Automaten)";
    mhd.forEach((m) => meldungen.push({
      art: "mhd", stufe: m.stufe, code: m.code, text: m.text + fachText,
      produktId: p.id, fachNummern: fachNummern
    }));
  });

  // Mindestbestand: gilt für den Bestand im Fach.
  faecher
    .filter((f) => f.produkt_id !== null && f.produkt_id !== undefined && produktNachId[f.produkt_id])
    .sort((a, b) => a.nummer - b.nummer)
    .forEach((f) => {
      const p = produktNachId[f.produkt_id];
      const mindest = p.mindestbestand || 0;
      if (mindest <= 0 || f.bestand_aktuell >= mindest) return;
      meldungen.push({
        art: "mindestbestand", stufe: "warnung", code: "mindestbestand",
        text: "Fach " + f.nummer + " („" + p.name + "“): Nur noch " + f.bestand_aktuell +
          " Stück im Fach, der Mindestbestand ist " + mindest + ".",
        produktId: p.id, fachNummer: f.nummer
      });
    });

  const gruppe = (m) => (m.code === "mhd-abgelaufen" ? 0 : m.code === "mhd-bald" ? 1 : 2);
  return meldungen.sort((a, b) => {
    const unterschied = gruppe(a) - gruppe(b);
    return unterschied !== 0 ? unterschied : a.text.localeCompare(b.text, "de");
  });
}

// Schwund größer als der Bestand, aus dem er entnommen wird (Fach oder Lager).
// Im Besuch verhindert die Eingabe zu große Mengen; im Lager ist es eine Warnung mit Rückfrage.
function pruefeSchwundGegenBestand(ortBezeichnung, produktName, schwundMenge, bestand) {
  if (schwundMenge <= bestand) return [];
  return [pruefMeldung("warnung", "schwund-zu-hoch",
    "„" + produktName + "“: Du willst " + schwundMenge + " Stück Schwund buchen, " + ortBezeichnung +
    " sind laut App aber nur " + bestand + " Stück.")];
}

// Mindestbestand: Wie viel liegt nach dem Auffüllen im Fach?
function pruefeMindestbestand(fachNr, produktName, bestandNachher, mindestbestand) {
  if (bestandNachher >= mindestbestand) return [];
  return [pruefMeldung("hinweis", "mindestbestand",
    "Fach " + fachNr + " („" + produktName + "“): Danach liegen nur " + bestandNachher +
    " Stück im Fach, der Mindestbestand ist " + mindestbestand + ".")];
}

// MHD: abgelaufen = Warnung, in weniger als 14 Tagen = Hinweis. Ohne MHD wird nichts geprüft.
function pruefeMhd(produktName, mhdIso, heuteIso) {
  if (!mhdIso) return [];
  const tage = tageZwischen(heuteIso, mhdIso);
  if (tage < 0) {
    return [pruefMeldung("warnung", "mhd-abgelaufen",
      "„" + produktName + "“: Das MHD (" + pruefDatum(mhdIso) + ") ist seit " + (-tage) +
      (tage === -1 ? " Tag" : " Tagen") + " abgelaufen. Bitte prüfe die Ware im Automaten und im Lager.")];
  }
  if (tage < MHD_WARNTAGE) {
    return [pruefMeldung("hinweis", "mhd-bald",
      "„" + produktName + "“: Das MHD (" + pruefDatum(mhdIso) + ") läuft " +
      (tage === 0 ? "heute" : tage === 1 ? "morgen" : "in " + tage + " Tagen") + " ab.")];
  }
  return [];
}

// Alles zusammen für einen Besuch. "d" hat diese Felder:
//   besuchZeitMs, jetztMs, besuchTag, vorigerTag (oder null), heute
//   kasse: { differenz, erwartet, toleranzProzent, toleranzEuro }
//   lager (freiwillig): Liste mit { produktName, auffuellSumme, bestand }
//   posten: Liste mit { fachNummer, produktId, produktName, kapazitaet, ist, auffuellung, rohVerkauf,
//                       verkauf, tage, durchschnittProTag, mindestbestand, mhd }
// Ergebnis: alle Meldungen, Fehler zuerst, dann Warnungen, dann Hinweise.
function besuchPruefen(d) {
  const alle = [];
  alle.push(...pruefeBesuchsdatum(d.besuchZeitMs, d.jetztMs, d.besuchTag, d.vorigerTag));

  const mhdGeprueft = {};
  d.posten.forEach((p) => {
    alle.push(...pruefeBestandKapazitaet(p.fachNummer, p.ist, p.auffuellung, p.kapazitaet));
    alle.push(...pruefeNegativerVerkauf(p.fachNummer, p.rohVerkauf));
    alle.push(...pruefeVerkaufHoch(p.fachNummer, p.verkauf, p.tage, p.durchschnittProTag));
    alle.push(...pruefeMindestbestand(p.fachNummer, p.produktName, p.ist + p.auffuellung, p.mindestbestand));
    if (!mhdGeprueft[p.produktId]) {          // dasselbe Produkt in zwei Fächern nur einmal melden
      mhdGeprueft[p.produktId] = true;
      alle.push(...pruefeMhd(p.produktName, p.mhd, d.heute));
    }
  });

  alle.push(...pruefeKassendifferenz(d.kasse.differenz, d.kasse.erwartet, d.kasse.toleranzProzent, d.kasse.toleranzEuro));

  // Lager (nur gefüllt, wenn die Lagerprüfung eingeschaltet ist): [{ produktName, auffuellSumme, bestand }]
  (d.lager || []).forEach((l) => {
    alle.push(...pruefeAuffuellungGegenLager(l.produktName, l.auffuellSumme, l.bestand));
  });

  const rang = { fehler: 0, warnung: 1, hinweis: 2 };
  return alle.sort((a, b) => rang[a.stufe] - rang[b.stufe]);
}
