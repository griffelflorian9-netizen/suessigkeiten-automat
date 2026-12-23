// Testfälle für js/analytics.js. Jeder Test hat einen Namen und prüft ein Ergebnis, das von Hand
// nachgerechnet wurde. Ausgeführt werden sie von test.html.

// ---------- Prüf-Hilfen ----------
function gleich(ist, soll) {
  const gleichArt = (a, b) => {
    if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-9;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => gleichArt(x, b[i]));
    if (a && b && typeof a === "object" && typeof b === "object") {
      const ka = Object.keys(a);
      return ka.length === Object.keys(b).length && ka.every((k) => gleichArt(a[k], b[k]));
    }
    return a === b;
  };
  if (!gleichArt(ist, soll)) {
    throw new Error("erwartet " + JSON.stringify(soll) + ", bekommen " + JSON.stringify(ist));
  }
}

function wirft(funktion, textTeil) {
  try {
    funktion();
  } catch (fehler) {
    if (textTeil && !String(fehler.message).includes(textTeil)) {
      throw new Error('Fehlertext sollte "' + textTeil + '" enthalten, war aber: ' + fehler.message);
    }
    return;
  }
  throw new Error("Es hätte ein Fehler kommen müssen, kam aber keiner.");
}

// Preishistorie, die in mehreren Tests vorkommt: 1,00 € bis 04.12., ab 05.12. 1,20 €.
const PREISE_MIT_WECHSEL = [
  { gueltig_ab: "2026-01-01", preis: 1.0 },
  { gueltig_ab: "2026-12-05", preis: 1.2 }
];

