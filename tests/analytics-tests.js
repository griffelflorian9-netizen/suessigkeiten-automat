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
  } }
];
