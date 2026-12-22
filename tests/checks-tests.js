// Testfälle für js/checks.js und den Durchschnitt aus analytics.js.
// Benutzt die Prüf-Hilfen gleich() und wirft() aus analytics-tests.js.

function codes(meldungen) {
  return meldungen.map((m) => m.stufe + ":" + m.code);
}

const JETZT = Date.UTC(2026, 11, 20, 12, 0, 0);   // 20.12.2026, 12:00 UTC

// Ein unauffälliger Besuch als Ausgangspunkt; einzelne Tests ändern daran etwas.
function normalerBesuch() {
  return {
    besuchZeitMs: JETZT, jetztMs: JETZT, besuchTag: "2026-12-20", vorigerTag: "2026-12-13", heute: "2026-12-20",
    kasse: { differenz: 0, erwartet: 10, toleranzProzent: 5, toleranzEuro: 2 },
    posten: [{
      fachNummer: 1, produktId: 1, produktName: "Gummibärchen", kapazitaet: 12, ist: 4, auffuellung: 8,
      rohVerkauf: 6, verkauf: 6, tage: 7, durchschnittProTag: 0.8, mindestbestand: 3, mhd: null
    }]
  };
}

// Ausgangsdaten für die Empfehlungen: ein Fach mit genug Bestand, kein MHD, kein Besuch, kein fälliges Backup.
function empfehlungsBasis() {
  return {
    heute: "2026-12-21",
    faecher: [{ nummer: 1, produkt_id: 11, bestand_aktuell: 5, kapazitaet: 10 }],
    produkte: [{ id: 11, name: "Gummibärchen", mindestbestand: 3, mhd_grob: null, aktiv: true }],
    zeilen: [],
    letzteKasse: null,
    toleranzProzent: 5,
    toleranzEuro: 2,
    backup: { faellig: false, hatteBackup: true, tageSeit: 2, besucheSeit: 0, tageGrenze: 30, besucheGrenze: 3 }
  };
}