const ANALYTICS_TESTS = [
  // ----- Verkaufsformel (Abnahmekriterien Abschnitt 11) -----
  { name: "Verkauf: Besuch 1 Ist 5 + Auffüllung 3 = 8; Besuch 2 Ist 2 → 6 Stück", lauf() {
    const nach = bestandNachBesuch(5, 3);
    gleich(nach, 8);
    gleich(verkaufBerechnen(nach, 0, 2), { verkauf: 6, negativ: false });
  } },
  { name: "Verkauf mit Schwund: wie oben, 1 Stück Schwund → 5 Stück", lauf() {
    gleich(verkaufBerechnen(8, 1, 2), { verkauf: 5, negativ: false });
  } },
  { name: "Verkauf: Nichts verkauft, Bestand gleich geblieben → 0", lauf() {
    gleich(verkaufBerechnen(8, 0, 8), { verkauf: 0, negativ: false });
  } },
  { name: "Erster Besuch: Startbestand 10 aus dem Fach, Ist 4 → 6 Stück", lauf() {
    gleich(verkaufBerechnen(10, 0, 4), { verkauf: 6, negativ: false });
  } },
  { name: "Negativer Verkauf (Ist höher als erwartet) wird erkannt: −1, negativ", lauf() {
    gleich(verkaufBerechnen(8, 0, 9), { verkauf: -1, negativ: true });
  } },
  { name: "Negativer Verkauf durch zu viel Schwund wird erkannt", lauf() {
    gleich(verkaufBerechnen(3, 2, 2), { verkauf: -1, negativ: true });
  } },
  { name: "Ungültige Eingaben (Kommazahl, negativ, kein Zahlentyp) lösen Fehler aus", lauf() {
    wirft(() => verkaufBerechnen(8, 0, 2.5), "ganze Zahl");
    wirft(() => verkaufBerechnen(8, -1, 2), "Schwund");
    wirft(() => verkaufBerechnen("8", 0, 2), "ganze Zahl");
    wirft(() => bestandNachBesuch(5, NaN), "Auffüllmenge");
  } },

  // ----- Tage und Zeiträume -----
  { name: "Tage zwischen 01.12. und 08.12. = 7", lauf() {
    gleich(tageZwischen("2026-12-01", "2026-12-08"), 7);
  } },
  { name: "Tage über den Monatswechsel: 28.11. bis 03.12. = 5", lauf() {
    gleich(tageZwischen("2026-11-28", "2026-12-03"), 5);
  } },
  { name: "Tage im Schaltjahr: 27.02.2028 bis 01.03.2028 = 3", lauf() {
    gleich(tageZwischen("2028-02-27", "2028-03-01"), 3);
  } },
  { name: "Tage über die Sommerzeit-Umstellung: 25.03. bis 30.03.2026 = 5", lauf() {
    gleich(tageZwischen("2026-03-25", "2026-03-30"), 5);
  } },
  { name: "Tage des Zeitraums 01.12. bis 04.12.: 02., 03., 04.12.", lauf() {
    gleich(tageDesZeitraums("2026-12-01", "2026-12-04"), ["2026-12-02", "2026-12-03", "2026-12-04"]);
  } },
  { name: "Zwei Besuche am selben Tag: zählt als 1 Tag", lauf() {
    gleich(tageDesZeitraums("2026-12-04", "2026-12-04"), ["2026-12-04"]);
  } },
  { name: "Zeitraum über den Jahreswechsel: 30.12. bis 02.01.", lauf() {
    gleich(tageDesZeitraums("2026-12-30", "2027-01-02"), ["2026-12-31", "2027-01-01", "2027-01-02"]);
  } },
  { name: "Besuch vor dem vorigen Besuch → Fehler; ungültiges Datum → Fehler", lauf() {
    wirft(() => tageDesZeitraums("2026-12-08", "2026-12-01"), "vor dem vorigen");
    wirft(() => tageZwischen("2026-02-30", "2026-03-01"), "Ungültiges Datum");
    wirft(() => tageZwischen("20.12.2026", "2026-12-21"), "Ungültiges Datum");
  } },

  // ----- Preis an einem Tag -----
  { name: "Preis am Tag: vor dem Wechsel 1,00, am Wechseltag und danach 1,20", lauf() {
    gleich(preisAmTag(PREISE_MIT_WECHSEL, "2026-12-04"), 1.0);
    gleich(preisAmTag(PREISE_MIT_WECHSEL, "2026-12-05"), 1.2);
    gleich(preisAmTag(PREISE_MIT_WECHSEL, "2026-12-31"), 1.2);
  } },
  { name: "Preis vor dem ersten Eintrag: der früheste bekannte Preis gilt", lauf() {
    gleich(preisAmTag(PREISE_MIT_WECHSEL, "2025-12-31"), 1.0);
  } },
  { name: "Preis: Eingabe darf unsortiert sein; ohne Einträge → null", lauf() {
    const durcheinander = [PREISE_MIT_WECHSEL[1], PREISE_MIT_WECHSEL[0]];
    gleich(preisAmTag(durcheinander, "2026-12-06"), 1.2);
    gleich(preisAmTag([], "2026-12-06"), null);
  } },

  // ----- Umsatz (Abnahmekriterium Preisänderung) -----
  { name: "Umsatz ohne Preiswechsel: 6 Stück à 1,00 € = 6,00 €", lauf() {
    gleich(umsatzBerechnen(6, "2026-12-01", "2026-12-08", [{ gueltig_ab: "2026-01-01", preis: 1.0 }]), 6);
  } },
  { name: "Umsatz mit Preiswechsel: 14 Stück in 7 Tagen, 3 Tage à 1,00 und 4 Tage à 1,20 = 15,60 €", lauf() {
    // 2 Stück pro Tag: 02.–04.12. je 2 × 1,00 = 6,00; 05.–08.12. je 2 × 1,20 = 9,60
    gleich(umsatzBerechnen(14, "2026-12-01", "2026-12-08", PREISE_MIT_WECHSEL), 15.6);
  } },
  { name: "Umsatz rundet auf Cent: 7 Stück über 3 Tage à 1,10 € = 7,70 €", lauf() {
    gleich(umsatzBerechnen(7, "2026-12-01", "2026-12-04", [{ gueltig_ab: "2026-01-01", preis: 1.1 }]), 7.7);
  } },
  { name: "Umsatz: 1 Stück über 3 Tage à 1,00 € = 1,00 € (keine 0,9999 €)", lauf() {
    gleich(umsatzBerechnen(1, "2026-12-01", "2026-12-04", [{ gueltig_ab: "2026-01-01", preis: 1.0 }]), 1);
  } },
  { name: "Umsatz: 0 Stück ergibt 0 €, auch ohne Preis; sonst ohne Preis → Fehler", lauf() {
    gleich(umsatzBerechnen(0, "2026-12-01", "2026-12-08", []), 0);
    wirft(() => umsatzBerechnen(3, "2026-12-01", "2026-12-08", []), "kein Verkaufspreis");
  } },

  // ----- Wareneinsatz, Rohgewinn, Marge -----
  { name: "Wareneinsatz 6 Stück × 0,40 € = 2,40 €; Rohgewinn bei 6,00 € Umsatz = 3,60 €", lauf() {
    gleich(wareneinsatzBerechnen(6, 0.4), 2.4);
    gleich(rohgewinnBerechnen(6, 2.4), 3.6);
  } },
  { name: "Marge: 3,60 € Gewinn bei 6,00 € Umsatz = 60 %; 2,00 € bei 10,00 € = 20 %; Umsatz 0 → nicht berechenbar", lauf() {
    gleich(margeProzent(6, 2.4), 60);
    gleich(margeProzent(10, 8), 20);
    gleich(margeProzent(0, 0), null);
  } },

  // ----- Kasse -----
  { name: "Erwartete Kasse: Fach A 6 × 1,00 € plus Fach B 14 Stück mit Preiswechsel = 21,60 €", lauf() {
    const faecher = [
      { verkauf: 6, verkaufspreisHistorie: [{ gueltig_ab: "2026-01-01", preis: 1.0 }] },
      { verkauf: 14, verkaufspreisHistorie: PREISE_MIT_WECHSEL }
    ];
    gleich(kasseErwartet(faecher, "2026-12-01", "2026-12-08"), 21.6);
  } },
  { name: "Kassendifferenz: gezählt 15,00 €, erwartet 15,60 € → −0,60 € (Fehlbetrag)", lauf() {
    gleich(kassendifferenz(15, 15.6), -0.6);
  } },
  { name: "Kassendifferenz ohne Rundungsfehler: gezählt 0,30 €, erwartet 0,10 + 0,20 € → 0", lauf() {
    gleich(kassendifferenz(0.3, 0.1 + 0.2), 0);
  } },
  { name: "Kumulierte Kassendifferenz: −0,60 + 0,20 − 0,10 = −0,50 €", lauf() {
    gleich(kassendifferenzKumuliert([-0.6, 0.2, -0.1]), -0.5);
    gleich(kassendifferenzKumuliert([]), 0);
  } },
  { name: "Erwartete Kasse: Fach mit eigenem Startdatum (Produkt erst am 05.12. neu eingesetzt) → 4 Tage × 1,20 €", lauf() {
    // Zeitraum 05.12. bis 08.12. = 06., 07., 08. = 3 Tage zu je 1,20 €; 3 Stück → 3,60 €
    const faecher = [
      { verkauf: 3, vorigerBesuch: "2026-12-05", verkaufspreisHistorie: PREISE_MIT_WECHSEL }
    ];
    gleich(kasseErwartet(faecher, "2026-12-01", "2026-12-08"), 3.6);
  } },
  { name: "Erwartete Kasse: kein Verkauf → 0 €", lauf() {
    gleich(kasseErwartet([{ verkauf: 0, verkaufspreisHistorie: PREISE_MIT_WECHSEL }], "2026-12-01", "2026-12-08"), 0);
    gleich(kasseErwartet([], "2026-12-01", "2026-12-08"), 0);
  } },
  { name: "Kassentoleranz: erwartet 20 € → Grenze 2 €; Differenz −1,50 € ok, −2,50 € auffällig, genau 2,00 € ok", lauf() {
    gleich(kassentoleranzGrenze(20, 5, 2), 2);
    gleich(kassendifferenzAuffaellig(-1.5, 20, 5, 2), false);
    gleich(kassendifferenzAuffaellig(-2, 20, 5, 2), false);
    gleich(kassendifferenzAuffaellig(-2.5, 20, 5, 2), true);
    gleich(kassendifferenzAuffaellig(2.5, 20, 5, 2), true);
  } },
  { name: "Kassentoleranz: erwartet 200 € → Grenze 10 € (5 %); −6 € ok, −11 € auffällig", lauf() {
    gleich(kassentoleranzGrenze(200, 5, 2), 10);
    gleich(kassendifferenzAuffaellig(-6, 200, 5, 2), false);
    gleich(kassendifferenzAuffaellig(-11, 200, 5, 2), true);
  } },
  { name: "Kassentoleranz: erwartet 0 € → Grenze 2 €", lauf() {
    gleich(kassentoleranzGrenze(0, 5, 2), 2);
    gleich(kassendifferenzAuffaellig(0, 0, 5, 2), false);
    gleich(kassendifferenzAuffaellig(3, 0, 5, 2), true);
  } },
  { name: "Cent-Rundung: 2,675 → 2,68; −2,675 → −2,68", lauf() {
    gleich(aufCentRunden(2.675), 2.68);
    gleich(aufCentRunden(-2.675), -2.68);
  } },
  // ----- Lager und gleitender Einkaufspreis -----
  { name: "Preis pro Stück aus Gesamtpreis: 25,00 € für 60 Stück = 0,4167 €; 5,00 € für 3 Stück = 1,6667 €", lauf() {
    gleich(preisProStueckAusGesamt(25, 60), 0.4167);
    gleich(preisProStueckAusGesamt(5, 3), 1.6667);
    wirft(() => preisProStueckAusGesamt(5, 0), "über 0");
    wirft(() => preisProStueckAusGesamt(5, 2.5), "über 0");
  } },
  { name: "Gesamtpreis aus Stückpreis: 60 Stück à 0,4167 € = 25,00 €", lauf() {
    gleich(gesamtpreisAusStueckpreis(60, 0.4167), 25);
    gleich(gesamtpreisAusStueckpreis(10, 0.55), 5.5);
  } },
  { name: "Lagerbestand: 100 + 50 Eingang, 30 + 20 Abgang = 100; fehlende Eingänge ergeben Minus", lauf() {
    gleich(lagerbestandBerechnen([{ menge: 100 }, { menge: 50 }], [{ menge: 30 }, { menge: 20 }]), 100);
    gleich(lagerbestandBerechnen([{ menge: 5 }], [{ menge: 7 }]), -2);
    gleich(lagerbestandBerechnen([], []), 0);
  } },
  { name: "Gleitender Preis: eine Lieferung 100 × 0,40 € → 0,40 €", lauf() {
    gleich(einkaufspreisGleitend([{ tag: "2026-12-01", menge: 100, preis: 0.4 }], [], "2026-12-20"), 0.4);
  } },
  { name: "Gleitender Preis: 100 × 0,40 € und 100 × 0,60 € ohne Abgang → 0,50 €", lauf() {
    gleich(einkaufspreisGleitend([
      { tag: "2026-12-01", menge: 100, preis: 0.4 }, { tag: "2026-12-10", menge: 100, preis: 0.6 }
    ], [], "2026-12-20"), 0.5);
  } },
  { name: "Gleitender Preis mit Abgang: 100 × 0,40, dann 50 raus, dann 100 × 0,60 → (20 + 60) / 150 = 0,5333 €", lauf() {
    const zu = [{ tag: "2026-12-01", menge: 100, preis: 0.4 }, { tag: "2026-12-10", menge: 100, preis: 0.6 }];
    const ab = [{ tag: "2026-12-05", menge: 50 }];
    gleich(einkaufspreisGleitend(zu, ab, "2026-12-20"), 0.5333);
    gleich(einkaufspreisGleitend(zu, ab, "2026-12-09"), 0.4);     // Stand vor der zweiten Lieferung
  } },
  { name: "Gleitender Preis: war das Lager leer, gilt der Preis der neuen Lieferung", lauf() {
    const zu = [{ tag: "2026-12-01", menge: 10, preis: 0.4 }, { tag: "2026-12-10", menge: 10, preis: 0.6 }];
    gleich(einkaufspreisGleitend(zu, [{ tag: "2026-12-05", menge: 10 }], "2026-12-20"), 0.6);
  } },
  { name: "Gleitender Preis: Abgang vor jedem Wareneingang (fehlende Daten) → Preis der Lieferung", lauf() {
    gleich(einkaufspreisGleitend([{ tag: "2026-12-10", menge: 10, preis: 0.6 }], [{ tag: "2026-12-05", menge: 5 }], "2026-12-20"), 0.6);
  } },
  { name: "Gleitender Preis: am selben Tag zählt der Wareneingang vor dem Abgang", lauf() {
    // 10 × 0,40 am 01.12.; am 05.12. gehen 10 raus UND kommen 10 × 0,60 rein → Eingang zuerst: (10 × 0,40 + 10 × 0,60) / 20 = 0,50
    gleich(einkaufspreisGleitend(
      [{ tag: "2026-12-01", menge: 10, preis: 0.4 }, { tag: "2026-12-05", menge: 10, preis: 0.6 }],
      [{ tag: "2026-12-05", menge: 10 }], "2026-12-20"), 0.5);
  } },
  { name: "Gleitender Preis ohne Wareneingang bis zu diesem Tag → nicht berechenbar (null)", lauf() {
    gleich(einkaufspreisGleitend([], [], "2026-12-20"), null);
    gleich(einkaufspreisGleitend([{ tag: "2026-12-25", menge: 10, preis: 0.6 }], [], "2026-12-20"), null);
  } },
  // ----- Schwund -----
  { name: "Schwundkosten: 3 Stück à 0,40 € = 1,20 €; 0 Stück = 0,00 €", lauf() {
    gleich(schwundKostenBerechnen(3, 0.4), 1.2);
    gleich(schwundKostenBerechnen(0, 0.4), 0);
    wirft(() => schwundKostenBerechnen(-1, 0.4), "ganze Zahl");
  } },
  { name: "Schwundkosten: 2 Stück à 0,5333 € = 1,07 € (auf Cent gerundet)", lauf() {
    gleich(schwundKostenBerechnen(2, 0.5333), 1.07);
  } },
  // ----- Summen eines Besuchs (Besuchsprotokoll) -----
  { name: "Besuchssummen: zwei Fächer ergeben 5 Stück, 5,40 €, 3 aufgefüllt, 1 Schwund", lauf() {
    const s = besuchSummen([
      { verkauf_berechnet: 3, umsatz_berechnet: 3.0, auffuellmenge: 3, schwund_menge: 0 },
      { verkauf_berechnet: 2, umsatz_berechnet: 2.4, auffuellmenge: 0, schwund_menge: 1 }
    ]);
    gleich(s.verkaufStueck, 5);
    gleich(s.umsatz, 5.4);
    gleich(s.auffuellStueck, 3);
    gleich(s.schwundStueck, 1);
  } },
  { name: "Besuchssummen: leere Liste und fehlende Werte ergeben 0; Umsatz wird auf Cent gerundet", lauf() {
    const leer = besuchSummen([]);
    gleich(leer.verkaufStueck, 0);
    gleich(leer.umsatz, 0);
    gleich(leer.auffuellStueck, 0);
    gleich(leer.schwundStueck, 0);
    const teils = besuchSummen([
      { verkauf_berechnet: null, umsatz_berechnet: undefined, auffuellmenge: 2 },
      { verkauf_berechnet: 1, umsatz_berechnet: 0.1 + 0.2, schwund_menge: 0 }
    ]);
    gleich(teils.verkaufStueck, 1);
    gleich(teils.umsatz, 0.3);
    gleich(teils.auffuellStueck, 2);
    gleich(teils.schwundStueck, 0);
    gleich(besuchSummen(null).verkaufStueck, 0);
  } },
  // ----- Cockpit-Kennzahlen (Schritt 25) -----
  { name: "Wochen-Grenzen: Montag 21.12.2026 → 21.12. bis 27.12.; Mittwoch und Sonntag derselben Woche gleich", lauf() {
    gleich(wochenGrenzen("2026-12-21"), { von: "2026-12-21", bis: "2026-12-27" });
    gleich(wochenGrenzen("2026-12-23"), { von: "2026-12-21", bis: "2026-12-27" });
    gleich(wochenGrenzen("2026-12-27"), { von: "2026-12-21", bis: "2026-12-27" });
  } },
  { name: "Wochen-Grenzen über den Jahreswechsel: Freitag 01.01.2027 → 28.12.2026 bis 03.01.2027", lauf() {
    gleich(wochenGrenzen("2027-01-01"), { von: "2026-12-28", bis: "2027-01-03" });
  } },
  { name: "Monats-Grenzen: Dezember 2026 = 01.12. bis 31.12.; Februar 2028 = 01.02. bis 29.02.; ungültig → Fehler", lauf() {
    gleich(monatsGrenzen("2026-12-21"), { von: "2026-12-01", bis: "2026-12-31" });
    gleich(monatsGrenzen("2028-02-10"), { von: "2028-02-01", bis: "2028-02-29" });
    wirft(() => monatsGrenzen("2026-13-01"), "Ungültiges Datum");
  } },
  { name: "Umsatz im Zeitraum: 14,00 € für 15.–21.12. → Woche ab 21.12. 2,00 €, Woche davor 12,00 €", lauf() {
    const zeilen = [{ umsatz_berechnet: 14, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    gleich(umsatzImZeitraum(zeilen, "2026-12-21", "2026-12-27"), 2);
    gleich(umsatzImZeitraum(zeilen, "2026-12-14", "2026-12-20"), 12);
    gleich(umsatzImZeitraum(zeilen, "2026-11-01", "2026-11-30"), 0);
  } },
  { name: "Umsatz im Zeitraum: Zeilen ohne oder mit ungültigem Zeitraum zählen nicht; Rundung auf Cent", lauf() {
    const zeilen = [
      { umsatz_berechnet: 10, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" },
      { umsatz_berechnet: 5 },
      { umsatz_berechnet: 5, zeitraum_von: "2026-12-21", zeitraum_bis: "2026-12-14" },
      null
    ];
    gleich(umsatzImZeitraum(zeilen, "2026-12-21", "2026-12-21"), 1.43);
    gleich(umsatzImZeitraum([], "2026-12-21", "2026-12-21"), 0);
  } },
  { name: "Rohgewinn im Zeitraum: 10 Stück à 0,40 € Einkauf und 10,00 € Umsatz über 7 Tage → Monat 6,00 €, ein Tag 0,86 €", lauf() {
    const zeilen = [{ umsatz_berechnet: 10, verkauf_berechnet: 10, einkaufspreis_zum_besuch: 0.4, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    gleich(rohgewinnImZeitraum(zeilen, "2026-12-01", "2026-12-31"), 6);
    gleich(rohgewinnImZeitraum(zeilen, "2026-12-21", "2026-12-21"), 0.86);
    gleich(rohgewinnImZeitraum(zeilen, "2026-11-01", "2026-11-30"), 0);
  } },
  { name: "Rohgewinn: ohne Einkaufspreis zählt der ganze Umsatz; negative Marge ergibt Minus", lauf() {
    const ohnePreis = [{ umsatz_berechnet: 5, verkauf_berechnet: 5, einkaufspreis_zum_besuch: null, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }];
    gleich(rohgewinnImZeitraum(ohnePreis, "2026-12-01", "2026-12-31"), 5);
    const minus = [{ umsatz_berechnet: 1, verkauf_berechnet: 2, einkaufspreis_zum_besuch: 0.8, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }];
    gleich(rohgewinnImZeitraum(minus, "2026-12-01", "2026-12-31"), -0.6);
  } },
  { name: "Fächer unter Mindestbestand: zählt nur Fächer mit Produkt und Bestand unter Mindestbestand", lauf() {
    const faecher = [
      { nummer: 1, produkt_id: 1, bestand_aktuell: 2 },      // knapp (Mindestbestand 3)
      { nummer: 2, produkt_id: 1, bestand_aktuell: 3 },      // genau am Mindestbestand
      { nummer: 3, produkt_id: 2, bestand_aktuell: 0 },      // Mindestbestand 0
      { nummer: 4, produkt_id: null, bestand_aktuell: 0 },   // kein Produkt
      { nummer: 5, produkt_id: 99, bestand_aktuell: 0 }      // Produkt unbekannt
    ];
    const produkte = [
      { id: 1, name: "Gummibärchen", mindestbestand: 3 },
      { id: 2, name: "Lakritz", mindestbestand: 0 }
    ];
    gleich(faecherUnterMindestbestand(faecher, produkte), 1);
    gleich(faecherUnterMindestbestand([], []), 0);
  } },
  { name: "Letzte Kassendifferenz: jüngster abgeschlossener Besuch; Entwurf und storniert zählen nicht", lauf() {
    const besuche = [
      { id: 1, status: "abgeschlossen", datum_zeit: "2026-12-10T10:00:00.000Z", kassendifferenz: -1, bargeld_erwartet: 20 },
      { id: 2, status: "storniert", datum_zeit: "2026-12-19T10:00:00.000Z", kassendifferenz: 9, bargeld_erwartet: 20 },
      { id: 3, status: "Entwurf", datum_zeit: "2026-12-21T10:00:00.000Z", kassendifferenz: null, bargeld_erwartet: null },
      { id: 4, status: "abgeschlossen", datum_zeit: "2026-12-15T10:00:00.000Z", kassendifferenz: 0.5, bargeld_erwartet: 30 }
    ];
    const l = letzteKassendifferenz(besuche);
    gleich(l.besuchId, 4);
    gleich(l.differenz, 0.5);
    gleich(l.erwartet, 30);
    gleich(l.datum_zeit, "2026-12-15T10:00:00.000Z");
    gleich(letzteKassendifferenz([]), null);
    gleich(letzteKassendifferenz([{ id: 1, status: "Entwurf" }]), null);
  } },
  { name: "Letzte Kassendifferenz: gleicher Zeitpunkt → höhere Nummer zuerst; fehlende Werte werden null", lauf() {
    const l = letzteKassendifferenz([
      { id: 5, status: "abgeschlossen", datum_zeit: "2026-12-15T10:00:00.000Z", kassendifferenz: 1, bargeld_erwartet: 10 },
      { id: 6, status: "abgeschlossen", datum_zeit: "2026-12-15T10:00:00.000Z" }
    ]);
    gleich(l.besuchId, 6);
    gleich(l.differenz, null);
    gleich(l.erwartet, null);
  } },
  // ----- Verkaufstempo (Schritt 26) -----
  { name: "Verkaufstempo: 14 Stück in 7 Tagen (15.–21.12.) = 2 Stück pro Tag; anderes Produkt → null", lauf() {
    const zeilen = [{ produkt_id: 11, verkauf_berechnet: 14, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    gleich(verkaufstempoProTag(zeilen, 11, "2026-12-21", 28), 2);
    gleich(verkaufstempoProTag(zeilen, 12, "2026-12-21", 28), null);
  } },
  { name: "Verkaufstempo: bei weniger Tagen mit Daten zählen die vorhandenen Tage (7 Stück in 7 Tagen, Stand 14.12. = 0,5 pro Tag)", lauf() {
    const zeilen = [{ produkt_id: 11, verkauf_berechnet: 7, zeitraum_von: "2026-11-30", zeitraum_bis: "2026-12-07" }];
    gleich(verkaufstempoProTag(zeilen, 11, "2026-12-14", 28), 0.5);
  } },
  { name: "Verkaufstempo: Besuch am selben Tag zählt als 1 Tag; Daten außerhalb der 28 Tage oder ohne Daten → null", lauf() {
    const heute = [{ produkt_id: 11, verkauf_berechnet: 3, zeitraum_von: "2026-12-21", zeitraum_bis: "2026-12-21" }];
    gleich(verkaufstempoProTag(heute, 11, "2026-12-21", 28), 3);
    const alt = [{ produkt_id: 11, verkauf_berechnet: 9, zeitraum_von: "2026-11-01", zeitraum_bis: "2026-11-10" }];
    gleich(verkaufstempoProTag(alt, 11, "2026-12-21", 28), null);
    gleich(verkaufstempoProTag([], 11, "2026-12-21", 28), null);
  } },
  { name: "Verkauf im Zeitraum je Produkt: 21 Stück über 21 Tage verteilt → 14 Stück in 14 Tagen; andere Produkte zählen nicht", lauf() {
    const zeilen = [
      { produkt_id: 11, verkauf_berechnet: 21, zeitraum_von: "2026-11-30", zeitraum_bis: "2026-12-21" },
      { produkt_id: 12, verkauf_berechnet: 99, zeitraum_von: "2026-11-30", zeitraum_bis: "2026-12-21" }
    ];
    gleich(verkaufStueckImZeitraum(zeilen, 11, "2026-12-01", "2026-12-14"), 14);
    gleich(verkaufStueckImZeitraum(zeilen, 11, "2026-12-01", "2026-12-21"), 21);
  } },

  // ----- Auswertungen nach Woche, Monat, Jahr (Schritt 27) -----
  { name: "Jahres-Grenzen: 2026 = 01.01. bis 31.12.; 2028 (Schaltjahr) = 01.01. bis 31.12.; Zeitraum-Grenzen für Woche, Monat, Jahr", lauf() {
    gleich(jahresGrenzen("2026-12-21"), { von: "2026-01-01", bis: "2026-12-31" });
    gleich(jahresGrenzen("2028-06-15"), { von: "2028-01-01", bis: "2028-12-31" });
    gleich(zeitraumGrenzen("woche", "2026-12-23"), { von: "2026-12-21", bis: "2026-12-27" });
    gleich(zeitraumGrenzen("monat", "2026-12-23"), { von: "2026-12-01", bis: "2026-12-31" });
    gleich(zeitraumGrenzen("jahr", "2026-12-23"), { von: "2026-01-01", bis: "2026-12-31" });
    wirft(() => zeitraumGrenzen("tag", "2026-12-23"), "Unbekannte Periode");
    wirft(() => zeitraumGrenzen("woche", "2026-02-30"), "Ungültiges Datum");
  } },
  { name: "Vorperiode: Woche 21.–27.12.2026 → 14.–20.12.; Monat Dezember → November; März → Februar (28 Tage); Jahr 2026 → 2025", lauf() {
    gleich(vorperiodenGrenzen("woche", "2026-12-21", "2026-12-27"), { von: "2026-12-14", bis: "2026-12-20" });
    gleich(vorperiodenGrenzen("monat", "2026-12-01", "2026-12-31"), { von: "2026-11-01", bis: "2026-11-30" });
    gleich(vorperiodenGrenzen("monat", "2026-03-01", "2026-03-31"), { von: "2026-02-01", bis: "2026-02-28" });
    gleich(vorperiodenGrenzen("jahr", "2026-01-01", "2026-12-31"), { von: "2025-01-01", bis: "2025-12-31" });
    wirft(() => vorperiodenGrenzen("tag", "2026-12-21", "2026-12-27"), "Unbekannte Periode");
  } },
  { name: "Nächste Periode: Woche über den Jahreswechsel 28.12.2026–03.01.2027; Monat Januar 2027; Jahr 2027", lauf() {
    gleich(nachperiodenGrenzen("woche", "2026-12-21", "2026-12-27"), { von: "2026-12-28", bis: "2027-01-03" });
    gleich(nachperiodenGrenzen("monat", "2026-12-01", "2026-12-31"), { von: "2027-01-01", bis: "2027-01-31" });
    gleich(nachperiodenGrenzen("jahr", "2026-01-01", "2026-12-31"), { von: "2027-01-01", bis: "2027-12-31" });
  } },
  { name: "Vorjahr: derselbe Zeitraum ein Jahr früher; 29.02.2028 wird zu 28.02.2027", lauf() {
    gleich(vorjahresGrenzen("2026-12-21", "2026-12-27"), { von: "2025-12-21", bis: "2025-12-27" });
    gleich(vorjahresGrenzen("2028-02-28", "2028-02-29"), { von: "2027-02-28", bis: "2027-02-28" });
    gleich(vorjahresGrenzen("2026-01-01", "2026-12-31"), { von: "2025-01-01", bis: "2025-12-31" });
  } },
  { name: "Wareneinsatz im Zeitraum: 10 Stück à 0,40 € Einkauf über 7 Tage → Monat 4,00 €, ein Tag 0,57 €; ohne Einkaufspreis 0 €", lauf() {
    const zeilen = [{ umsatz_berechnet: 10, verkauf_berechnet: 10, einkaufspreis_zum_besuch: 0.4, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    gleich(wareneinsatzImZeitraum(zeilen, "2026-12-01", "2026-12-31"), 4);
    gleich(wareneinsatzImZeitraum(zeilen, "2026-12-21", "2026-12-21"), 0.57);
    gleich(wareneinsatzImZeitraum(zeilen, "2026-11-01", "2026-11-30"), 0);
    gleich(wareneinsatzImZeitraum([{ umsatz_berechnet: 5, verkauf_berechnet: 5, einkaufspreis_zum_besuch: null, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }], "2026-12-01", "2026-12-31"), 0);
  } },
  { name: "Schwundkosten im Zeitraum: 3 Stück à 0,40 € und 2 Stück à 0,5333 € = 2,27 €; Einträge außerhalb oder ohne Preis zählen nicht", lauf() {
    const schwund = [
      { datum: "2026-12-23", menge: 3, einkaufspreis: 0.4 },
      { datum: "2026-12-21", menge: 2, einkaufspreis: 0.5333 },
      { datum: "2026-12-20", menge: 9, einkaufspreis: 0.4 },
      { datum: "2026-12-23", menge: 1 },
      null
    ];
    gleich(schwundkostenImZeitraum(schwund, "2026-12-21", "2026-12-27"), 2.27);
    gleich(schwundkostenImZeitraum(schwund, "2026-12-24", "2026-12-27"), 0);
    gleich(schwundkostenImZeitraum([], "2026-12-21", "2026-12-27"), 0);
  } },
  { name: "Daten und Schätzung im Zeitraum: 7-Tage-Besuch ist keine Schätzung, 8-Tage-Besuch schon; Zeile ohne Verkauf zählt als Daten", lauf() {
    const kurz = [{ umsatz_berechnet: 7, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    gleich(datenImZeitraum(kurz, "2026-12-21", "2026-12-27"), true);
    gleich(datenImZeitraum(kurz, "2026-12-22", "2026-12-27"), false);
    gleich(schaetzungImZeitraum(kurz, "2026-12-21", "2026-12-27"), false);
    const lang = [{ umsatz_berechnet: 8, zeitraum_von: "2026-12-13", zeitraum_bis: "2026-12-21" }];
    gleich(schaetzungImZeitraum(lang, "2026-12-21", "2026-12-27"), true);
    gleich(schaetzungImZeitraum(lang, "2026-11-01", "2026-11-30"), false);
    gleich(schaetzungImZeitraum([{ umsatz_berechnet: 8 }], "2026-12-21", "2026-12-27"), false);
    gleich(datenImZeitraum([{ umsatz_berechnet: 0, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }], "2026-12-21", "2026-12-21"), true);
  } },
  { name: "Kennzahlen im Zeitraum: 14,00 € Umsatz, 7,00 € Wareneinsatz, 7,00 € Rohgewinn, Marge 50 %, 1,00 € Schwund → 6,00 € Gewinn nach Schwund", lauf() {
    const zeilen = [{ umsatz_berechnet: 14, verkauf_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" }];
    const schwund = [{ datum: "2026-12-23", menge: 2, einkaufspreis: 0.5 }];
    const k = kennzahlenImZeitraum(zeilen, schwund, "2026-12-21", "2026-12-27");
    gleich(k.umsatz, 14);
    gleich(k.wareneinsatz, 7);
    gleich(k.rohgewinn, 7);
    gleich(k.marge, 50);
    gleich(k.schwundkosten, 1);
    gleich(k.gewinnNachSchwund, 6);
    gleich(k.vorhanden, true);
    gleich(k.schaetzung, false);
    const leer = kennzahlenImZeitraum(zeilen, schwund, "2026-12-28", "2027-01-03");
    gleich(leer.umsatz, 0);
    gleich(leer.wareneinsatz, 0);
    gleich(leer.marge, null);
    gleich(leer.schwundkosten, 0);
    gleich(leer.gewinnNachSchwund, 0);
    gleich(leer.vorhanden, false);
  } },
  { name: "Vergleich: 36 statt 30 → +6,00 € und +20 %; 10 statt 20 → −10,00 € und −50 %; Vergleichswert 0 → Prozent n. v.; ohne Daten → n. v.", lauf() {
    gleich(vergleichBerechnen(36, 30, true), { vorhanden: true, differenz: 6, prozent: 20 });
    const minus = vergleichBerechnen(10, 20, true);
    gleich(minus.vorhanden, true);
    gleich(minus.differenz, -10);
    gleich(minus.prozent, -50);
    gleich(vergleichBerechnen(5, 0, true), { vorhanden: true, differenz: 5, prozent: null });
    gleich(vergleichBerechnen(5, 0, false), { vorhanden: false, differenz: null, prozent: null });
  } },
  { name: "Vergleich mit Zehntel-Rundung (Marge): 49,96 statt 50,02 → −0,1; winzige Abweichung ergibt 0 und 0 %, kein −0", lauf() {
    const a = vergleichBerechnen(49.96, 50.02, true, 1);
    gleich(a.vorhanden, true);
    gleich(a.differenz, -0.1);
    const b = vergleichBerechnen(50, 50.02, true, 1);
    gleich(b.differenz, 0);
    const c = vergleichBerechnen(10, 10, true);
    gleich(c.prozent, 0);
  } },
  { name: "Auswertung Woche mit Vorperiode und Vorjahr: Umsatz 14,00 € statt 7,00 € (+100 %) und statt 10,00 € (+40 %); Gewinn nach Schwund 6,00 €", lauf() {
    const zeilen = [
      { umsatz_berechnet: 14, verkauf_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { umsatz_berechnet: 7, verkauf_berechnet: 7, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-13", zeitraum_bis: "2026-12-20" },
      { umsatz_berechnet: 10, verkauf_berechnet: 10, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2025-12-20", zeitraum_bis: "2025-12-27" }
    ];
    const schwund = [
      { datum: "2026-12-23", menge: 2, einkaufspreis: 0.5 },
      { datum: "2026-12-16", menge: 1, einkaufspreis: 0.5 },
      { datum: "2025-12-24", menge: 1, einkaufspreis: 0.5 }
    ];
    const a = auswertungBerechnen(zeilen, schwund, "woche", "2026-12-21", "2026-12-27");
    gleich(a.art, "woche");
    gleich(a.zeitraum, { von: "2026-12-21", bis: "2026-12-27" });
    gleich(a.kennzahlen.umsatz, 14);
    gleich(a.kennzahlen.wareneinsatz, 7);
    gleich(a.kennzahlen.rohgewinn, 7);
    gleich(a.kennzahlen.marge, 50);
    gleich(a.kennzahlen.schwundkosten, 1);
    gleich(a.kennzahlen.gewinnNachSchwund, 6);
    gleich(a.vorperiode.zeitraum, { von: "2026-12-14", bis: "2026-12-20" });
    gleich(a.vorperiode.umsatz, { vorhanden: true, differenz: 7, prozent: 100 });
    gleich(a.vorperiode.wareneinsatz, { vorhanden: true, differenz: 3.5, prozent: 100 });
    gleich(a.vorperiode.rohgewinn, { vorhanden: true, differenz: 3.5, prozent: 100 });
    gleich(a.vorperiode.marge, { vorhanden: true, differenz: 0, prozent: 0 });
    gleich(a.vorperiode.gewinnNachSchwund, { vorhanden: true, differenz: 3, prozent: 100 });
    gleich(a.vorjahr.zeitraum, { von: "2025-12-21", bis: "2025-12-27" });
    gleich(a.vorjahr.umsatz, { vorhanden: true, differenz: 4, prozent: 40 });
    gleich(a.vorjahr.gewinnNachSchwund.differenz, 1.5);
    gleich(Math.round(a.vorjahr.gewinnNachSchwund.prozent * 100) / 100, 33.33);
  } },
  { name: "Auswertung ohne Vergleichsdaten: Vorperiode und Vorjahr sind n. v.; Monat und Jahr vergleichen mit Vorperiode und Vorjahr", lauf() {
    const zeilen = [{ umsatz_berechnet: 10, verkauf_berechnet: 10, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" }];
    const a = auswertungBerechnen(zeilen, [], "woche", "2026-12-21", "2026-12-27");
    gleich(a.kennzahlen.umsatz, 10);
    gleich(a.vorperiode.umsatz, { vorhanden: false, differenz: null, prozent: null });
    gleich(a.vorjahr.gewinnNachSchwund.vorhanden, false);
    const m = auswertungBerechnen(zeilen, [], "monat", "2026-12-01", "2026-12-31");
    gleich(m.vorperiode.zeitraum, { von: "2026-11-01", bis: "2026-11-30" });
    gleich(m.vorjahr.zeitraum, { von: "2025-12-01", bis: "2025-12-31" });
    gleich(m.vorperiode.umsatz.vorhanden, false);
    const j = auswertungBerechnen(zeilen, [], "jahr", "2026-01-01", "2026-12-31");
    gleich(j.kennzahlen.umsatz, 10);
    gleich(j.vorperiode.zeitraum, { von: "2025-01-01", bis: "2025-12-31" });
    gleich(j.vorjahr.zeitraum, { von: "2025-01-01", bis: "2025-12-31" });
    gleich(j.vorperiode.umsatz.vorhanden, false);
  } },

  // ----- Produktanalyse: Bestseller, Ladenhüter, Marge (Schritt 28) -----
  { name: "Produktwerte: Gummibärchen 14 Stück (14 €, 7 € Wareneinsatz, 7 € Rohgewinn, 50 %), Lakritz 4 Stück, Schokolade 3 Stück; Kaugummi im Fach mit 0 Stück (Marge n. v.); Altprodukt und __TEST__ fehlen", lauf() {
    const produkte = [
      { id: 1, name: "Gummibärchen" }, { id: 2, name: "Lakritz" }, { id: 3, name: "Schokolade" },
      { id: 4, name: "Altprodukt", aktiv: false }, { id: 5, name: "Kaugummi" }, { id: 99, name: "__TEST__" }
    ];
    const faecher = [{ produkt_id: 1 }, { produkt_id: 2 }, { produkt_id: 3 }, { produkt_id: 5 }];
    const zeilen = [
      { produkt_id: 1, umsatz_berechnet: 14, verkauf_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { produkt_id: 2, umsatz_berechnet: 4, verkauf_berechnet: 4, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { produkt_id: 3, umsatz_berechnet: 3, verkauf_berechnet: 3, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" }
    ];
    const werte = produktWerteImZeitraum(zeilen, produkte, faecher, "2026-12-21", "2026-12-27");
    gleich(werte.map((w) => w.produktId), [1, 2, 3, 5]);
    const g = werte.find((w) => w.produktId === 1);
    gleich(g.name, "Gummibärchen");
    gleich(g.stueck, 14);
    gleich(g.umsatz, 14);
    gleich(g.wareneinsatz, 7);
    gleich(g.rohgewinn, 7);
    gleich(g.marge, 50);
    const l = werte.find((w) => w.produktId === 2);
    gleich([l.stueck, l.umsatz, l.wareneinsatz, l.rohgewinn, l.marge], [4, 4, 2, 2, 50]);
    const s = werte.find((w) => w.produktId === 3);
    gleich([s.stueck, s.umsatz, s.wareneinsatz, s.rohgewinn, s.marge], [3, 3, 1.5, 1.5, 50]);
    const k = werte.find((w) => w.produktId === 5);
    gleich([k.stueck, k.umsatz, k.wareneinsatz, k.rohgewinn, k.marge, k.vorhanden], [0, 0, 0, 0, null, false]);
  } },
  { name: "Produktwerte tagesgenau: 14 Stück über 8 Tage (19.–27.12.), davon 7 Tage in der Woche → 12,25 Stück und 12,25 € Umsatz, Wareneinsatz 6,13 €, Rohgewinn 6,12 €, Marge 49,96 %", lauf() {
    const zeilen = [{ produkt_id: 11, umsatz_berechnet: 14, verkauf_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-19", zeitraum_bis: "2026-12-27" }];
    const werte = produktWerteImZeitraum(zeilen, [{ id: 11, name: "Test" }], [], "2026-12-21", "2026-12-27");
    gleich(werte.length, 1);
    gleich(werte[0].stueck, 12.25);
    gleich(werte[0].umsatz, 12.25);
    gleich(werte[0].wareneinsatz, 6.13);
    gleich(werte[0].rohgewinn, 6.12);
    gleich(Math.round(werte[0].marge * 100) / 100, 49.96);
  } },
  { name: "Produktwert ohne Einkaufspreis: Wareneinsatz 0, Rohgewinn = Umsatz, Marge 100 %", lauf() {
    const zeilen = [{ produkt_id: 11, umsatz_berechnet: 5, verkauf_berechnet: 5, einkaufspreis_zum_besuch: null, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }];
    const werte = produktWerteImZeitraum(zeilen, [{ id: 11, name: "Test" }], [], "2026-12-21", "2026-12-21");
    gleich([werte[0].stueck, werte[0].umsatz, werte[0].wareneinsatz, werte[0].rohgewinn, werte[0].marge], [5, 5, 0, 5, 100]);
  } },
  { name: "Rangfolge: nach Stückzahl, Umsatz und Rohgewinn absteigend; bei Gleichstand entscheidet der Name", lauf() {
    const werte = [
      { produktId: 1, name: "B", stueck: 5, umsatz: 10, rohgewinn: 4 },
      { produktId: 2, name: "A", stueck: 5, umsatz: 12, rohgewinn: 4 },
      { produktId: 3, name: "C", stueck: 2, umsatz: 8, rohgewinn: 5 }
    ];
    gleich(rangfolgeSortieren(werte, "stueck").map((w) => w.name), ["A", "B", "C"]);
    gleich(rangfolgeSortieren(werte, "umsatz").map((w) => w.name), ["A", "B", "C"]);
    gleich(rangfolgeSortieren(werte, "rohgewinn").map((w) => w.name), ["C", "A", "B"]);
    gleich(werte.map((w) => w.name), ["B", "A", "C"]);   // Original bleibt unverändert
  } },
  { name: "Ladenhüter: 4 Produkte (14, 4, 3, 0 Stück), Durchschnitt 5,25 → nur Kaugummi mit 0 Stück (unter 50 % des Durchschnitts); unterste 20 % greift bei 4 Produkten nicht", lauf() {
    const werte = ["Gummibärchen", "Lakritz", "Schokolade", "Kaugummi"].map((name, i) => ({ name: name, stueck: [14, 4, 3, 0][i] }));
    const lh = ladenhueterErmitteln(werte);
    gleich(lh.length, 1);
    gleich(lh[0].name, "Kaugummi");
    gleich(lh[0].stueck, 0);
    gleich(lh[0].unten, false);
    gleich(lh[0].unterDurchschnitt, true);
  } },
  { name: "Ladenhüter: 5 Produkte mit je 10 Stück → das letzte in der Rangfolge (Name E) zählt, weil es in den untersten 20 Prozent liegt", lauf() {
    const werte = ["A", "B", "C", "D", "E"].map((name) => ({ name: name, stueck: 10 }));
    const lh = ladenhueterErmitteln(werte);
    gleich(lh.length, 1);
    gleich(lh[0].name, "E");
    gleich(lh[0].unten, true);
    gleich(lh[0].unterDurchschnitt, false);
  } },
  { name: "Ladenhüter: 10 Produkte → die letzten beiden in der Rangfolge (2 von 10 = 20 Prozent); bei 2 Produkten (10 und 9 Stück) keiner, (10 und 2 Stück) das mit 2 Stück", lauf() {
    const zehn = [];
    for (let i = 1; i <= 10; i++) zehn.push({ name: "P" + i, stueck: 20 - i });
    const lhZehn = ladenhueterErmitteln(zehn);
    gleich(lhZehn.map((w) => w.name), ["P10", "P9"]);
    gleich(lhZehn.map((w) => w.unten), [true, true]);
    gleich(ladenhueterErmitteln([{ name: "A", stueck: 10 }, { name: "B", stueck: 9 }]).length, 0);
    const zwei = ladenhueterErmitteln([{ name: "A", stueck: 10 }, { name: "B", stueck: 2 }]);
    gleich(zwei.length, 1);
    gleich(zwei[0].name, "B");
    gleich(zwei[0].unterDurchschnitt, true);
    gleich(zwei[0].unten, false);
  } },
  { name: "Produktauswertung Woche und Monat: Rangfolgen nach Stückzahl, Umsatz, Rohgewinn; Ladenhüter Kaugummi; Durchschnitt 5,25 Stück; im Monat zählt der frühere Besuch mit (Gummibärchen 21 Stück)", lauf() {
    const produkte = [
      { id: 1, name: "Gummibärchen" }, { id: 2, name: "Lakritz" }, { id: 3, name: "Schokolade" }, { id: 5, name: "Kaugummi" }
    ];
    const faecher = [{ produkt_id: 1 }, { produkt_id: 2 }, { produkt_id: 3 }, { produkt_id: 5 }];
    const zeilen = [
      { produkt_id: 1, umsatz_berechnet: 14, verkauf_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { produkt_id: 1, umsatz_berechnet: 7, verkauf_berechnet: 7, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-13", zeitraum_bis: "2026-12-20" },
      { produkt_id: 2, umsatz_berechnet: 4, verkauf_berechnet: 4, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { produkt_id: 3, umsatz_berechnet: 3, verkauf_berechnet: 3, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" }
    ];
    const woche = produktauswertungImZeitraum(zeilen, produkte, faecher, "2026-12-21", "2026-12-27");
    gleich(woche.rangfolgeStueck.map((w) => w.name), ["Gummibärchen", "Lakritz", "Schokolade", "Kaugummi"]);
    gleich(woche.rangfolgeUmsatz.map((w) => w.umsatz), [14, 4, 3, 0]);
    gleich(woche.rangfolgeRohgewinn.map((w) => w.rohgewinn), [7, 2, 1.5, 0]);
    gleich(woche.durchschnittStueck, 5.25);
    gleich(woche.ladenhueter.map((w) => w.name), ["Kaugummi"]);
    const monat = produktauswertungImZeitraum(zeilen, produkte, faecher, "2026-12-01", "2026-12-31");
    const gMonat = monat.rangfolgeStueck.find((w) => w.name === "Gummibärchen");
    gleich([gMonat.stueck, gMonat.umsatz, gMonat.wareneinsatz, gMonat.rohgewinn, gMonat.marge], [21, 21, 10.5, 10.5, 50]);
    gleich(monat.rangfolgeStueck[0].name, "Gummibärchen");
  } },

  // ----- Verkaufstempo und Reichweite (Schritt 29) -----
  { name: "Verkaufstempo 28 Tage: 28 Stück in 28 Tagen (25.11.–22.12.) → 1 Stück pro Tag, 30 Stück pro Monat, 28 Tage mit Daten, kein 'wenig Daten'", lauf() {
    const zeilen = [{ produkt_id: 11, verkauf_berechnet: 28, umsatz_berechnet: 28, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-11-24", zeitraum_bis: "2026-12-22" }];
    const t = verkaufstempoErmitteln(zeilen, 11, "2026-12-22", 28);
    gleich(t.vorhanden, true);
    gleich(t.proTag, 1);
    gleich(t.proMonat, 30);
    gleich(t.vorhandeneTage, 28);
    gleich(t.wenigDaten, false);
  } },
  { name: "Verkaufstempo mit wenig Daten: 14 Stück in 7 Tagen (16.–22.12.) → 2 pro Tag, 60 pro Monat, 7 Tage mit Daten, wenigDaten true", lauf() {
    const zeilen = [{ produkt_id: 11, verkauf_berechnet: 14, umsatz_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-15", zeitraum_bis: "2026-12-22" }];
    const t = verkaufstempoErmitteln(zeilen, 11, "2026-12-22", 28);
    gleich(t.vorhanden, true);
    gleich(t.proTag, 2);
    gleich(t.proMonat, 60);
    gleich(t.vorhandeneTage, 7);
    gleich(t.wenigDaten, true);
    gleich(verkaufstempoProTag(zeilen, 11, "2026-12-22", 28), 2);
  } },
  { name: "Verkaufstempo ohne Daten (leer oder älter als 28 Tage): vorhanden false, proTag und proMonat null, wenigDaten false", lauf() {
    const alt = [{ produkt_id: 11, verkauf_berechnet: 500, zeitraum_von: "2026-10-01", zeitraum_bis: "2026-11-01" }];
    const t = verkaufstempoErmitteln(alt, 11, "2026-12-22", 28);
    gleich(t, { vorhanden: false, proTag: null, proMonat: null, vorhandeneTage: 0, wenigDaten: false });
    gleich(verkaufstempoProTag(alt, 11, "2026-12-22", 28), null);
  } },
  { name: "Verkaufstempo 0: Besuch mit 0 Verkäufen im Zeitraum → vorhanden true, proTag 0, 2 Tage mit Daten, wenigDaten true", lauf() {
    const zeilen = [{ produkt_id: 11, verkauf_berechnet: 0, umsatz_berechnet: 0, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }];
    const t = verkaufstempoErmitteln(zeilen, 11, "2026-12-22", 28);
    gleich(t.vorhanden, true);
    gleich(t.proTag, 0);
    gleich(t.proMonat, 0);
    gleich(t.vorhandeneTage, 2);
    gleich(t.wenigDaten, true);
  } },
  { name: "Reichweite: Bestand 10 bei Tempo 2 = 5 Tage; Bestand 5 bei Tempo 0,5 = 10 Tage; Bestand 0 = 0 Tage; Tempo 0 oder null → nicht berechenbar (null)", lauf() {
    gleich(reichweiteTage(10, 2), 5);
    gleich(reichweiteTage(5, 0.5), 10);
    gleich(reichweiteTage(0, 2), 0);
    gleich(reichweiteTage(10, 0), null);
    gleich(reichweiteTage(10, null), null);
    gleich(reichweiteTage(-1, 2), null);
  } },
  { name: "Fach-Reichweiten: sortiert nach Fachnummer, nur belegte Fächer mit bekanntem Produkt; gleiches Produkt in zwei Fächern hat dasselbe Tempo, verschiedene Bestände; Tempo 0 → Reichweite null", lauf() {
    const produkte = [{ id: 1, name: "Gummibärchen" }, { id: 2, name: "Lakritz" }, { id: 3, name: "Schokolade" }, { id: 99, name: "__TEST__" }];
    const faecher = [
      { id: 11, nummer: 2, produkt_id: 2, bestand_aktuell: 10 },
      { id: 12, nummer: 1, produkt_id: 1, bestand_aktuell: 5 },
      { id: 13, nummer: 3, produkt_id: null, bestand_aktuell: 0 },
      { id: 14, nummer: 4, produkt_id: 99, bestand_aktuell: 3 },
      { id: 15, nummer: 5, produkt_id: 3, bestand_aktuell: 8 },
      { id: 16, nummer: 6, produkt_id: 1, bestand_aktuell: 10 }
    ];
    const zeilen = [
      { produkt_id: 1, verkauf_berechnet: 28, umsatz_berechnet: 28, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-11-24", zeitraum_bis: "2026-12-22" },
      { produkt_id: 2, verkauf_berechnet: 14, umsatz_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-15", zeitraum_bis: "2026-12-22" },
      { produkt_id: 3, verkauf_berechnet: 0, umsatz_berechnet: 0, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }
    ];
    const liste = fachReichweiten(zeilen, produkte, faecher, "2026-12-22", 28);
    gleich(liste.map((f) => f.fachNummer), [1, 2, 5, 6]);
    gleich(liste[0].produktName, "Gummibärchen");
    gleich(liste[0].bestand, 5);
    gleich(liste[0].tempo.proTag, 1);
    gleich(liste[0].tempo.wenigDaten, false);
    gleich(liste[0].reichweite, 5);
    gleich(liste[1].produktName, "Lakritz");
    gleich(liste[1].tempo.proTag, 2);
    gleich(liste[1].tempo.wenigDaten, true);
    gleich(liste[1].reichweite, 5);
    gleich(liste[2].produktName, "Schokolade");
    gleich(liste[2].tempo.vorhanden, true);
    gleich(liste[2].tempo.proTag, 0);
    gleich(liste[2].reichweite, null);
    gleich(liste[3].produktName, "Gummibärchen");
    gleich(liste[3].bestand, 10);
    gleich(liste[3].reichweite, 10);
  } },

  // ----- Portfolio-Analyse -----
  { name: "Portfolio-Analyse: vier Felder – 30 Stück/30 € Star, 25/5 Melkkuh, 5/25 Fragezeichen, 0/0 Sorgenkind; Durchschnitt 15 und 15", lauf() {
    const werte = [
      { produktId: 1, name: "Star", stueck: 30, rohgewinn: 30 },
      { produktId: 2, name: "Melkkuh", stueck: 25, rohgewinn: 5 },
      { produktId: 3, name: "Fragezeichen", stueck: 5, rohgewinn: 25 },
      { produktId: 4, name: "Sorgenkind", stueck: 0, rohgewinn: 0 }
    ];
    const p = portfolioAnalyse(werte);
    gleich(p.mittelMenge, 15);
    gleich(p.mittelGewinn, 15);
    gleich(p.produkte.map((x) => x.klasse), ["star", "melkkuh", "fragezeichen", "sorgenkind"]);
    gleich(p.produkte.map((x) => x.klasseName), ["Star", "Melkkuh", "Fragezeichen", "Sorgenkind"]);
  } },
  { name: "Portfolio-Analyse: genau im Durchschnitt zählt als hoch; 20/10, 10/4, 10/4, 0/2 → Star, Melkkuh, Melkkuh, Sorgenkind; 20/10, 10/5, 10/5, 0/0 → alle drei oberen Star, 0/0 Sorgenkind", lauf() {
    const a = portfolioAnalyse([
      { produktId: 1, name: "A", stueck: 20, rohgewinn: 10 },
      { produktId: 2, name: "B", stueck: 10, rohgewinn: 4 },
      { produktId: 3, name: "C", stueck: 10, rohgewinn: 4 },
      { produktId: 4, name: "D", stueck: 0, rohgewinn: 2 }
    ]);
    gleich(a.mittelMenge, 10);
    gleich(a.mittelGewinn, 5);
    gleich(a.produkte.map((x) => x.klasse), ["star", "melkkuh", "melkkuh", "sorgenkind"]);
    const b = portfolioAnalyse([
      { produktId: 1, name: "A", stueck: 20, rohgewinn: 10 },
      { produktId: 2, name: "B", stueck: 10, rohgewinn: 5 },
      { produktId: 3, name: "C", stueck: 10, rohgewinn: 5 },
      { produktId: 4, name: "D", stueck: 0, rohgewinn: 0 }
    ]);
    gleich(b.produkte.map((x) => x.klasse), ["star", "star", "star", "sorgenkind"]);
  } },
  { name: "Portfolio-Analyse: Sortierung nach Stück absteigend, dann Rohgewinn absteigend, dann Name; 9/2, 5/3, 5/3, 5/1 → Y, A, Z, X", lauf() {
    const p = portfolioAnalyse([
      { produktId: 1, name: "Z", stueck: 5, rohgewinn: 3 },
      { produktId: 2, name: "X", stueck: 5, rohgewinn: 1 },
      { produktId: 3, name: "Y", stueck: 9, rohgewinn: 2 },
      { produktId: 4, name: "A", stueck: 5, rohgewinn: 3 }
    ]);
    gleich(p.produkte.map((x) => x.name), ["Y", "A", "Z", "X"]);
  } },
  { name: "Portfolio-Analyse leer: keine Produkte, Durchschnitt 0, leere Liste; alles 0 → alle Sorgenkind", lauf() {
    const leer = portfolioAnalyse([]);
    gleich(leer.mittelMenge, 0);
    gleich(leer.mittelGewinn, 0);
    gleich(leer.produkte, []);
    const nullen = portfolioAnalyse([
      { produktId: 1, name: "A", stueck: 0, rohgewinn: 0 },
      { produktId: 2, name: "B", stueck: 0, rohgewinn: 0 }
    ]);
    gleich(nullen.mittelMenge, 0);
    gleich(nullen.mittelGewinn, 0);
    gleich(nullen.produkte.map((x) => x.klasse), ["sorgenkind", "sorgenkind"]);
  } },
  { name: "Portfolio-Analyse: fehlende oder ungültige Werte zählen als 0; Verlust ist niedrig; 20/-5 → Sorgenkind", lauf() {
    const p = portfolioAnalyse([
      { produktId: 1, name: "Gut", stueck: 20, rohgewinn: 10 },
      { produktId: 2, name: "Ohne", stueck: NaN, rohgewinn: "5" },
      { produktId: 3, name: "Verlust", stueck: 20, rohgewinn: -5 }
    ]);
    gleich(p.mittelMenge, 13.333333333333334);
    gleich(p.mittelGewinn, 1.6666666666666667);
    gleich(p.produkte.map((x) => x.name), ["Gut", "Verlust", "Ohne"]);
    gleich(p.produkte.map((x) => x.stueck), [20, 20, 0]);
    gleich(p.produkte.map((x) => x.rohgewinn), [10, -5, 0]);
    gleich(p.produkte.map((x) => x.klasse), ["star", "melkkuh", "sorgenkind"]);
  } },
  { name: "Portfolio-Analyse: einziges Produkt mit Verkauf und Gewinn → Star; Produkt ohne Verkauf und mit Verlust → Sorgenkind", lauf() {
    const gut = portfolioAnalyse([{ produktId: 1, name: "Gummibärchen", stueck: 12, rohgewinn: 6 }]);
    gleich(gut.produkte.map((x) => x.klasse), ["star"]);
    const schlecht = portfolioAnalyse([{ produktId: 1, name: "Lakritz", stueck: 0, rohgewinn: -2 }]);
    gleich(schlecht.produkte.map((x) => x.klasse), ["sorgenkind"]);
  } },
  { name: "Portfolio-Analyse mit Produktwerten aus dem Zeitraum: Gummibärchen Star; Lakritz, Schokolade, Kaugummi Sorgenkind", lauf() {
    const produkte = [{ id: 1, name: "Gummibärchen" }, { id: 2, name: "Lakritz" }, { id: 3, name: "Schokolade" }, { id: 5, name: "Kaugummi" }];
    const faecher = [{ produkt_id: 1 }, { produkt_id: 2 }, { produkt_id: 3 }, { produkt_id: 5 }];
    const zeilen = [
      { produkt_id: 1, umsatz_berechnet: 14, verkauf_berechnet: 14, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { produkt_id: 2, umsatz_berechnet: 4, verkauf_berechnet: 4, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" },
      { produkt_id: 3, umsatz_berechnet: 3, verkauf_berechnet: 3, einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-27" }
    ];
    const werte = produktWerteImZeitraum(zeilen, produkte, faecher, "2026-12-21", "2026-12-27");
    const p = portfolioAnalyse(werte);
    gleich(p.produkte.map((x) => x.name), ["Gummibärchen", "Lakritz", "Schokolade", "Kaugummi"]);
    gleich(p.produkte.map((x) => x.klasse), ["star", "sorgenkind", "sorgenkind", "sorgenkind"]);
    gleich(p.produkte[0].stueck, 14);
    gleich(p.produkte[0].rohgewinn, 7);
    gleich(p.produkte[3].stueck, 0);
    gleich(p.produkte[3].rohgewinn, 0);
  } },
  { name: "Median der Besuchsabstände: 7 Tage; ignoriert Entwürfe, stornierte und gleiche Tage; ohne Abstand null", lauf() {
    const b = (datum, status) => ({ datum: datum, status: status || "abgeschlossen" });
    gleich(medianBesuchsabstand([b("2026-12-08"), b("2026-12-01"), b("2026-12-15")]), 7);
    gleich(medianBesuchsabstand([b("2026-12-01"), b("2026-12-06"), b("2026-12-15"), b("2026-12-25"), b("2027-01-10")]), 9.5);
    gleich(medianBesuchsabstand([b("2026-12-01"), b("2026-12-05", "Entwurf"), b("2026-12-20", "storniert"), b("2026-12-08"), b("2026-12-15")]), 7);
    gleich(medianBesuchsabstand([b("2026-12-01"), b("2026-12-01"), b("2026-12-08")]), 7);
    gleich(medianBesuchsabstand([b("2026-12-08"), b("2026-12-01")]), 7);
    gleich(medianBesuchsabstand([b("2026-12-01")]), null);
    gleich(medianBesuchsabstand([]), null);
    gleich(medianBesuchsabstand([
      { status: "abgeschlossen", datum_zeit: "2026-12-01T10:00:00.000Z" },
      { status: "abgeschlossen", datum_zeit: "2026-12-08T10:00:00.000Z" }
    ]), 7);
  } },
  { name: "Nächster Besuch: kleinstes Fach (10−2)/2 = 4 Tage → Vorschlag in 3 Tagen; freie Fächer und __TEST__ ignoriert", lauf() {
    const produkte = [
      { id: 1, name: "Gummibärchen", mindestbestand: 2 },
      { id: 2, name: "Lakritz", mindestbestand: 0 },
      { id: 99, name: "__TEST__", mindestbestand: 0 }
    ];
    const faecher = [
      { id: 11, nummer: 2, produkt_id: 2, bestand_aktuell: 5, kapazitaet: 10 },
      { id: 12, nummer: 1, produkt_id: 1, bestand_aktuell: 10, kapazitaet: 20 },
      { id: 13, nummer: 3, produkt_id: null, bestand_aktuell: 0, kapazitaet: 10 },
      { id: 14, nummer: 4, produkt_id: 99, bestand_aktuell: 5, kapazitaet: 10 }
    ];
    const zeilen = [
      { produkt_id: 1, verkauf_berechnet: 14, zeitraum_von: "2026-12-15", zeitraum_bis: "2026-12-22" },
      { produkt_id: 2, verkauf_berechnet: 28, zeitraum_von: "2026-11-24", zeitraum_bis: "2026-12-22" }
    ];
    const n = naechsterBesuchErmitteln(zeilen, produkte, faecher, "2026-12-22");
    gleich(n.tage, 3);
    gleich(n.sofort, false);
    gleich(n.kleinsterTage, 4);
    gleich(n.engstesFach.fachNummer, 1);
    gleich(n.engstesFach.produktName, "Gummibärchen");
    gleich(n.engstesFach.mindestbestand, 2);
    gleich(n.engstesFach.tageBisMindestbestand, 4);
    gleich(n.faecher.length, 2);
    gleich(n.faecher.map((f) => f.fachNummer), [1, 2]);
    gleich(n.faecher.map((f) => f.tageBisMindestbestand), [4, 5]);
  } },
  { name: "Nächster Besuch: unter Mindestbestand → sofort; 6,5 Tage → Vorschlag 5 Tage; ohne Verkaufstempo → null", lauf() {
    const produkte = [{ id: 1, name: "Gummibärchen", mindestbestand: 3 }];
    const zeilen = [{ produkt_id: 1, verkauf_berechnet: 14, zeitraum_von: "2026-12-15", zeitraum_bis: "2026-12-22" }];
    const unter = naechsterBesuchErmitteln(zeilen, produkte,
      [{ id: 1, nummer: 1, produkt_id: 1, bestand_aktuell: 1, kapazitaet: 20 }], "2026-12-22");
    gleich(unter.tage, 0);
    gleich(unter.sofort, true);
    gleich(unter.kleinsterTage, -1);
    gleich(unter.engstesFach.fachNummer, 1);
    const knapp = naechsterBesuchErmitteln(zeilen, produkte,
      [{ id: 1, nummer: 1, produkt_id: 1, bestand_aktuell: 16, kapazitaet: 20 }], "2026-12-22");
    gleich(knapp.kleinsterTage, 6.5);
    gleich(knapp.tage, 5);
    gleich(knapp.sofort, false);
    const ohne = naechsterBesuchErmitteln([], produkte,
      [{ id: 1, nummer: 1, produkt_id: 1, bestand_aktuell: 10, kapazitaet: 20 }], "2026-12-22");
    gleich(ohne.tage, null);
    gleich(ohne.sofort, false);
    gleich(ohne.kleinsterTage, null);
    gleich(ohne.engstesFach, null);
    gleich(ohne.faecher.length, 1);
    gleich(ohne.faecher[0].tempoProTag, null);
    gleich(ohne.faecher[0].tageBisMindestbestand, null);
    const tempoNull = naechsterBesuchErmitteln(
      [{ produkt_id: 1, verkauf_berechnet: 0, zeitraum_von: "2026-12-20", zeitraum_bis: "2026-12-21" }],
      produkte, [{ id: 1, nummer: 1, produkt_id: 1, bestand_aktuell: 10, kapazitaet: 20 }], "2026-12-22");
    gleich(tempoNull.tage, null);
    gleich(tempoNull.faecher[0].tempoProTag, 0);
    gleich(tempoNull.faecher[0].tageBisMindestbestand, null);
  } },
  { name: "Auffüllvorschläge: Bedarf 17, Menge 12; Begrenzung auf Kapazität mit Warnung; Tempo 0; keine Daten", lauf() {
    const produkte = [
      { id: 11, name: "Gummibärchen" }, { id: 12, name: "Lakritz" }, { id: 13, name: "Schokolade" },
      { id: 14, name: "Kaugummi" }, { id: 15, name: "Bonbons" }
    ];
    const zeile = (id, verkauf, von, bis) => ({ produkt_id: id, verkauf_berechnet: verkauf, zeitraum_von: von, zeitraum_bis: bis });
    const zeilen = [
      zeile(11, 14, "2026-12-15", "2026-12-22"),
      zeile(12, 14, "2026-12-15", "2026-12-22"),
      zeile(13, 14, "2026-12-15", "2026-12-22"),
      zeile(14, 0, "2026-12-20", "2026-12-21")
    ];
    const faecher = [
      { id: 1, nummer: 1, produkt_id: 11, bestand_aktuell: 5, kapazitaet: 20 },
      { id: 2, nummer: 2, produkt_id: 12, bestand_aktuell: 15, kapazitaet: 20 },
      { id: 3, nummer: 3, produkt_id: 13, bestand_aktuell: 3, kapazitaet: 10 },
      { id: 4, nummer: 4, produkt_id: 14, bestand_aktuell: 4, kapazitaet: 10 },
      { id: 5, nummer: 5, produkt_id: 15, bestand_aktuell: 4, kapazitaet: 10 }
    ];
    const v = auffuellvorschlaege(zeilen, produkte, faecher, "2026-12-22", 7, 1.2, 28);
    gleich(v.length, 5);
    gleich(v.map((x) => x.fachNummer), [1, 2, 3, 4, 5]);
    gleich(v[0].tempoProTag, 2);
    gleich(v[0].tageBisBesuch, 7);
    gleich(v[0].bedarf, 17);
    gleich(v[0].auffuellmenge, 12);
    gleich(v[0].fachZuKlein, false);
    gleich(v[0].berechenbar, true);
    gleich(v[1].bedarf, 17);
    gleich(v[1].auffuellmenge, 2);
    gleich(v[1].fachZuKlein, false);
    gleich(v[2].bedarf, 17);
    gleich(v[2].auffuellmenge, 7);
    gleich(v[2].fachZuKlein, true);
    gleich(v[3].tempoProTag, 0);
    gleich(v[3].bedarf, 0);
    gleich(v[3].auffuellmenge, 0);
    gleich(v[3].fachZuKlein, false);
    gleich(v[3].berechenbar, true);
    gleich(v[4].berechenbar, false);
    gleich(v[4].tempoProTag, null);
    gleich(v[4].bedarf, null);
    gleich(v[4].auffuellmenge, null);
    gleich(v[4].fachZuKlein, false);
  } },
  { name: "Auffüllvorschläge: Rundung 2,5 × 14 × 1,2 = 42 (nicht 43); ungültige Werte → 14 Tage und 1,2; Menge nie unter 0", lauf() {
    const produkte = [{ id: 1, name: "Gummibärchen" }];
    const zeilen = [{ produkt_id: 1, verkauf_berechnet: 35, zeitraum_von: "2026-12-08", zeitraum_bis: "2026-12-22" }];
    const faecher = [{ id: 1, nummer: 1, produkt_id: 1, bestand_aktuell: 10, kapazitaet: 50 }];
    const v = auffuellvorschlaege(zeilen, produkte, faecher, "2026-12-22", 14, 1.2, 28);
    gleich(v[0].tempoProTag, 2.5);
    gleich(v[0].bedarf, 42);
    gleich(v[0].auffuellmenge, 32);
    gleich(v[0].fachZuKlein, false);
    const ersatz = auffuellvorschlaege(zeilen, produkte, faecher, "2026-12-22", 0, 0, 28);
    gleich(ersatz[0].tageBisBesuch, 14);
    gleich(ersatz[0].sicherheitsfaktor, 1.2);
    gleich(ersatz[0].bedarf, 42);
    gleich(ersatz[0].auffuellmenge, 32);
    const voll = auffuellvorschlaege(zeilen, produkte,
      [{ id: 1, nummer: 1, produkt_id: 1, bestand_aktuell: 50, kapazitaet: 50 }], "2026-12-22", 14, 1.2, 28);
    gleich(voll[0].bedarf, 42);
    gleich(voll[0].auffuellmenge, 0);
    gleich(voll[0].fachZuKlein, false);
  } },
  { name: "Fachanalyse: 10 Fächer mit 30…1 € Rohgewinn pro Woche; Durchschnitt 22,30 €; Austausch nur für die untersten 2 (8 und 1 €)", lauf() {
    const werte = [30, 30, 30, 30, 30, 30, 24, 10, 8, 1];
    const produkte = werte.map((w, i) => ({ id: 100 + i, name: "P" + (i + 1) }));
    const faecher = werte.map((w, i) => ({ id: 200 + i, nummer: i + 1, produkt_id: 100 + i, kapazitaet: 10, bestand_aktuell: 5 }));
    const belegungen = werte.map((w, i) => ({ fach_id: 200 + i, produkt_id: 100 + i, von_datum: "2026-10-01", bis_datum: null }));
    const zeilen = werte.map((w, i) => {
      const verkauf = w * 8;
      return { fach_id: 200 + i, produkt_id: 100 + i, verkauf_berechnet: verkauf, umsatz_berechnet: verkauf * 1.5,
        einkaufspreis_zum_besuch: 0.5, zeitraum_von: "2026-10-26", zeitraum_bis: "2026-12-22" };
    });
    const a = fachanalyseErmitteln(zeilen, faecher, produkte, belegungen, "2026-12-22");
    gleich(a.anzahlMitWert, 10);
    gleich(Math.round(a.durchschnittProWoche * 100) / 100, 22.3);
    gleich(a.austausch.map((e) => e.fachNummer), [10, 9]);
    gleich(a.austausch.map((e) => e.rohgewinnProWoche), [1, 8]);
    const f8 = a.faecher[7];
    const f9 = a.faecher[8];
    const f10 = a.faecher[9];
    gleich(f10.rang, 10); gleich(f10.unterste, true); gleich(f10.genugDaten, true); gleich(f10.datentage, 56); gleich(f10.wochen, 8);
    gleich(f9.rang, 9); gleich(f9.unterste, true); gleich(f9.austausch, true);
    gleich(f8.rang, 8); gleich(f8.unterste, false); gleich(f8.rohgewinnProWoche, 10); gleich(f8.austausch, false);
    gleich(a.faecher[0].rohgewinnProWoche, 30); gleich(a.faecher[0].rang, 1); gleich(a.faecher[0].austausch, false);
  } },
  { name: "Fachanalyse: Gewichtung über Belegungshistorie (nur gültige Tage zählen); Fach ohne Daten bleibt null; ohne Belegungen zählt die ganze Zeile", lauf() {
    const produkte = [{ id: 1, name: "Gummibärchen" }, { id: 2, name: "Lakritz" }];
    const faecher = [
      { id: 11, nummer: 2, produkt_id: 2, kapazitaet: 10, bestand_aktuell: 5 },
      { id: 12, nummer: 1, produkt_id: 1, kapazitaet: 10, bestand_aktuell: 5 }
    ];
    const belegungen = [
      { fach_id: 12, produkt_id: 1, von_datum: "2026-06-01", bis_datum: "2026-10-01" },
      { fach_id: 12, produkt_id: 1, von_datum: "2026-11-01", bis_datum: null },
      { fach_id: 12, produkt_id: 2, von_datum: "2026-10-01", bis_datum: "2026-11-01" }
    ];
    const zeile = (fachId, produktId, von, bis) => ({ fach_id: fachId, produkt_id: produktId, verkauf_berechnet: 40, umsatz_berechnet: 60, einkaufspreis_zum_besuch: 0.5, zeitraum_von: von, zeitraum_bis: bis });
    const zeilen = [
      zeile(12, 1, "2026-09-29", "2026-10-03"),
      zeile(12, 1, "2026-10-30", "2026-11-03"),
      zeile(12, 1, "2026-11-03", "2026-12-22"),
      zeile(11, 1, "2026-11-03", "2026-12-22")
    ];
    const a = fachanalyseErmitteln(zeilen, faecher, produkte, belegungen, "2026-12-22");
    gleich(a.faecher.length, 2);
    gleich(a.faecher[0].fachNummer, 1);
    gleich(a.faecher[0].datentage, 83);
    gleich(Math.round(a.faecher[0].rohgewinnProWoche * 100) / 100, 6.75);
    gleich(a.faecher[0].genugDaten, true);
    gleich(a.faecher[0].rang, 1);
    gleich(a.faecher[0].austausch, false);
    gleich(a.faecher[1].fachNummer, 2);
    gleich(a.faecher[1].rohgewinnProWoche, null);
    gleich(a.faecher[1].datentage, null);
    gleich(a.faecher[1].genugDaten, false);
    gleich(a.faecher[1].rang, null);
    gleich(a.faecher[1].unterste, false);
    gleich(a.anzahlMitWert, 1);
    const ohne = fachanalyseErmitteln(zeilen, faecher, produkte, [], "2026-12-22");
    gleich(Math.round(ohne.faecher[0].rohgewinnProWoche * 100) / 100, 10.12);
  } },
  { name: "Fachanalyse: 8 Wochen nur bei mindestens 56 Tagen; genau 50 % des Durchschnitts ist kein Austausch", lauf() {
    const produkte = [{ id: 1, name: "Gummibärchen" }, { id: 2, name: "Lakritz" }];
    const faecher = [
      { id: 11, nummer: 1, produkt_id: 1, kapazitaet: 10, bestand_aktuell: 5 },
      { id: 12, nummer: 2, produkt_id: 2, kapazitaet: 10, bestand_aktuell: 5 }
    ];
    const zeile = (produktId, verkauf, von, bis) => ({
      fach_id: produktId === 1 ? 11 : 12, produkt_id: produktId,
      verkauf_berechnet: verkauf, umsatz_berechnet: verkauf * 1.5, einkaufspreis_zum_besuch: 0.5,
      zeitraum_von: von, zeitraum_bis: bis
    });
    const zeilen = [
      zeile(1, 300, "2026-10-11", "2026-11-20"),
      zeile(2, 100, "2026-10-11", "2026-11-20")
    ];
    let a = fachanalyseErmitteln(zeilen, faecher, produkte, [], "2026-12-21");
    gleich(a.faecher[0].rohgewinnProWoche, 30);
    gleich(a.faecher[1].rohgewinnProWoche, 10);
    gleich(a.faecher[1].datentage, 70);
    gleich(a.faecher[1].genugDaten, true);
    gleich(a.faecher[1].unterste, true);
    gleich(a.faecher[1].austausch, false);
    zeilen[1].verkauf_berechnet = 99;
    zeilen[1].umsatz_berechnet = 99 * 1.5;
    a = fachanalyseErmitteln(zeilen, faecher, produkte, [], "2026-12-21");
    gleich(a.faecher[1].rohgewinnProWoche, 9.9);
    gleich(Math.round(a.durchschnittProWoche * 100) / 100, 19.95);
    gleich(a.faecher[1].austausch, true);
    gleich(a.austausch.map((e) => e.produktName), ["Lakritz"]);
    // 8 Wochen nur bei mindestens 56 Tagen: 56 Tage reichen, 55 Tage nicht.
    const genau = fachanalyseErmitteln(
      [zeile(1, 240, "2026-10-25", "2026-11-20"), zeile(2, 80, "2026-10-25", "2026-11-20")],
      faecher, produkte, [], "2026-12-21");
    gleich(genau.faecher[1].datentage, 56);
    gleich(genau.faecher[1].genugDaten, true);
    const kurz = fachanalyseErmitteln(
      [zeile(1, 240, "2026-10-26", "2026-11-20"), zeile(2, 80, "2026-10-26", "2026-11-20")],
      faecher, produkte, [], "2026-12-21");
    gleich(kurz.faecher[1].datentage, 55);
    gleich(kurz.faecher[1].genugDaten, false);
    gleich(kurz.faecher[1].austausch, false);
    gleich(kurz.austausch, []);
  } },
  { name: "Saison (2 Monate): Verkauf pro Monat der letzten 2 Monate, Index = Monat / Durchschnitt; unter 60 Tagen Hinweis (kein Index)", lauf() {
    const produkte = [
      { id: 1, name: "Gummibärchen" },
      { id: 2, name: "Lakritz" },
      { id: 3, name: "__TEST__" }
    ];
    const zeilen = [
      { produkt_id: 1, verkauf_berechnet: 30, umsatz_berechnet: 0, zeitraum_von: "2026-11-01", zeitraum_bis: "2026-11-30" },
      { produkt_id: 1, verkauf_berechnet: 10, umsatz_berechnet: 0, zeitraum_von: "2026-12-01", zeitraum_bis: "2026-12-31" },
      { produkt_id: 2, verkauf_berechnet: 5, umsatz_berechnet: 0, zeitraum_von: "2026-12-01", zeitraum_bis: "2026-12-31" }
    ];
    const s = saisonAnalyse(zeilen, produkte, "2026-12-31");
    gleich(s.genugDaten, true);
    gleich(s.fenster.von, "2026-11-01");
    gleich(s.fenster.bis, "2026-12-31");
    gleich(s.produkte.map((p) => p.name), ["Gummibärchen", "Lakritz"]);
    const g = s.produkte[0];
    gleich(g.genugDaten, true);
    gleich(g.datentage, 60);
    gleich(g.gesamt, 40);
    gleich(g.durchschnittProMonat, 20);
    gleich(g.monate.length, 2);
    gleich(g.monate[0].monat, 11);
    gleich(g.monate[0].jahr, 2026);
    gleich(g.monate[0].verkauf, 30);
    gleich(g.monate[0].index, 1.5);
    gleich(g.monate[1].monat, 12);
    gleich(g.monate[1].verkauf, 10);
    gleich(g.monate[1].index, 0.5);
    const l = s.produkte[1];
    gleich(l.genugDaten, false);
    gleich(l.datentage, 30);
    gleich(l.fehlendeTage, 30);
    gleich(l.monate, []);
    gleich(l.durchschnittProMonat, null);
  } },
  { name: "Umsatz und Gewinn gesamt: summiert alle Besuchszeilen; fehlende Werte zählen als 0", lauf() {
    const zeilen = [
      { umsatz_berechnet: 10, verkauf_berechnet: 10, einkaufspreis_zum_besuch: 0.5 },
      { umsatz_berechnet: 5.55, verkauf_berechnet: 3, einkaufspreis_zum_besuch: 1 },
      { umsatz_berechnet: null },
      null
    ];
    gleich(umsatzGesamt(zeilen), 15.55);
    gleich(rohgewinnGesamt(zeilen), 7.55);
    gleich(umsatzGesamt([]), 0);
    gleich(rohgewinnGesamt(null), 0);
  } },
  { name: "Saison-Historie: nur mit genug Daten, ersetzt am selben Tag, behält höchstens maximum Einträge", lauf() {
    const saison = { genugDaten: true, fenster: { von: "2026-11-01", bis: "2026-12-31" }, produkte: [
      { name: "A", genugDaten: true, gesamt: 40, durchschnittProMonat: 20,
        monate: [{ jahr: 2026, monat: 11, verkauf: 30, index: 1.5 }, { jahr: 2026, monat: 12, verkauf: 10, index: 0.5 }] },
      { name: "B", genugDaten: false, gesamt: null, durchschnittProMonat: null, monate: [] }
    ] };
    let h = saisonHistorieAktualisieren([], saison, "2026-12-31T10:00:00.000Z", 12);
    gleich(h.length, 1);
    gleich(h[0].produkte.length, 1);
    gleich(h[0].produkte[0].name, "A");
    gleich(h[0].produkte[0].monate.length, 2);
    gleich(h[0].fenster, { von: "2026-11-01", bis: "2026-12-31" });
    const geaendert = Object.assign({}, saison, { produkte: [Object.assign({}, saison.produkte[0], { gesamt: 42 })] });
    h = saisonHistorieAktualisieren(h, geaendert, "2026-12-31T18:00:00.000Z", 12);
    gleich(h.length, 1);
    gleich(h[0].produkte[0].gesamt, 42);
    h = saisonHistorieAktualisieren(h, saison, "2027-01-01T09:00:00.000Z", 12);
    gleich(h.length, 2);
    h = saisonHistorieAktualisieren(h, saison, "2027-01-02T09:00:00.000Z", 1);
    gleich(h.length, 1);
    gleich(h[0].erstelltAm, "2027-01-02T09:00:00.000Z");
    const ohne = saisonHistorieAktualisieren([], Object.assign({}, saison, { genugDaten: false }), "2026-12-31T10:00:00.000Z", 12);
    gleich(ohne, []);
  } },
  { name: "Heatmap Wochen: Zeilen Mo–So, Spalten KW 50–52; 14 Stück in 7 Tagen = 2 pro Tag; 21.12.2026 liegt in KW 52", lauf() {
    const zeilen = [{ produkt_id: 1, verkauf_berechnet: 14, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    const h = heatmapErmitteln(zeilen, "2026-12-22", "woche", 3);
    gleich(h.art, "woche");
    gleich(h.wochentage, ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
    gleich(h.spalten.map((s) => s.label), ["KW 50", "KW 51", "KW 52"]);
    gleich(h.spalten[0].werte, [0, 0, 0, 0, 0, 0, 0]);
    gleich(h.spalten[1].werte, [0, 2, 2, 2, 2, 2, 2]);
    gleich(h.spalten[2].werte, [2, 0, 0, 0, 0, 0, 0]);
    gleich(h.spalten[1].titel, "Woche 14.12.2026 – 20.12.2026");
    gleich(h.maxWert, 2);
    gleich(h.gesamt, 14);
  } },
  { name: "Heatmap Monate: Spalten Nov 26 und Dez 26; Zellen sind Summen je Wochentag im Monat", lauf() {
    const zeilen = [
      { produkt_id: 1, verkauf_berechnet: 7, zeitraum_von: "2026-11-01", zeitraum_bis: "2026-11-08" },
      { produkt_id: 2, verkauf_berechnet: 14, zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }
    ];
    const h = heatmapErmitteln(zeilen, "2026-12-22", "monat", 2);
    gleich(h.art, "monat");
    gleich(h.spalten.map((s) => s.label), ["Nov 26", "Dez 26"]);
    gleich(h.spalten[0].titel, "November 2026");
    gleich(h.spalten[0].werte, [1, 1, 1, 1, 1, 1, 1]);
    gleich(h.spalten[1].werte, [2, 2, 2, 2, 2, 2, 2]);
    gleich(h.maxWert, 2);
    gleich(h.gesamt, 21);
    const leer = heatmapErmitteln([], "2026-12-22", "woche", 2);
    gleich(leer.spalten.length, 2);
    gleich(leer.maxWert, 0);
    gleich(leer.gesamt, 0);
  } },
  { name: "Bestseller je Monat: meistverkauftes Produkt pro Kalendermonat, gleichmäßig auf Tage verteilt", lauf() {
    const produkte = [{ id: 1, name: "Gummi" }, { id: 2, name: "Schoko" }, { id: 3, name: "__TEST__" }];
    const zeilen = [
      { produkt_id: 1, verkauf_berechnet: 10, zeitraum_von: "2026-01-01", zeitraum_bis: "2026-01-10" },
      { produkt_id: 2, verkauf_berechnet: 20, zeitraum_von: "2026-01-01", zeitraum_bis: "2026-01-10" },
      { produkt_id: 1, verkauf_berechnet: 4, zeitraum_von: "2026-02-01", zeitraum_bis: "2026-02-04" },
      { produkt_id: 3, verkauf_berechnet: 99, zeitraum_von: "2026-01-01", zeitraum_bis: "2026-01-31" }
    ];
    const b = bestsellerProMonatErmitteln(zeilen, produkte, "2026-01-01", "2026-02-28");
    gleich(b.monate.length, 2);
    gleich(b.monate[0].name, "Januar 2026");
    gleich(b.monate[0].bestseller.name, "Schoko");
    gleich(b.monate[0].bestseller.stueck, 20);
    gleich(b.monate[0].gesamt, 30);
    gleich(b.monate[1].name, "Februar 2026");
    gleich(b.monate[1].bestseller.name, "Gummi");
    gleich(b.monate[1].bestseller.stueck, 4);
    gleich(b.monate[1].gesamt, 4);
    const leer = bestsellerProMonatErmitteln(zeilen, produkte, "2026-03-01", "2026-03-31");
    gleich(leer.monate.length, 1);
    gleich(leer.monate[0].bestseller, null);
    gleich(leer.monate[0].gesamt, 0);
  } },
  { name: "Heatmap Produkte pro Besuch: verkaufte Stück je Produkt und Besuch im Jahr, nicht pro Tag", lauf() {
    const produkte = [{ id: 1, name: "Gummi" }, { id: 2, name: "Schoko" }, { id: 3, name: "__TEST__" }];
    const zeilen = [
      { besuch_id: 10, produkt_id: 1, verkauf_berechnet: 5, zeitraum_von: "2026-03-01", zeitraum_bis: "2026-03-10" },
      { besuch_id: 10, produkt_id: 2, verkauf_berechnet: 2, zeitraum_von: "2026-03-01", zeitraum_bis: "2026-03-10" },
      { besuch_id: 11, produkt_id: 1, verkauf_berechnet: 9, zeitraum_von: "2026-05-01", zeitraum_bis: "2026-05-12" },
      { besuch_id: 11, produkt_id: 2, verkauf_berechnet: 0, zeitraum_von: "2026-05-01", zeitraum_bis: "2026-05-12" },
      { besuch_id: 12, produkt_id: 1, verkauf_berechnet: 4, zeitraum_von: "2025-12-01", zeitraum_bis: "2025-12-20" },
      { besuch_id: 13, produkt_id: 3, verkauf_berechnet: 7, zeitraum_von: "2026-06-01", zeitraum_bis: "2026-06-05" }
    ];
    const h = heatmapProdukteProBesuch(zeilen, produkte, "2026-01-01", "2026-12-31");
    gleich(h.spalten.map((s) => s.label), ["10.03.", "12.05."]);
    gleich(h.spalten[0].titel, "Besuch am 10.03.2026 (Zeitraum 01.03.2026 – 10.03.2026)");
    gleich(h.produkte.map((p) => p.name), ["Gummi", "Schoko"]);
    gleich(h.produkte[0].werte, [5, 9]);
    gleich(h.produkte[0].gesamt, 14);
    gleich(h.produkte[1].werte, [2, 0]);
    gleich(h.produkte[1].gesamt, 2);
    gleich(h.maxWert, 9);
    gleich(h.gesamt, 16);
    const leer = heatmapProdukteProBesuch([], produkte, "2026-01-01", "2026-12-31");
    gleich(leer.spalten, []);
    gleich(leer.produkte, []);
    gleich(leer.gesamt, 0);
  } },
  { name: "Diagramm-Verlauf Wochen: Umsatz und Rohgewinn je KW, gleichmäßig auf Tage verteilt (21 € / 14 € über 7 Tage → KW 51: 18/12, KW 52: 3/2)", lauf() {
    const zeilen = [{ produkt_id: 1, verkauf_berechnet: 14, umsatz_berechnet: 21, einkaufspreis_zum_besuch: 0.5,
      zeitraum_von: "2026-12-14", zeitraum_bis: "2026-12-21" }];
    const v = umsatzVerlaufErmitteln(zeilen, "2026-12-22", "woche", 2);
    gleich(v.art, "woche");
    gleich(v.labels, ["KW 51", "KW 52"]);
    gleich(v.umsatz, [18, 3]);
    gleich(v.rohgewinn, [12, 2]);
    gleich(v.gesamt, 21);
    const voll = umsatzVerlaufErmitteln(zeilen, "2026-12-22", "woche", 12);
    gleich(voll.labels.length, 12);
    gleich(voll.labels[0], "KW 41");
    gleich(voll.labels[11], "KW 52");
    gleich(voll.umsatz[10], 18);
    gleich(voll.umsatz[11], 3);
    gleich(voll.umsatz.slice(0, 10), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  } },
  { name: "Diagramm-Verlauf Monate: Umsatz und Rohgewinn je Monat (45 € / 30 € im November, 0 im Dezember)", lauf() {
    const zeilen = [{ produkt_id: 1, verkauf_berechnet: 30, umsatz_berechnet: 45, einkaufspreis_zum_besuch: 0.5,
      zeitraum_von: "2026-10-31", zeitraum_bis: "2026-11-30" }];
    const v = umsatzVerlaufErmitteln(zeilen, "2026-12-15", "monat", 2);
    gleich(v.art, "monat");
    gleich(v.labels, ["Nov 26", "Dez 26"]);
    gleich(v.umsatz, [45, 0]);
    gleich(v.rohgewinn, [30, 0]);
    gleich(v.gesamt, 45);
    const leer = umsatzVerlaufErmitteln([], "2026-12-15", "woche", 3);
    gleich(leer.gesamt, 0);
    gleich(leer.umsatz, [0, 0, 0]);
  } }
];
