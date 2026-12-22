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

// ---------- Top-3-Handlungsempfehlungen (Cockpit, Spezifikation 9.8) ----------

const EMPFEHLUNG_REICHWEITE_TAGE = 5;        // Reichweite unter 5 Tagen: Empfehlung
const EMPFEHLUNG_LADENHUETER_WOCHEN = 3;     // 3 Wochen unter Durchschnitt: Ladenhüter-Tendenz
const EMPFEHLUNG_LADENHUETER_ANTEIL = 0.5;   // weniger als die Hälfte des Durchschnitts

function empfehlungBauen(prioritaet, dringlichkeit, code, text, ziel) {
  return { prioritaet: prioritaet, dringlichkeit: dringlichkeit, code: code, text: text, ziel: ziel };
}

// Tage mit Einzahl oder Mehrzahl, z. B. "1 Tag", "2,5 Tage".
function empfehlungTageText(tage) {
  const gerundet = Math.round(tage * 10) / 10;
  return pruefZahl(tage) + (gerundet === 1 ? " Tag" : " Tage");
}

// Handlungsempfehlungen für das Cockpit, sortiert nach Priorität (1 zuerst),
// bei Gleichstand nach Dringlichkeit (größer zuerst), dann nach Text.
// Die Oberfläche zeigt die ersten drei. Prioritäten:
//   1 MHD läuft in weniger als 14 Tagen ab oder ist abgelaufen
//   2 Bestand unter Mindestbestand oder Reichweite unter 5 Tagen
//   3 Kassendifferenz außerhalb der Toleranz
//   4 Produkt seit 3 Wochen unter Durchschnitt (Ladenhüter-Tendenz)
//   5 Backup überfällig
//   6 Austausch-Empfehlung aus der Fachanalyse (Spezifikation 9.5)
// Eingabe "d": { heute, faecher, produkte, zeilen (Besuchszeilen abgeschlossener Besuche),
//   belegungen (Fachbelegungen, freiwillig), letzteKasse: { differenz, erwartet } oder null,
//   toleranzProzent, toleranzEuro,
//   backup: { faellig, hatteBackup, tageSeit, besucheSeit, tageGrenze, besucheGrenze } }
function empfehlungenErmitteln(d) {
  const heute = d.heute;
  const faecher = (d.faecher || []).slice().sort((a, b) => a.nummer - b.nummer);
  const produkte = d.produkte || [];
  const zeilen = d.zeilen || [];
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const alle = [];

  const faecherNachProdukt = {};
  faecher.forEach((f) => {
    if (f.produkt_id === null || f.produkt_id === undefined || !produktNachId[f.produkt_id]) return;
    if (!faecherNachProdukt[f.produkt_id]) faecherNachProdukt[f.produkt_id] = [];
    faecherNachProdukt[f.produkt_id].push(f.nummer);
  });

  // ----- Priorität 1: MHD läuft in weniger als 14 Tagen ab oder ist abgelaufen -----
  produkte.filter((p) => p.name !== "__TEST__").forEach((p) => {
    const fachNummern = faecherNachProdukt[p.id] || [];
    if (fachNummern.length === 0 && p.aktiv === false) return;
    const meldungen = pruefeMhd(p.name, p.mhd_grob, heute);
    if (meldungen.length === 0) return;
    const tage = tageZwischen(heute, p.mhd_grob);
    const fachText = fachNummern.length > 0
      ? " (Fach " + fachNummern.join(", ") + ")"
      : " (nicht im Automaten)";
    alle.push(empfehlungBauen(1, -tage, "mhd", meldungen[0].text + fachText, "#produkte"));
  });

  // ----- Priorität 2: Bestand unter Mindestbestand oder Reichweite unter 5 Tagen -----
  const tempoNachProdukt = {};
  faecher.forEach((fach) => {
    const p = produktNachId[fach.produkt_id];
    if (!p || p.name === "__TEST__") return;
    if (!(p.id in tempoNachProdukt)) {
      tempoNachProdukt[p.id] = verkaufstempoProTag(zeilen, p.id, heute, 28);
    }
    const tempo = tempoNachProdukt[p.id];
    const bestand = fach.bestand_aktuell;
    const mindest = p.mindestbestand || 0;
    const unterMindest = mindest > 0 && bestand < mindest;
    const reichweite = tempo !== null && tempo > 0 ? bestand / tempo : null;
    const knappReichweite = reichweite !== null && reichweite < EMPFEHLUNG_REICHWEITE_TAGE;
    if (!unterMindest && !knappReichweite) return;

    let text = "Fach " + fach.nummer + " („" + p.name + "“): ";
    if (unterMindest && knappReichweite) {
      text += "Nur noch " + bestand + " Stück im Fach (Mindestbestand " + mindest + "). " +
        "Bei diesem Verkaufstempo reicht der Bestand noch ca. " + empfehlungTageText(reichweite) + ".";
    } else if (unterMindest) {
      text += "Nur noch " + bestand + " Stück im Fach, der Mindestbestand ist " + mindest + ".";
    } else {
      text += "Der Bestand (" + bestand + " Stück) reicht bei diesem Verkaufstempo noch ca. " +
        empfehlungTageText(reichweite) + ".";
    }
    const dringlichkeit = (unterMindest ? mindest - bestand : 0) +
      (knappReichweite ? EMPFEHLUNG_REICHWEITE_TAGE - reichweite : 0);
    alle.push(empfehlungBauen(2, dringlichkeit, "bestand", text, "#besuch"));
  });

  // ----- Priorität 3: Kassendifferenz außerhalb der Toleranz -----
  const kasse = d.letzteKasse;
  if (kasse && typeof kasse.differenz === "number" && typeof kasse.erwartet === "number" &&
      kassendifferenzAuffaellig(kasse.differenz, kasse.erwartet, d.toleranzProzent, d.toleranzEuro)) {
    const grenze = kassentoleranzGrenze(kasse.erwartet, d.toleranzProzent, d.toleranzEuro);
    alle.push(empfehlungBauen(3, Math.abs(kasse.differenz) - grenze, "kassendifferenz",
      "Die Kassendifferenz beim letzten Besuch beträgt " + (kasse.differenz > 0 ? "+" : "−") +
      pruefEuro(Math.abs(kasse.differenz)) + " und ist größer als die Toleranz (" + pruefEuro(grenze) +
      "). Zähle das Geld beim nächsten Besuch noch einmal.", "#protokoll"));
  }

  // ----- Priorität 4: Produkt seit 3 Wochen unter Durchschnitt (Ladenhüter-Tendenz) -----
  const imFach = {};
  faecher.forEach((f) => {
    if (f.produkt_id !== null && f.produkt_id !== undefined) imFach[f.produkt_id] = true;
  });
  const vonTag = tagNummerZuDatum(tagNummer(heute) - (EMPFEHLUNG_LADENHUETER_WOCHEN * 7 - 1));
  const kandidaten = produkte
    .filter((p) => p.name !== "__TEST__" && p.aktiv !== false)
    .map((p) => ({ produkt: p, stueck: verkaufStueckImZeitraum(zeilen, p.id, vonTag, heute) }))
    .filter((k) => imFach[k.produkt.id] || k.stueck > 0);
  if (kandidaten.length >= 2) {
    const durchschnitt = kandidaten.reduce((a, k) => a + k.stueck, 0) / kandidaten.length;
    if (durchschnitt > 0) {
      kandidaten.forEach((k) => {
        if (k.stueck >= EMPFEHLUNG_LADENHUETER_ANTEIL * durchschnitt) return;
        alle.push(empfehlungBauen(4, durchschnitt - k.stueck, "ladenhueter",
          "„" + k.produkt.name + "“ läuft schlecht: In den letzten 3 Wochen nur " + pruefZahl(k.stueck) +
          " Stück verkauft, weniger als die Hälfte des Durchschnitts (" + pruefZahl(durchschnitt) +
          " Stück). Prüfe, ob ein anderes Produkt besser in die Fächer passt.", "#auswertung"));
      });
    }
  }

  // ----- Priorität 5: Backup überfällig -----
  const backup = d.backup;
  if (backup && backup.faellig) {
    const teile = [];
    if (backup.hatteBackup) {
      if (backup.tageSeit !== null && backup.tageSeit > backup.tageGrenze) {
        teile.push("Das letzte Backup ist " + backup.tageSeit + " Tage alt.");
      }
      if (backup.besucheSeit >= backup.besucheGrenze) {
        teile.push("Seit dem letzten Backup " +
          (backup.besucheSeit === 1 ? "gab es 1 Besuch." : "gab es " + backup.besucheSeit + " Besuche."));
      }
    } else {
      teile.push("Noch kein Backup erstellt.");
      if (backup.tageSeit !== null && backup.tageSeit > backup.tageGrenze) {
        teile.push("Der erste Besuch ist " + backup.tageSeit + " Tage her.");
      }
      if (backup.besucheSeit >= backup.besucheGrenze) {
        teile.push("Du hast schon " + backup.besucheSeit + " Besuche gespeichert.");
      }
    }
    alle.push(empfehlungBauen(5, backup.tageSeit !== null ? backup.tageSeit : backup.besucheSeit * 10, "backup",
      "Backup überfällig: " + teile.join(" ") + " Erstelle jetzt ein Backup unter „Mehr“ → „Einstellungen“.",
      "#einstellungen"));
  }

  // ----- Priorität 6: Austausch-Empfehlung aus der Fachanalyse (Spezifikation 9.5) -----
  const analyse = fachanalyseErmitteln(zeilen, faecher, produkte, d.belegungen || [], heute);
  analyse.austausch.forEach((f) => {
    alle.push(empfehlungBauen(6, analyse.durchschnittProWoche - f.rohgewinnProWoche, "austausch",
      "„" + f.produktName + "“ in Fach " + f.fachNummer + " bringt nur " + pruefEuro(f.rohgewinnProWoche) +
      " Gewinn pro Woche, ein Austausch könnte sich lohnen. Die Saison (z. B. Schokolade im Sommer) kann eine Rolle spielen; " +
      "die Empfehlung ist nur ein Anhaltspunkt.", "#faecher"));
  });

  alle.sort((a, b) => {
    if (a.prioritaet !== b.prioritaet) return a.prioritaet - b.prioritaet;
    if (a.dringlichkeit !== b.dringlichkeit) return b.dringlichkeit - a.dringlichkeit;
    return a.text.localeCompare(b.text, "de");
  });
  return alle;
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