const CHECKS_TESTS = [
  // ----- Durchschnitt -----
  { name: "Durchschnitt pro Tag: 14 Stück in 7 Tagen und 7 Stück in 7 Tagen = 1,5 pro Tag", lauf() {
    gleich(durchschnittVerkaufProTag([
      { verkauf: 14, von: "2026-12-01", bis: "2026-12-08" },
      { verkauf: 7, von: "2026-12-08", bis: "2026-12-15" }
    ]), 1.5);
  } },
  { name: "Durchschnitt ohne frühere Besuche: null", lauf() {
    gleich(durchschnittVerkaufProTag([]), null);
  } },
  { name: "Durchschnitt: zwei Besuche am selben Tag zählen als 1 Tag", lauf() {
    gleich(durchschnittVerkaufProTag([{ verkauf: 3, von: "2026-12-08", bis: "2026-12-08" }]), 3);
  } },

  // ----- Bestand und Kapazität -----
  { name: "Gezählt über Kapazität → Fehler", lauf() {
    gleich(codes(pruefeBestandKapazitaet(3, 13, 0, 12)), ["fehler:ist-ueber-kapazitaet"]);
  } },
  { name: "Bestand nach dem Auffüllen über Kapazität → Fehler (10 + 4 > 12)", lauf() {
    gleich(codes(pruefeBestandKapazitaet(3, 10, 4, 12)), ["fehler:auffuellung-ueber-kapazitaet"]);
  } },
  { name: "Genau bis zur Kapazität (4 + 8 = 12) → in Ordnung", lauf() {
    gleich(pruefeBestandKapazitaet(3, 4, 8, 12), []);
  } },

  // ----- Verkauf -----
  { name: "Negativer Verkauf → Warnung mit Menge; Verkauf 0 oder mehr → nichts", lauf() {
    const m = pruefeNegativerVerkauf(2, -3);
    gleich(codes(m), ["warnung:negativer-verkauf"]);
    gleich(m[0].text.includes("3 Stück mehr gezählt"), true);
    gleich(pruefeNegativerVerkauf(2, 0), []);
    gleich(pruefeNegativerVerkauf(2, 5), []);
  } },
  { name: "Verkauf hoch: 8 Stück in 1 Tag bei Durchschnitt 0,8 pro Tag → Warnung", lauf() {
    gleich(codes(pruefeVerkaufHoch(1, 8, 1, 0.8)), ["warnung:verkauf-hoch"]);
  } },
  { name: "Verkauf genau beim Dreifachen (2,4 pro Tag) → keine Warnung; knapp darüber → Warnung", lauf() {
    gleich(pruefeVerkaufHoch(1, 12, 5, 0.8), []);        // 2,4 pro Tag = genau 3 × 0,8
    gleich(codes(pruefeVerkaufHoch(1, 13, 5, 0.8)), ["warnung:verkauf-hoch"]);   // 2,6 pro Tag
  } },
  { name: "Verkauf hoch: ohne Durchschnitt (erster Besuch) oder unter 3 Stück → keine Prüfung", lauf() {
    gleich(pruefeVerkaufHoch(1, 50, 1, null), []);
    gleich(pruefeVerkaufHoch(1, 50, 1, 0), []);
    gleich(pruefeVerkaufHoch(1, 2, 1, 0.01), []);
  } },

  // ----- Kasse -----
  { name: "Kassendifferenz −5,00 € bei erwartet 8,00 € → Warnung (Toleranz 2,00 €)", lauf() {
    const m = pruefeKassendifferenz(-5, 8, 5, 2);
    gleich(codes(m), ["warnung:kassendifferenz"]);
    gleich(m[0].text.includes("−5,00 €") && m[0].text.includes("2,00 €"), true);
  } },
  { name: "Kassendifferenz genau auf der Toleranz (2,00 €) → keine Warnung; +2,01 € → Warnung", lauf() {
    gleich(pruefeKassendifferenz(-2, 8, 5, 2), []);
    gleich(codes(pruefeKassendifferenz(2.01, 8, 5, 2)), ["warnung:kassendifferenz"]);
  } },
  { name: "Kassendifferenz bei hohem Umsatz: 5 % von 200 € = 10 € Toleranz", lauf() {
    gleich(pruefeKassendifferenz(-9, 200, 5, 2), []);
    gleich(codes(pruefeKassendifferenz(-11, 200, 5, 2)), ["warnung:kassendifferenz"]);
  } },

  // ----- Datum -----
  { name: "Besuch in der Zukunft → Fehler; 3 Minuten Uhr-Abweichung → in Ordnung", lauf() {
    gleich(codes(pruefeBesuchsdatum(JETZT + 3600000, JETZT, "2026-12-21", null)), ["fehler:datum-zukunft"]);
    gleich(pruefeBesuchsdatum(JETZT + 3 * 60000, JETZT, "2026-12-20", null), []);
  } },
  { name: "Besuch vor dem vorigen Besuch → Fehler; am selben Tag → in Ordnung", lauf() {
    gleich(codes(pruefeBesuchsdatum(JETZT, JETZT, "2026-12-10", "2026-12-13")), ["fehler:datum-vor-vorgaenger"]);
    gleich(pruefeBesuchsdatum(JETZT, JETZT, "2026-12-13", "2026-12-13"), []);
  } },

  // ----- Lager (wird ab Schritt 16 angeschlossen) -----
  { name: "Auffüllung 10 bei Lagerbestand 6 → Warnung; 6 bei 6 → in Ordnung", lauf() {
    gleich(codes(pruefeAuffuellungGegenLager("Gummibärchen", 10, 6)), ["warnung:lager-zu-klein"]);
    gleich(pruefeAuffuellungGegenLager("Gummibärchen", 6, 6), []);
  } },

  // ----- Mindestbestand und MHD -----
  { name: "Mindestbestand: nach Auffüllen 2 bei Mindestbestand 3 → Hinweis; genau 3 → nichts", lauf() {
    gleich(codes(pruefeMindestbestand(1, "Lakritz", 2, 3)), ["hinweis:mindestbestand"]);
    gleich(pruefeMindestbestand(1, "Lakritz", 3, 3), []);
  } },
  { name: "MHD: abgelaufen → Warnung; in 5 Tagen → Hinweis; heute/morgen → Hinweis", lauf() {
    gleich(codes(pruefeMhd("Schoko", "2026-12-15", "2026-12-20")), ["warnung:mhd-abgelaufen"]);
    gleich(codes(pruefeMhd("Schoko", "2026-12-25", "2026-12-20")), ["hinweis:mhd-bald"]);
    gleich(pruefeMhd("Schoko", "2026-12-20", "2026-12-20")[0].text.includes("heute"), true);
    gleich(pruefeMhd("Schoko", "2026-12-21", "2026-12-20")[0].text.includes("morgen"), true);
  } },
  { name: "MHD: genau in 14 Tagen oder später → nichts; ohne MHD → nichts", lauf() {
    gleich(pruefeMhd("Schoko", "2027-01-03", "2026-12-20"), []);          // 14 Tage
    gleich(codes(pruefeMhd("Schoko", "2027-01-02", "2026-12-20")), ["hinweis:mhd-bald"]);   // 13 Tage
    gleich(pruefeMhd("Schoko", null, "2026-12-20"), []);
  } },

  // ----- Alles zusammen -----
  { name: "Unauffälliger Besuch: keine Meldungen", lauf() {
    gleich(besuchPruefen(normalerBesuch()), []);
  } },
  { name: "Sammelprüfung: Fehler stehen vor Warnungen vor Hinweisen", lauf() {
    const d = normalerBesuch();
    d.posten[0].mhd = "2026-12-24";                       // Hinweis
    d.posten[0].rohVerkauf = -2;                          // Warnung
    d.kasse.differenz = -6;                               // Warnung
    d.posten[0].ist = 13;                                 // Fehler (über Kapazität)
    d.posten[0].auffuellung = 0;
    const m = besuchPruefen(d);
    gleich(m[0].stufe, "fehler");
    gleich(m[m.length - 1].stufe, "hinweis");
    gleich(codes(m).sort(), ["fehler:ist-ueber-kapazitaet", "hinweis:mhd-bald", "warnung:kassendifferenz", "warnung:negativer-verkauf"]);
  } },
  { name: "Sammelprüfung mit Lager: zu wenig im Lager → Warnung; ohne Angabe oder genug Lager → nichts", lauf() {
    const d = normalerBesuch();
    gleich(besuchPruefen(d), []);
    d.lager = [{ produktName: "Gummibärchen", auffuellSumme: 8, bestand: 100 }];
    gleich(besuchPruefen(d), []);
    d.lager = [{ produktName: "Gummibärchen", auffuellSumme: 8, bestand: 5 }];
    gleich(codes(besuchPruefen(d)), ["warnung:lager-zu-klein"]);
  } },
  { name: "Sammelprüfung: dasselbe Produkt in zwei Fächern meldet das MHD nur einmal", lauf() {
    const d = normalerBesuch();
    d.posten[0].mhd = "2026-12-22";
    d.posten.push(Object.assign({}, d.posten[0], { fachNummer: 2 }));
    gleich(codes(besuchPruefen(d)).filter((c) => c === "hinweis:mhd-bald").length, 1);
  } },
  // ----- Schwund -----
  { name: "Schwund größer als Bestand: 5 Stück bei 3 im Lager → Warnung; 3 bei 3 → in Ordnung", lauf() {
    const m = pruefeSchwundGegenBestand("im Lager", "Lakritz", 5, 3);
    gleich(codes(m), ["warnung:schwund-zu-hoch"]);
    gleich(m[0].text.includes("5 Stück") && m[0].text.includes("3 Stück"), true);
    gleich(pruefeSchwundGegenBestand("im Lager", "Lakritz", 3, 3), []);
  } },
  { name: "Schwundgründe: abgelaufen, beschädigt, Sonstiges", lauf() {
    gleich(SCHWUND_GRUENDE, ["abgelaufen", "beschädigt", "Sonstiges"]);
  } },
  // ----- Warnungen für Cockpit und Auswertungen -----
  { name: "Warnungen: MHD abgelaufen, MHD bald, Mindestbestand – in dieser Reihenfolge, mit Fachangabe", lauf() {
    const faecher = [
      { nummer: 1, produkt_id: 11, bestand_aktuell: 2, kapazitaet: 10 },
      { nummer: 2, produkt_id: 12, bestand_aktuell: 5, kapazitaet: 10 },
      { nummer: 3, produkt_id: 13, bestand_aktuell: 4, kapazitaet: 10 },
      { nummer: 4, produkt_id: null, bestand_aktuell: 0, kapazitaet: 10 }
    ];
    const produkte = [
      { id: 11, name: "Gummibärchen", mindestbestand: 3, mhd_grob: null, aktiv: true },
      { id: 12, name: "Lakritz", mindestbestand: 2, mhd_grob: "2026-12-15", aktiv: true },
      { id: 13, name: "Schoko", mindestbestand: 2, mhd_grob: "2026-12-25", aktiv: true }
    ];
    const m = warnungenErmitteln(faecher, produkte, "2026-12-20");
    gleich(m.map((x) => x.code), ["mhd-abgelaufen", "mhd-bald", "mindestbestand"]);
    gleich(m.map((x) => x.stufe), ["warnung", "hinweis", "warnung"]);
    gleich(m[0].text.includes("Fach 2"), true);
    gleich(m[1].text.includes("Fach 3"), true);
    gleich(m[2].text.includes("Fach 1") && m[2].text.includes("2 Stück") && m[2].text.includes("3"), true);
  } },
  { name: "Warnungen: dasselbe Produkt in zwei Fächern ergibt beim MHD nur eine Meldung mit beiden Fächern", lauf() {
    const faecher = [
      { nummer: 1, produkt_id: 7, bestand_aktuell: 5 },
      { nummer: 4, produkt_id: 7, bestand_aktuell: 5 }
    ];
    const produkte = [{ id: 7, name: "Schoko", mindestbestand: 2, mhd_grob: "2026-12-15", aktiv: true }];
    const m = warnungenErmitteln(faecher, produkte, "2026-12-20");
    gleich(m.length, 1);
    gleich(m[0].code, "mhd-abgelaufen");
    gleich(m[0].text.includes("Fach 1, 4"), true);
  } },
  { name: "Warnungen: alles in Ordnung, Fach ohne Produkt und MHD genau in 14 Tagen → keine Meldungen", lauf() {
    const faecher = [
      { nummer: 1, produkt_id: 1, bestand_aktuell: 5 },
      { nummer: 2, produkt_id: null, bestand_aktuell: 0 }
    ];
    const produkte = [{ id: 1, name: "Schoko", mindestbestand: 3, mhd_grob: "2027-01-03", aktiv: true }];
    gleich(warnungenErmitteln(faecher, produkte, "2026-12-20"), []);
  } },
  { name: "Warnungen: aktives Produkt ohne Fach wird beim MHD genannt, inaktives Produkt ohne Fach nicht", lauf() {
    const faecher = [{ nummer: 1, produkt_id: 1, bestand_aktuell: 5 }];
    const produkte = [
      { id: 1, name: "Schoko", mindestbestand: 3, mhd_grob: null, aktiv: true },
      { id: 2, name: "Altware", mindestbestand: 1, mhd_grob: "2026-12-18", aktiv: false },
      { id: 3, name: "Lagerware", mindestbestand: 1, mhd_grob: "2026-12-18", aktiv: true },
      { id: 4, name: "__TEST__", mindestbestand: 1, mhd_grob: "2026-12-18", aktiv: true }
    ];
    const m = warnungenErmitteln(faecher, produkte, "2026-12-20");
    gleich(m.length, 1);
    gleich(m[0].text.includes("Lagerware") && m[0].text.includes("nicht im Automaten"), true);
  } },

  // ----- Top-3-Handlungsempfehlungen (Schritt 26) -----
  { name: "Empfehlungen: alles in Ordnung → keine Empfehlungen", lauf() {
    gleich(empfehlungenErmitteln(empfehlungsBasis()), []);
  } },
  { name: "Empfehlungen Priorität 1: MHD bald oder abgelaufen; abgelaufen dringlicher; ab 14 Tagen nicht", lauf() {
    const d = empfehlungsBasis();
    d.produkte.push({ id: 12, name: "Lakritz", mindestbestand: 0, mhd_grob: "2026-12-25", aktiv: true });
    d.produkte.push({ id: 13, name: "Schoko", mindestbestand: 0, mhd_grob: "2026-12-19", aktiv: true });
    d.produkte.push({ id: 14, name: "Bonbons", mindestbestand: 0, mhd_grob: "2027-01-04", aktiv: true });   // genau 14 Tage
    d.faecher.push({ nummer: 2, produkt_id: 12, bestand_aktuell: 5, kapazitaet: 10 });
    d.faecher.push({ nummer: 3, produkt_id: 13, bestand_aktuell: 5, kapazitaet: 10 });
    const e = empfehlungenErmitteln(d);
    gleich(e.map((x) => x.code), ["mhd", "mhd"]);
    gleich(e.map((x) => x.prioritaet), [1, 1]);
    gleich(e[0].text.includes("Schoko") && e[0].text.includes("abgelaufen") && e[0].text.includes("(Fach 3)"), true);
    gleich(e[0].dringlichkeit, 2);          // 2 Tage abgelaufen
    gleich(e[1].text.includes("Lakritz") && e[1].text.includes("in 4 Tagen") && e[1].text.includes("(Fach 2)"), true);
    gleich(e[1].dringlichkeit, -4);
    gleich(e.some((x) => x.text.includes("Bonbons")), false);
  } },
  { name: "Empfehlungen Priorität 2: Bestand unter Mindestbestand; genau am Mindestbestand nicht", lauf() {
    const d = empfehlungsBasis();
    d.faecher[0].bestand_aktuell = 1;
    const e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].prioritaet, 2);
    gleich(e[0].code, "bestand");
    gleich(e[0].text, "Fach 1 („Gummibärchen“): Nur noch 1 Stück im Fach, der Mindestbestand ist 3.");
    gleich(e[0].dringlichkeit, 2);
    const d2 = empfehlungsBasis();
    d2.faecher[0].bestand_aktuell = 3;
    gleich(empfehlungenErmitteln(d2), []);
  } },
  { name: "Empfehlungen Priorität 2: Reichweite 2,5 Tage bei 2 Stück Verkauf pro Tag; genau 5 Tage reicht gerade nicht", lauf() {
    const d = empfehlungsBasis();
    d.produkte[0].mindestbestand = 0;
    d.faecher[0].bestand_aktuell = 5;
    d.zeilen = [{ produkt_id: 11, verkauf_berechnet: 14, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    const e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].prioritaet, 2);
    gleich(e[0].text.includes("noch ca. 2,5 Tage"), true);
    gleich(e[0].dringlichkeit, 2.5);
    d.faecher[0].bestand_aktuell = 10;      // Reichweite genau 5 Tage
    gleich(empfehlungenErmitteln(d), []);
  } },
  { name: "Empfehlungen Priorität 2: Mindestbestand und knappe Reichweite in einem Punkt (1 Tag, Einzahl)", lauf() {
    const d = empfehlungsBasis();
    d.faecher[0].bestand_aktuell = 2;       // Mindestbestand 3
    d.zeilen = [{ produkt_id: 11, verkauf_berechnet: 14, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    const e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].text, "Fach 1 („Gummibärchen“): Nur noch 2 Stück im Fach (Mindestbestand 3). Bei diesem Verkaufstempo reicht der Bestand noch ca. 1 Tag.");
    gleich(e[0].dringlichkeit, 5);          // (3 - 2) + (5 - 1)
  } },
  { name: "Empfehlungen Priorität 3: Kassendifferenz außerhalb der Toleranz; innerhalb nicht", lauf() {
    const d = empfehlungsBasis();
    d.letzteKasse = { differenz: -5, erwartet: 8 };
    const e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].prioritaet, 3);
    gleich(e[0].code, "kassendifferenz");
    gleich(e[0].text.includes("−5,00 €") && e[0].text.includes("2,00 €"), true);
    gleich(e[0].dringlichkeit, 3);
    const d2 = empfehlungsBasis();
    d2.letzteKasse = { differenz: -2, erwartet: 8 };
    gleich(empfehlungenErmitteln(d2), []);
  } },
  { name: "Empfehlungen Priorität 4: Ladenhüter-Tendenz nach 3 Wochen; genau die Hälfte des Durchschnitts nicht", lauf() {
    const d = empfehlungsBasis();
    d.produkte[0].mindestbestand = 0;
    d.produkte.push({ id: 12, name: "Lakritz", mindestbestand: 0, mhd_grob: null, aktiv: true });
    d.faecher.push({ nummer: 2, produkt_id: 12, bestand_aktuell: 5, kapazitaet: 10 });
    d.zeilen = [
      { produkt_id: 11, verkauf_berechnet: 21, zeitraum_von: "2026-11-30", zeitraum_bis: "2026-12-21" },
      { produkt_id: 12, verkauf_berechnet: 3, zeitraum_von: "2026-11-30", zeitraum_bis: "2026-12-21" }
    ];
    const e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].prioritaet, 4);
    gleich(e[0].code, "ladenhueter");
    gleich(e[0].text.includes("Lakritz") && e[0].text.includes("3 Stück") && e[0].text.includes("12 Stück"), true);
    gleich(e[0].dringlichkeit, 9);          // Durchschnitt 12 minus 3
    d.zeilen[1].verkauf_berechnet = 7;      // Durchschnitt 14, die Hälfte ist 7
    gleich(empfehlungenErmitteln(d), []);
  } },
  { name: "Empfehlungen: Ladenhüter-Tendenz erst ab zwei Produkten", lauf() {
    const d = empfehlungsBasis();
    d.produkte[0].mindestbestand = 0;
    d.zeilen = [{ produkt_id: 11, verkauf_berechnet: 21, zeitraum_von: "2026-11-30", zeitraum_bis: "2026-12-21" }];
    gleich(empfehlungenErmitteln(d), []);
  } },
  { name: "Empfehlungen Priorität 5: Backup überfällig nach Tagen, nach Besuchen oder ohne Backup", lauf() {
    const d = empfehlungsBasis();
    d.backup = { faellig: true, hatteBackup: true, tageSeit: 35, besucheSeit: 1, tageGrenze: 30, besucheGrenze: 3 };
    let e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].prioritaet, 5);
    gleich(e[0].code, "backup");
    gleich(e[0].text.includes("Das letzte Backup ist 35 Tage alt.") && e[0].text.includes("„Mehr“"), true);
    d.backup = { faellig: true, hatteBackup: true, tageSeit: 4, besucheSeit: 3, tageGrenze: 30, besucheGrenze: 3 };
    e = empfehlungenErmitteln(d);
    gleich(e[0].text.includes("Seit dem letzten Backup gab es 3 Besuche."), true);
    d.backup = { faellig: true, hatteBackup: false, tageSeit: 45, besucheSeit: 3, tageGrenze: 30, besucheGrenze: 3 };
    e = empfehlungenErmitteln(d);
    gleich(e[0].text.includes("Noch kein Backup erstellt.") && e[0].text.includes("Der erste Besuch ist 45 Tage her.") && e[0].text.includes("Du hast schon 3 Besuche gespeichert."), true);
    d.backup.faellig = false;
    gleich(empfehlungenErmitteln(d), []);
  } },
  { name: "Empfehlungen: Reihenfolge nach Priorität, bei Gleichstand nach Dringlichkeit; Top-3 sind die ersten drei", lauf() {
    const d = empfehlungsBasis();
    d.produkte.push({ id: 12, name: "Lakritz", mindestbestand: 0, mhd_grob: "2026-12-25", aktiv: true });
    d.faecher.push({ nummer: 2, produkt_id: 12, bestand_aktuell: 5, kapazitaet: 10 });
    d.faecher[0].bestand_aktuell = 0;       // Fach 1: Mindestbestand 3 → Dringlichkeit 3
    d.produkte.push({ id: 13, name: "Schoko", mindestbestand: 3, mhd_grob: null, aktiv: true });
    d.faecher.push({ nummer: 3, produkt_id: 13, bestand_aktuell: 2, kapazitaet: 10 });   // Dringlichkeit 1
    d.letzteKasse = { differenz: 5, erwartet: 10 };
    d.backup = { faellig: true, hatteBackup: true, tageSeit: 31, besucheSeit: 0, tageGrenze: 30, besucheGrenze: 3 };
    const e = empfehlungenErmitteln(d);
    gleich(e.map((x) => x.prioritaet), [1, 2, 2, 3, 5]);
    gleich(e.slice(0, 3).map((x) => x.code), ["mhd", "bestand", "bestand"]);
    gleich(e[1].text.includes("Fach 1") && e[2].text.includes("Fach 3"), true);
    gleich(e[3].code, "kassendifferenz");
    gleich(e[4].code, "backup");
  } },
  { name: "Empfehlungen: gleiche Priorität und Dringlichkeit → alphabetisch nach Text (Fach 1 vor Fach 2)", lauf() {
    const d = empfehlungsBasis();
    d.produkte.push({ id: 12, name: "Schoko", mindestbestand: 3, mhd_grob: null, aktiv: true });
    d.faecher[0].bestand_aktuell = 0;
    d.faecher.push({ nummer: 2, produkt_id: 12, bestand_aktuell: 0, kapazitaet: 10 });
    const e = empfehlungenErmitteln(d);
    gleich(e.length, 2);
    gleich(e[0].text.includes("Fach 1") && e[1].text.includes("Fach 2"), true);
  } },
  { name: "Empfehlungen Priorität 6: Austausch-Empfehlung nach 8 Wochen; genau 50 % des Durchschnitts nicht", lauf() {
    const d = empfehlungsBasis();
    d.heute = "2026-12-21";
    d.produkte[0].mindestbestand = 0;
    d.produkte.push({ id: 12, name: "Lakritz", mindestbestand: 0, mhd_grob: null, aktiv: true });
    d.faecher[0].id = 1;
    d.faecher.push({ id: 2, nummer: 2, produkt_id: 12, bestand_aktuell: 5, kapazitaet: 10 });
    const zeile = (produktId, verkauf) => ({ fach_id: produktId === 11 ? 1 : 2, produkt_id: produktId,
      verkauf_berechnet: verkauf, umsatz_berechnet: verkauf * 1.5, einkaufspreis_zum_besuch: 0.5,
      zeitraum_von: "2026-10-11", zeitraum_bis: "2026-11-20" });
    d.zeilen = [zeile(11, 300), zeile(12, 100)];
    d.belegungen = [
      { fach_id: 1, produkt_id: 11, von_datum: "2026-10-01", bis_datum: null },
      { fach_id: 2, produkt_id: 12, von_datum: "2026-10-01", bis_datum: null }
    ];
    let e = empfehlungenErmitteln(d);
    gleich(e, []);   // 30 € und 10 € pro Woche: Durchschnitt 20 €, 10 € ist genau die Hälfte
    d.zeilen[1].verkauf_berechnet = 99;
    d.zeilen[1].umsatz_berechnet = 99 * 1.5;
    e = empfehlungenErmitteln(d);
    gleich(e.length, 1);
    gleich(e[0].prioritaet, 6);
    gleich(e[0].code, "austausch");
    gleich(e[0].ziel, "#faecher");
    gleich(e[0].text, "„Lakritz“ in Fach 2 bringt nur 9,90 € Gewinn pro Woche, ein Austausch könnte sich lohnen. Die Saison (z. B. Schokolade im Sommer) kann eine Rolle spielen; die Empfehlung ist nur ein Anhaltspunkt.");
    gleich(Math.round(e[0].dringlichkeit * 100) / 100, 10.05);
  } }
];
