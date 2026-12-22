// Testfälle für js/csv.js: Zahlenformat, Anführungszeichen, Tabellen, Dateiname und die einzelnen Exporte.
// Die Tests prüfen nur die reinen Funktionen, ohne Browser und ohne Datenbank.

const CSV_TESTS = [
  { name: "CSV-Zahl: Dezimalkomma, kein Tausenderpunkt, Nullen am Ende weg", lauf() {
    gleich(csvZahl(1234.5), "1234,5");
    gleich(csvZahl(12), "12");
    gleich(csvZahl(0), "0");
    gleich(csvZahl(-2.5), "-2,5");
    gleich(csvZahl(0.1 + 0.2), "0,3");
    gleich(csvZahl(19.99), "19,99");
    gleich(csvZahl(-0.001), "0");
    gleich(csvZahl(12.345, 1), "12,3");
    gleich(csvZahl(12.34, 0), "12");
  } },
  { name: "CSV-Zahl: ungültige Werte werden leer", lauf() {
    gleich(csvZahl(NaN), "");
    gleich(csvZahl(Infinity), "");
    gleich(csvZahl("12,5"), "");
    gleich(csvZahl(null), "");
  } },
  { name: "CSV-Feld: leer, Wahr/Falsch und Text", lauf() {
    gleich(csvFeld(null), "");
    gleich(csvFeld(undefined), "");
    gleich(csvFeld(""), "");
    gleich(csvFeld(true), "ja");
    gleich(csvFeld(false), "nein");
    gleich(csvFeld("Bonbons"), "Bonbons");
    gleich(csvFeld(1.5), "1,5");
  } },
  { name: "CSV-Feld: Semikolon, Anführungszeichen und Zeilenumbruch werden geschützt", lauf() {
    gleich(csvFeld("Cola;Fanta"), "\"Cola;Fanta\"");
    gleich(csvFeld("Er sagte \"Hallo\""), "\"Er sagte \"\"Hallo\"\"\"");
    gleich(csvFeld("Zeile 1\nZeile 2"), "\"Zeile 1\nZeile 2\"");
    gleich(csvFeld("Zeile 1\r\nZeile 2"), "\"Zeile 1\r\nZeile 2\"");
    gleich(csvFeld("  Rand  "), "\"  Rand  \"");
  } },
  { name: "CSV-Zeile: Werte werden mit Semikolon verbunden", lauf() {
    gleich(csvZeileBauen(["Bonbons", 1.5, 2, true]), "Bonbons;1,5;2;ja");
    gleich(csvZeileBauen([]), "");
  } },
  { name: "CSV-Tabelle: BOM am Anfang, Kopfzeile und Zeilen mit CR LF", lauf() {
    const text = csvTabelleBauen(["Produkt", "Stück"], [["Gummi", 2], ["Lakritz", 1.5]]);
    gleich(text.charAt(0), "\uFEFF");
    gleich(text, "\uFEFFProdukt;Stück\r\nGummi;2\r\nLakritz;1,5\r\n");
  } },
  { name: "CSV-Tabelle: nur Kopfzeile und leere Eingaben", lauf() {
    gleich(csvTabelleBauen(["A", "B"], []), "\uFEFFA;B\r\n");
    gleich(csvTabelleBauen(["A"], null), "\uFEFFA\r\n");
    gleich(csvTabelleBauen(null, null), "\uFEFF\r\n");
  } },
  { name: "CSV-Dateiname: Datum, Uhrzeit und bereinigter Name", lauf() {
    gleich(csvDateiname("auswertung-woche-2026-12-22", new Date(2026, 11, 22, 14, 5)),
      "suessigkeiten-automat-auswertung-woche-2026-12-22-2026-12-22_1405.csv");
    gleich(csvDateiname("Besuche für Excel", new Date(2027, 0, 3, 9, 7)),
      "suessigkeiten-automat-Besuche-f-r-Excel-2027-01-03_0907.csv");
    gleich(csvDateiname("", new Date(2026, 11, 22, 8, 0)),
      "suessigkeiten-automat-export-2026-12-22_0800.csv");
  } },
  { name: "CSV-Umlaute: bleiben im Text erhalten", lauf() {
    const text = csvTabelleBauen(["Produkt", "Größe"], [["Gummibärchen", "süß"]]);
    if (!text.includes("Gummibärchen;")) throw new Error("Umlaut fehlt: " + text);
    if (!text.includes(";süß\r\n")) throw new Error("Umlaut fehlt: " + text);
  } },
  { name: "CSV Auswertung: Kennzahlen in einer Zeile mit Komma und leerer Marge", lauf() {
    const text = csvAuswertungBauen("Woche 21.12.2026 – 27.12.2026", {
      umsatz: 120.5, wareneinsatz: 60.25, rohgewinn: 60.25, marge: 50,
      schwundkosten: 2.5, gewinnNachSchwund: 57.75
    });
    gleich(text, "\uFEFFZeitraum;Umsatz in €;Wareneinsatz in €;Rohgewinn in €;Marge in %;Schwundkosten in €;Gewinn nach Schwund in €\r\n" +
      "Woche 21.12.2026 – 27.12.2026;120,5;60,25;60,25;50;2,5;57,75\r\n");
    const ohne = csvAuswertungBauen("Jahr 2026", { umsatz: 0, wareneinsatz: 0, rohgewinn: 0, marge: null, schwundkosten: 0, gewinnNachSchwund: 0 });
    const daten = ohne.split("\r\n")[1];
    gleich(daten, "Jahr 2026;0;0;0;;0;0");
  } },
  { name: "CSV Produkte: alphabetisch, Marge gerundet, leere Marge bleibt leer", lauf() {
    const text = csvProdukteBauen({ werte: [
      { name: "Lakritz", stueck: 10, umsatz: 20, wareneinsatz: 10, rohgewinn: 10, marge: 50 },
      { name: "Gummibärchen", stueck: 100, umsatz: 0, wareneinsatz: 0, rohgewinn: 0, marge: null },
      { name: "Schokolade", stueck: 25.5, umsatz: 1234.56, wareneinsatz: 600, rohgewinn: 634.56, marge: 51.38 }
    ] });
    const teile = text.split("\r\n");
    gleich(teile[0], "\uFEFFProdukt;Verkaufte Stück;Umsatz in €;Wareneinsatz in €;Rohgewinn in €;Marge in %");
    gleich(teile[1], "Gummibärchen;100;0;0;0;");
    gleich(teile[2], "Lakritz;10;20;10;10;50");
    gleich(teile[3], "Schokolade;25,5;1234,56;600;634,56;51,4");
    gleich(teile[4], "");
    gleich(csvProdukteBauen(null), "\uFEFFProdukt;Verkaufte Stück;Umsatz in €;Wareneinsatz in €;Rohgewinn in €;Marge in %\r\n");
  } },
  { name: "CSV Besuche: neueste zuerst, nur abgeschlossen und storniert, Summen je Besuch", lauf() {
    const besuche = [
      { id: 1, status: "abgeschlossen", datum_zeit: new Date(2026, 11, 15, 10, 0).toISOString(), kassendifferenz: 1.5 },
      { id: 2, status: "entwurf", datum_zeit: new Date(2026, 11, 21, 10, 0).toISOString() },
      { id: 3, status: "storniert", datum_zeit: new Date(2026, 11, 20, 18, 45).toISOString(), kassendifferenz: null },
      { id: 4, status: "abgeschlossen", datum_zeit: new Date(2026, 11, 18, 9, 30).toISOString() }
    ];
    const zeilen = [
      { besuch_id: 1, verkauf_berechnet: 3, umsatz_berechnet: 4.5, auffuellmenge: 5, schwund_menge: 0 },
      { besuch_id: 3, verkauf_berechnet: 2, umsatz_berechnet: 3, auffuellmenge: 0, schwund_menge: 0 },
      { besuch_id: 4, verkauf_berechnet: 1, umsatz_berechnet: 1.5, auffuellmenge: 0, schwund_menge: 0 }
    ];
    const teile = csvBesucheBauen(besuche, zeilen).split("\r\n");
    gleich(teile[0], "\uFEFFDatum;Uhrzeit;Status;Verkaufte Stück;Umsatz in €;Kassendifferenz in €");
    gleich(teile[1], "20.12.2026;18:45;storniert;2;3;");
    gleich(teile[2], "18.12.2026;09:30;abgeschlossen;1;1,5;");
    gleich(teile[3], "15.12.2026;10:00;abgeschlossen;3;4,5;1,5");
    gleich(teile.length, 5);
    gleich(teile[4], "");
    if (text0(csvBesucheBauen(besuche, zeilen)).includes("entwurf")) throw new Error("Entwurf darf nicht im CSV stehen.");
  } },
  { name: "CSV Lagerbestand: Preis fehlt → leere Zelle, Werte mit Komma", lauf() {
    const text = csvLagerbestandBauen([
      { name: "Bonbons", bestand: 12, einkaufspreis: 0.5, lagerwert: 6 },
      { name: "Lakritz", bestand: 3, einkaufspreis: null, lagerwert: 1.5 }
    ]);
    const teile = text.split("\r\n");
    gleich(teile[0], "\uFEFFProdukt;Bestand in Stück;Ø Einkaufspreis in €;Lagerwert in €");
    gleich(teile[1], "Bonbons;12;0,5;6");
    gleich(teile[2], "Lakritz;3;;1,5");
  } },
  { name: "CSV Wareneingänge: Datum als TT.MM.JJJJ, Mengen und Preise", lauf() {
    const text = csvWareneingaengeBauen([
      { datum: "2026-12-20", produkt: "Bonbons; sauer", menge: 10, einkaufspreis: 0.45, gesamtpreis: 4.5 }
    ]);
    const teile = text.split("\r\n");
    gleich(teile[0], "\uFEFFDatum;Produkt;Menge in Stück;Einkaufspreis pro Stück in €;Gesamtpreis in €");
    gleich(teile[1], "20.12.2026;\"Bonbons; sauer\";10;0,45;4,5");
  } }
];

// Hilfsfunktion: Text ohne BOM lesen (nur für die Prüfung auf verbotene Inhalte).
function text0(text) {
  return String(text).replace(/^\uFEFF/, "");
}
