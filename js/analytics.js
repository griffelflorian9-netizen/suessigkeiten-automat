// Rechenfunktionen der App (Verkauf, Umsatz, Gewinn, Kassendifferenz).
//
// Diese Datei enthält NUR Rechnungen. Sie greift nicht auf die Datenbank oder die Oberfläche zu.
// Darum kann man jede Funktion einzeln testen (siehe test.html im Hauptordner).
//
// Datumsangaben sind immer Text im Format "JJJJ-MM-TT", z. B. "2026-12-20".
// Geldbeträge sind Zahlen in Euro, z. B. 1.2 für 1,20 €.

// ---------- Hilfsfunktionen ----------

// Rundet einen Euro-Betrag auf ganze Cent (0,5 Cent und mehr wird aufgerundet, auch bei negativen Zahlen).
function aufCentRunden(betrag) {
  const vorzeichen = betrag < 0 ? -1 : 1;
  return vorzeichen * Math.round((Math.abs(betrag) + 1e-9) * 100) / 100;
}

// Prüft, dass ein Wert eine ganze Zahl von 0 oder mehr ist (Stückzahl). Sonst Fehler mit deutschem Text.
function stueckzahlPruefen(wert, name) {
  if (typeof wert !== "number" || !Number.isInteger(wert) || wert < 0) {
    throw new Error(name + " muss eine ganze Zahl von 0 oder mehr sein.");
  }
}

// Text "JJJJ-MM-TT" in Tage seit 1970 umrechnen (in UTC, damit die Sommerzeit nichts verfälscht).
function tagNummer(iso) {
  const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!teile) throw new Error("Ungültiges Datum: " + iso);
  const ms = Date.UTC(Number(teile[1]), Number(teile[2]) - 1, Number(teile[3]));
  const kontrolle = new Date(ms);
  if (kontrolle.getUTCMonth() !== Number(teile[2]) - 1 || kontrolle.getUTCDate() !== Number(teile[3])) {
    throw new Error("Ungültiges Datum: " + iso);
  }
  return Math.round(ms / 86400000);
}

function tagNummerZuDatum(nummer) {
  const d = new Date(nummer * 86400000);
  const monat = String(d.getUTCMonth() + 1).padStart(2, "0");
  const tag = String(d.getUTCDate()).padStart(2, "0");
  return d.getUTCFullYear() + "-" + monat + "-" + tag;
}

// ---------- Verkaufsformel (Spezifikation Abschnitt 5) ----------

// Bestand im Fach direkt nach einem Besuch: gezählter Ist-Bestand plus Auffüllmenge.
function bestandNachBesuch(istBestand, auffuellmenge) {
  stueckzahlPruefen(istBestand, "Der Ist-Bestand");
  stueckzahlPruefen(auffuellmenge, "Die Auffüllmenge");
  return istBestand + auffuellmenge;
}

// Verkauf pro Fach:
//   Verkauf = Bestand nach dem letzten Besuch − Schwund − Ist-Bestand jetzt
// Beim allerersten Besuch gibt es keinen Besuch davor. Dann ist "bestandNachLetztemBesuch"
// der Bestand, den du beim Einrichten des Fachs eingetragen hast.
// Ergebnis: { verkauf: Zahl, negativ: true/false }. Ein negativer Verkauf ist nicht zulässig
// (Zählfehler oder vergessene Auffüllung?) und muss in der Oberfläche eine Warnung auslösen.
function verkaufBerechnen(bestandNachLetztemBesuch, schwund, istBestandJetzt) {
  stueckzahlPruefen(bestandNachLetztemBesuch, "Der Bestand nach dem letzten Besuch");
  stueckzahlPruefen(schwund, "Der Schwund");
  stueckzahlPruefen(istBestandJetzt, "Der Ist-Bestand");
  const verkauf = bestandNachLetztemBesuch - schwund - istBestandJetzt;
  return { verkauf: verkauf, negativ: verkauf < 0 };
}

// ---------- Zeiträume und Tage ----------

// Anzahl Tage zwischen zwei Daten (Besuch davor bis dieser Besuch). Gleicher Tag = 0.
function tageZwischen(vonDatum, bisDatum) {
  return tagNummer(bisDatum) - tagNummer(vonDatum);
}

// Die Tage, auf die der Verkauf eines Besuchszeitraums verteilt wird.
// Ein Besuch deckt den Zeitraum seit dem vorigen Besuch ab. Verteilt wird auf die Tage NACH dem
// vorigen Besuch bis einschließlich zum Besuchstag. Beispiel: voriger Besuch 01.12., dieser 04.12.
// -> 02.12., 03.12., 04.12. (3 Tage). Liegen beide Besuche am selben Tag, zählt dieser eine Tag.
function tageDesZeitraums(vorigerBesuch, dieserBesuch) {
  const von = tagNummer(vorigerBesuch);
  const bis = tagNummer(dieserBesuch);
  if (bis < von) throw new Error("Der Besuch liegt vor dem vorigen Besuch.");
  const anzahl = Math.max(1, bis - von);
  const tage = [];
  for (let i = anzahl - 1; i >= 0; i--) {
    tage.push(tagNummerZuDatum(bis - i));
  }
  return tage;
}

// ---------- Preise ----------

// Welcher Preis galt an einem bestimmten Tag? Eingabe: Preishistorie eines Produkts für EINE Art
// (z. B. nur Verkaufspreise), Einträge mit gueltig_ab und preis. Es gilt der jüngste Eintrag, der
// an diesem Tag oder früher begonnen hat. Gab es noch keinen, nimmt man den frühesten bekannten Preis.
// Ohne Einträge: null.
function preisAmTag(historie, tag) {
  if (!historie || historie.length === 0) return null;
  const sortiert = historie.slice().sort((a, b) => {
    if (a.gueltig_ab !== b.gueltig_ab) return a.gueltig_ab < b.gueltig_ab ? -1 : 1;
    return (a.id || 0) - (b.id || 0);
  });
  let gefunden = sortiert[0];
  for (const eintrag of sortiert) {
    if (eintrag.gueltig_ab <= tag) gefunden = eintrag;
  }
  return gefunden.preis;
}

// ---------- Umsatz, Wareneinsatz, Gewinn (Spezifikation 9.1) ----------

// Wert des Verkaufs eines Besuchszeitraums, tagesgenau:
// Die verkauften Stück werden gleichmäßig auf die Tage des Zeitraums verteilt, und jeder Tag wird mit
// dem Preis bewertet, der an diesem Tag galt. So stimmt der Umsatz auch, wenn der Preis mitten im
// Zeitraum geändert wurde. Ergebnis in Euro, auf Cent gerundet.
function umsatzBerechnen(verkaufStueck, vorigerBesuch, dieserBesuch, verkaufspreisHistorie) {
  stueckzahlPruefen(verkaufStueck, "Die Verkaufsmenge");
  if (verkaufStueck === 0) return 0;
  const tage = tageDesZeitraums(vorigerBesuch, dieserBesuch);
  let preisSumme = 0;
  for (const tag of tage) {
    const preis = preisAmTag(verkaufspreisHistorie, tag);
    if (preis === null) throw new Error("Für diesen Zeitraum ist kein Verkaufspreis bekannt.");
    preisSumme += preis;
  }
  return aufCentRunden((verkaufStueck * preisSumme) / tage.length);
}

// Wareneinsatz = verkaufte Stück mal Einkaufspreis (in Euro, auf Cent gerundet).
function wareneinsatzBerechnen(verkaufStueck, einkaufspreis) {
  stueckzahlPruefen(verkaufStueck, "Die Verkaufsmenge");
  return aufCentRunden(verkaufStueck * einkaufspreis);
}

// Rohgewinn = Umsatz minus Wareneinsatz.
function rohgewinnBerechnen(umsatz, wareneinsatz) {
  return aufCentRunden(umsatz - wareneinsatz);
}

// Marge in Prozent = Rohgewinn geteilt durch Umsatz mal 100. Bei Umsatz 0: null (nicht berechenbar).
function margeProzent(umsatz, wareneinsatz) {
  if (umsatz === 0) return null;
  return ((umsatz - wareneinsatz) / umsatz) * 100;
}

// ---------- Kasse (Spezifikation 9.9) ----------

// Erwarteter Kassenbetrag eines Besuchs: Summe der Umsätze aller Fächer.
// "faecher" ist eine Liste mit Einträgen { verkauf: Stück, verkaufspreisHistorie: [...] }.
// Normalerweise gilt für alle Fächer derselbe vorige Besuch. Hat ein Fach seit dem letzten Besuch ein
// neues Produkt bekommen, kann man bei diesem Fach ein eigenes "vorigerBesuch" angeben (Datum), ab dem gezählt wird.
function kasseErwartet(faecher, vorigerBesuch, dieserBesuch) {
  let summe = 0;
  for (const fach of faecher) {
    const von = fach.vorigerBesuch || vorigerBesuch;
    summe += umsatzBerechnen(fach.verkauf, von, dieserBesuch, fach.verkaufspreisHistorie);
  }
  return aufCentRunden(summe);
}

// Kassendifferenz = gezählt minus erwartet. Negativ bedeutet Fehlbetrag.
function kassendifferenz(gezaehlt, erwartet) {
  return aufCentRunden(gezaehlt - erwartet);
}

// Kumulierte Kassendifferenz über mehrere Besuche.
function kassendifferenzKumuliert(differenzen) {
  let summe = 0;
  for (const d of differenzen) summe += d;
  return aufCentRunden(summe);
}

// Ist die Kassendifferenz größer als üblich? Die Toleranz ist der GRÖSSERE Wert aus dem Euro-Betrag
// (Standard 2 €) und dem Prozentanteil des erwarteten Betrags (Standard 5 %).
// Beispiel: erwartet 20 € -> Toleranz 2 € (5 % wären nur 1 €). Erwartet 200 € -> Toleranz 10 €.
// Ob die Differenz plus oder minus ist, spielt keine Rolle.
function kassendifferenzAuffaellig(differenz, erwartet, toleranzProzent, toleranzEuro) {
  const grenze = Math.max(toleranzEuro, (erwartet * toleranzProzent) / 100);
  return Math.abs(differenz) > grenze + 1e-9;
}

// Die Toleranzgrenze selbst in Euro (für die Anzeige).
function kassentoleranzGrenze(erwartet, toleranzProzent, toleranzEuro) {
  return aufCentRunden(Math.max(toleranzEuro, (erwartet * toleranzProzent) / 100));
}

// ---------- Durchschnitt aus früheren Besuchen ----------

// Durchschnittlicher Verkauf pro Tag aus früheren Besuchszeilen.
// Eingabe: Liste mit { verkauf: Stück, von: "JJJJ-MM-TT", bis: "JJJJ-MM-TT" } (Zeitraum wie bei tageDesZeitraums).
// Ohne frühere Zeilen: null (kein Durchschnitt bekannt).
function durchschnittVerkaufProTag(fruehere) {
  let stueck = 0;
  let tage = 0;
  for (const zeile of fruehere) {
    stueck += zeile.verkauf;
    tage += tageDesZeitraums(zeile.von, zeile.bis).length;
  }
  return tage === 0 ? null : stueck / tage;
}

// ---------- Lager und Einkaufspreis (Spezifikation 9.1) ----------

// Preis auf 4 Nachkommastellen runden (z. B. 25 € für 60 Stück = 0,4167 € pro Stück).
function preisAufVierStellenRunden(preis) {
  return Math.round((preis + 1e-12) * 10000) / 10000;
}

// Einkaufspreis pro Stück aus dem Gesamtpreis einer Lieferung.
function preisProStueckAusGesamt(gesamtpreis, menge) {
  if (typeof menge !== "number" || !Number.isInteger(menge) || menge <= 0) {
    throw new Error("Die Menge muss eine ganze Zahl über 0 sein.");
  }
  return preisAufVierStellenRunden(gesamtpreis / menge);
}

// Gesamtpreis einer Lieferung aus dem Preis pro Stück (auf Cent gerundet).
function gesamtpreisAusStueckpreis(menge, preisProStueck) {
  if (typeof menge !== "number" || !Number.isInteger(menge) || menge <= 0) {
    throw new Error("Die Menge muss eine ganze Zahl über 0 sein.");
  }
  return aufCentRunden(menge * preisProStueck);
}

// Lagerbestand eines Produkts = Summe aller Wareneingänge minus Summe aller Abgänge
// (Abgänge = ins Automatenfach aufgefüllt, Schwund im Lager). Kann negativ sein, wenn Wareneingänge fehlen.
// Beide Listen enthalten Einträge mit { menge }.
function lagerbestandBerechnen(zugaenge, abgaenge) {
  let summe = 0;
  for (const z of zugaenge) summe += z.menge;
  for (const a of abgaenge) summe -= a.menge;
  return summe;
}

// Gleitender Durchschnitt des Einkaufspreises pro Stück, Stand am Ende von "bisTag".
// zugaenge: [{ tag, menge, preis }] (Wareneingänge), abgaenge: [{ tag, menge }] (Auffüllung, Schwund im Lager).
// Bei jedem Wareneingang wird der Durchschnitt neu gebildet: (Bestand × alter Durchschnitt + Menge × neuer Preis) geteilt
// durch den neuen Bestand. Abgänge ändern den Durchschnitt nicht, nur den Bestand.
// War der Bestand vor einem Wareneingang leer (oder fehlen Daten), gilt der Preis der Lieferung.
// Am selben Tag wird zuerst der Wareneingang gerechnet. Ohne Wareneingang bis zu diesem Tag: null.
function einkaufspreisGleitend(zugaenge, abgaenge, bisTag) {
  const ereignisse = [];
  zugaenge.filter((z) => z.tag <= bisTag).forEach((z) => ereignisse.push({ tag: z.tag, rang: 0, menge: z.menge, preis: z.preis }));
  abgaenge.filter((a) => a.tag <= bisTag).forEach((a) => ereignisse.push({ tag: a.tag, rang: 1, menge: a.menge }));
  ereignisse.sort((x, y) => (x.tag !== y.tag ? (x.tag < y.tag ? -1 : 1) : x.rang - y.rang));

  let bestand = 0;
  let durchschnitt = null;
  for (const e of ereignisse) {
    if (e.rang === 0) {
      if (durchschnitt === null || bestand <= 0) {
        durchschnitt = e.preis;
      } else {
        durchschnitt = (bestand * durchschnitt + e.menge * e.preis) / (bestand + e.menge);
      }
      bestand += e.menge;
    } else {
      bestand -= e.menge;
    }
  }
  return durchschnitt === null ? null : preisAufVierStellenRunden(durchschnitt);
}

// ---------- Schwund (Spezifikation 4 und 9.1) ----------

// Schwundkosten = Menge mal Einkaufspreis, auf Cent gerundet.
// In der Auswertung wird Schwund getrennt als Kosten ausgewiesen (nicht im Wareneinsatz).
function schwundKostenBerechnen(menge, einkaufspreis) {
  stueckzahlPruefen(menge, "Die Schwundmenge");
  return aufCentRunden(menge * einkaufspreis);
}

// ---------- Cockpit: Kennzahlen (Spezifikation 9.8) ----------

// Grenzen der Woche (Montag bis Sonntag), in der ein Tag liegt. Ergebnis: { von, bis } als "JJJJ-MM-TT".
function wochenGrenzen(tagIso) {
  const tag = tagNummer(tagIso);
  const wochentag = new Date(tag * 86400000).getUTCDay();   // 0 = Sonntag, 1 = Montag, ... 6 = Samstag
  const versatz = (wochentag + 6) % 7;                      // Montag = 0 ... Sonntag = 6
  const von = tag - versatz;
  return { von: tagNummerZuDatum(von), bis: tagNummerZuDatum(von + 6) };
}

// Grenzen des Monats, in dem ein Tag liegt. Ergebnis: { von, bis } als "JJJJ-MM-TT".
function monatsGrenzen(tagIso) {
  const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tagIso));
  if (!teile) throw new Error("Ungültiges Datum: " + tagIso);
  tagNummer(tagIso);   // prüft, ob das Datum wirklich existiert
  const jahr = Number(teile[1]);
  const monat = Number(teile[2]);
  const letzterTag = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
  return {
    von: teile[1] + "-" + teile[2] + "-01",
    bis: teile[1] + "-" + teile[2] + "-" + String(letzterTag).padStart(2, "0")
  };
}

// Summiert einen Wert aus Besuchszeilen für einen Zeitraum [vonTag, bisTag].
// Der Wert jeder Zeile wird gleichmäßig auf die Tage ihres Zeitraums verteilt (wie beim Umsatz).
// Zeilen ohne gültigen Zeitraum oder mit ungültigem Wert zählen nicht.
function zeilenWertImZeitraum(zeilen, vonTag, bisTag, wertVon) {
  let summe = 0;
  for (const zeile of zeilen || []) {
    if (!zeile || !zeile.zeitraum_von || !zeile.zeitraum_bis) continue;
    const wert = wertVon(zeile);
    if (typeof wert !== "number" || !isFinite(wert) || wert === 0) continue;
    let tage;
    try {
      tage = tageDesZeitraums(zeile.zeitraum_von, zeile.zeitraum_bis);
    } catch (fehler) {
      continue;
    }
    const treffer = tage.filter((tag) => tag >= vonTag && tag <= bisTag).length;
    if (treffer > 0) summe += (wert * treffer) / tage.length;
  }
  return summe;
}

// Umsatz (in Euro, auf Cent gerundet) aller Besuchszeilen in einem Zeitraum.
function umsatzImZeitraum(zeilen, vonTag, bisTag) {
  return aufCentRunden(zeilenWertImZeitraum(zeilen, vonTag, bisTag, (zeile) => zeile.umsatz_berechnet));
}

// Wareneinsatz-Wert einer einzelnen Besuchszeile in Euro (0, wenn Verkaufsmenge oder Einkaufspreis fehlt).
function wareneinsatzWertVonZeile(zeile) {
  if (typeof zeile.verkauf_berechnet !== "number" || typeof zeile.einkaufspreis_zum_besuch !== "number") return 0;
  return wareneinsatzBerechnen(zeile.verkauf_berechnet, zeile.einkaufspreis_zum_besuch);
}

// Wareneinsatz (in Euro, auf Cent gerundet) aller Besuchszeilen in einem Zeitraum.
// Fehlt der Einkaufspreis einer Zeile, zählt ihr Wareneinsatz als 0.
function wareneinsatzImZeitraum(zeilen, vonTag, bisTag) {
  return aufCentRunden(zeilenWertImZeitraum(zeilen, vonTag, bisTag, wareneinsatzWertVonZeile));
}

// Rohgewinn (Umsatz minus Wareneinsatz, in Euro) aller Besuchszeilen in einem Zeitraum.
function rohgewinnImZeitraum(zeilen, vonTag, bisTag) {
  const umsatz = umsatzImZeitraum(zeilen, vonTag, bisTag);
  const wareneinsatz = wareneinsatzImZeitraum(zeilen, vonTag, bisTag);
  return rohgewinnBerechnen(umsatz, wareneinsatz);
}

// Umsatz (in Euro, auf Cent gerundet) aller Besuchszeilen, also über den ganzen Zeitraum.
// Zeilen ohne gültigen Umsatz zählen als 0.
function umsatzGesamt(zeilen) {
  let summe = 0;
  for (const zeile of zeilen || []) {
    if (zeile && typeof zeile.umsatz_berechnet === "number" && isFinite(zeile.umsatz_berechnet)) {
      summe += zeile.umsatz_berechnet;
    }
  }
  return aufCentRunden(summe);
}

// Gewinn (Rohgewinn = Umsatz minus Wareneinsatz, in Euro) aller Besuchszeilen.
// Zeilen mit fehlenden Werten zählen als 0. Der Gewinn wird nicht gerundet je Zeile, sondern am Ende.
function rohgewinnGesamt(zeilen) {
  let summe = 0;
  for (const zeile of zeilen || []) {
    if (!zeile) continue;
    const umsatz = typeof zeile.umsatz_berechnet === "number" && isFinite(zeile.umsatz_berechnet) ? zeile.umsatz_berechnet : 0;
    summe += umsatz - wareneinsatzWertVonZeile(zeile);
  }
  return aufCentRunden(summe);
}

// Anzahl der Fächer, deren Bestand unter dem Mindestbestand ihres Produkts liegt.
function faecherUnterMindestbestand(faecher, produkte) {
  const produktNachId = {};
  (produkte || []).forEach((p) => { produktNachId[p.id] = p; });
  let anzahl = 0;
  for (const fach of faecher || []) {
    if (fach.produkt_id === null || fach.produkt_id === undefined) continue;
    const produkt = produktNachId[fach.produkt_id];
    if (!produkt || produkt.name === "__TEST__") continue;
    const mindest = produkt.mindestbestand || 0;
    if (mindest > 0 && fach.bestand_aktuell < mindest) anzahl++;
  }
  return anzahl;
}

// Letzter abgeschlossener Besuch (Entwürfe und stornierte Besuche zählen nicht).
// Ergebnis: { besuchId, datum_zeit, differenz, erwartet } oder null.
function letzteKassendifferenz(besuche) {
  const gespeichert = (besuche || []).filter((b) => b && b.status === "abgeschlossen");
  if (gespeichert.length === 0) return null;
  gespeichert.sort((a, b) => (a.datum_zeit !== b.datum_zeit
    ? (a.datum_zeit < b.datum_zeit ? 1 : -1)
    : (b.id || 0) - (a.id || 0)));
  const b = gespeichert[0];
  return {
    besuchId: b.id,
    datum_zeit: b.datum_zeit,
    differenz: typeof b.kassendifferenz === "number" ? b.kassendifferenz : null,
    erwartet: typeof b.bargeld_erwartet === "number" ? b.bargeld_erwartet : null
  };
}

// ---------- Auswertungen nach Woche, Monat, Jahr (Spezifikation 9.1–9.3) ----------

// Grenzen des Jahres, in dem ein Tag liegt. Ergebnis: { von, bis } als "JJJJ-MM-TT".
function jahresGrenzen(tagIso) {
  const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tagIso));
  if (!teile) throw new Error("Ungültiges Datum: " + tagIso);
  tagNummer(tagIso);   // prüft, ob das Datum wirklich existiert
  return { von: teile[1] + "-01-01", bis: teile[1] + "-12-31" };
}

// Grenzen der gewünschten Periode (Art "woche", "monat" oder "jahr"), in der ein Tag liegt.
function zeitraumGrenzen(art, tagIso) {
  if (art === "woche") return wochenGrenzen(tagIso);
  if (art === "monat") return monatsGrenzen(tagIso);
  if (art === "jahr") return jahresGrenzen(tagIso);
  throw new Error("Unbekannte Periode: " + art);
}

// Grenzen der Vorperiode (vorige Woche, voriger Monat, voriges Jahr) zu einem vollen Zeitraum.
// vonTag und bisTag müssen die Grenzen einer ganzen Woche, eines ganzen Monats oder eines ganzen Jahres sein.
function vorperiodenGrenzen(art, vonTag, bisTag) {
  if (art === "woche") {
    return {
      von: tagNummerZuDatum(tagNummer(vonTag) - 7),
      bis: tagNummerZuDatum(tagNummer(bisTag) - 7)
    };
  }
  if (art === "monat" || art === "jahr") {
    const tagDavor = tagNummerZuDatum(tagNummer(vonTag) - 1);
    return art === "monat" ? monatsGrenzen(tagDavor) : jahresGrenzen(tagDavor);
  }
  throw new Error("Unbekannte Periode: " + art);
}

// Grenzen der nächsten Periode (die Woche, der Monat oder das Jahr nach diesem Zeitraum).
function nachperiodenGrenzen(art, vonTag, bisTag) {
  const tagDanach = tagNummerZuDatum(tagNummer(bisTag) + 1);
  return zeitraumGrenzen(art, tagDanach);
}

// Datum um ganze Jahre verschieben ("2028-02-29" minus 1 Jahr = "2027-02-28").
function jahrVerschieben(tagIso, jahre) {
  const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tagIso));
  if (!teile) throw new Error("Ungültiges Datum: " + tagIso);
  tagNummer(tagIso);
  const neuesJahr = Number(teile[1]) + jahre;
  const monat = Number(teile[2]);
  const letzterTag = new Date(Date.UTC(neuesJahr, monat, 0)).getUTCDate();
  const tag = Math.min(Number(teile[3]), letzterTag);
  return String(neuesJahr).padStart(4, "0") + "-" + teile[2] + "-" + String(tag).padStart(2, "0");
}

// Grenzen desselben Zeitraums ein Jahr früher (für den Vergleich mit dem Vorjahr).
function vorjahresGrenzen(vonTag, bisTag) {
  return { von: jahrVerschieben(vonTag, -1), bis: jahrVerschieben(bisTag, -1) };
}

// Die Tage einer Besuchszeile, die in einem Zeitraum liegen. null, wenn die Zeile keinen gültigen
// Zeitraum hat oder kein Tag in den Zeitraum fällt.
function zeileImZeitraum(zeile, vonTag, bisTag) {
  if (!zeile || !zeile.zeitraum_von || !zeile.zeitraum_bis) return null;
  let tage;
  try {
    tage = tageDesZeitraums(zeile.zeitraum_von, zeile.zeitraum_bis);
  } catch (fehler) {
    return null;
  }
  const treffer = tage.filter((tag) => tag >= vonTag && tag <= bisTag);
  return treffer.length > 0 ? { tage: tage, treffer: treffer } : null;
}

// Gibt es mindestens eine Besuchszeile mit einem Tag in diesem Zeitraum? (Für "n. v." beim Vergleich.)
function datenImZeitraum(zeilen, vonTag, bisTag) {
  return (zeilen || []).some((zeile) => zeileImZeitraum(zeile, vonTag, bisTag) !== null);
}

// Ist die Auswertung für diesen Zeitraum eine Schätzung? Ja, wenn ein Besuchszeitraum mit Tagen
// in diesem Zeitraum länger als 1 Woche (mehr als 7 Tage) ist.
function schaetzungImZeitraum(zeilen, vonTag, bisTag) {
  return (zeilen || []).some((zeile) => {
    const treffer = zeileImZeitraum(zeile, vonTag, bisTag);
    return treffer !== null && treffer.tage.length > 7;
  });
}

// Schwundkosten (in Euro, auf Cent gerundet) in einem Zeitraum.
// schwund: Liste mit { datum, menge, einkaufspreis }. Einträge ohne gültiges Datum, Menge oder Preis
// zählen als 0. Der Schwund wird an seinem Datum gebucht (nicht auf Tage verteilt).
function schwundkostenImZeitraum(schwund, vonTag, bisTag) {
  let summe = 0;
  for (const s of schwund || []) {
    if (!s || typeof s.datum !== "string" || s.datum < vonTag || s.datum > bisTag) continue;
    if (typeof s.menge !== "number" || !Number.isInteger(s.menge) || s.menge <= 0) continue;
    if (typeof s.einkaufspreis !== "number" || !isFinite(s.einkaufspreis) || s.einkaufspreis < 0) continue;
    summe += schwundKostenBerechnen(s.menge, s.einkaufspreis);
  }
  return aufCentRunden(summe);
}

// Alle Kennzahlen eines Zeitraums (Spezifikation 9.1 und 9.2):
//   umsatz, wareneinsatz, rohgewinn, marge (in Prozent oder null), schwundkosten (separat),
//   gewinnNachSchwund (Rohgewinn minus Schwundkosten),
//   vorhanden (gibt es Besuchsdaten in diesem Zeitraum?), schaetzung (siehe schaetzungImZeitraum).
function kennzahlenImZeitraum(zeilen, schwund, vonTag, bisTag) {
  const umsatz = umsatzImZeitraum(zeilen, vonTag, bisTag);
  const wareneinsatz = wareneinsatzImZeitraum(zeilen, vonTag, bisTag);
  const rohgewinn = rohgewinnBerechnen(umsatz, wareneinsatz);
  const schwundkosten = schwundkostenImZeitraum(schwund, vonTag, bisTag);
  return {
    umsatz: umsatz,
    wareneinsatz: wareneinsatz,
    rohgewinn: rohgewinn,
    marge: margeProzent(umsatz, wareneinsatz),
    schwundkosten: schwundkosten,
    gewinnNachSchwund: aufCentRunden(rohgewinn - schwundkosten),
    vorhanden: datenImZeitraum(zeilen, vonTag, bisTag),
    schaetzung: schaetzungImZeitraum(zeilen, vonTag, bisTag)
  };
}

// Rundet eine Zahl auf eine bestimmte Anzahl Nachkommastellen (0,5 wird aufgerundet, auch bei negativen Zahlen).
function aufStellenRunden(zahl, stellen) {
  const faktor = Math.pow(10, stellen);
  const vorzeichen = zahl < 0 ? -1 : 1;
  const ergebnis = vorzeichen * Math.round((Math.abs(zahl) + 1e-9) * faktor) / faktor;
  return ergebnis === 0 ? 0 : ergebnis;
}

// Vergleich zweier Werte (aktueller Wert gegen Vergleichswert):
//   differenz = aktuell minus vorher (normal auf Cent gerundet, mit stellen = 1 auf Zehntel, z. B. für Marge in Prozentpunkten),
//   prozent = Veränderung in Prozent (null, wenn vorher 0 ist),
//   vorhanden = false bedeutet "n. v." (keine Daten), dann sind differenz und prozent null.
function vergleichBerechnen(aktuell, vorher, vorhanden, stellen) {
  if (!vorhanden) return { vorhanden: false, differenz: null, prozent: null };
  const differenz = stellen === 1 ? aufStellenRunden(aktuell - vorher, 1) : aufCentRunden(aktuell - vorher);
  let prozent = null;
  if (Math.abs(vorher) > 1e-9) {
    const roh = ((aktuell - vorher) / vorher) * 100;
    prozent = Math.abs(roh) < 1e-9 ? 0 : roh;
  }
  return { vorhanden: true, differenz: differenz, prozent: prozent };
}

// Vollständige Auswertung eines Zeitraums mit Vergleich zur Vorperiode und zum Vorjahr (Spezifikation 9.3).
// art ist "woche", "monat" oder "jahr"; vonTag und bisTag sind die Grenzen dieses Zeitraums.
// Ergebnis: { art, zeitraum: {von,bis}, kennzahlen, vorperiode: {...}, vorjahr: {...} }
// Jeder Vergleichsblock enthält zeitraum, kennzahlen und je Kennzahl einen Vergleich
// (umsatz, wareneinsatz, rohgewinn, marge, gewinnNachSchwund).
// Ein Vergleich ist "n. v.", wenn in diesem Zeitraum oder in der Vergleichsperiode keine Daten sind.
function auswertungBerechnen(zeilen, schwund, art, vonTag, bisTag) {
  const kennzahlen = kennzahlenImZeitraum(zeilen, schwund, vonTag, bisTag);

  const vergleichsBlock = (grenzen) => {
    const k = kennzahlenImZeitraum(zeilen, schwund, grenzen.von, grenzen.bis);
    const vorhanden = kennzahlen.vorhanden && k.vorhanden;
    const margeVergleichbar = vorhanden && kennzahlen.marge !== null && k.marge !== null;
    return {
      zeitraum: grenzen,
      kennzahlen: k,
      umsatz: vergleichBerechnen(kennzahlen.umsatz, k.umsatz, vorhanden),
      wareneinsatz: vergleichBerechnen(kennzahlen.wareneinsatz, k.wareneinsatz, vorhanden),
      rohgewinn: vergleichBerechnen(kennzahlen.rohgewinn, k.rohgewinn, vorhanden),
      marge: vergleichBerechnen(kennzahlen.marge, k.marge, margeVergleichbar, 1),
      gewinnNachSchwund: vergleichBerechnen(kennzahlen.gewinnNachSchwund, k.gewinnNachSchwund, vorhanden)
    };
  };

  return {
    art: art,
    zeitraum: { von: vonTag, bis: bisTag },
    kennzahlen: kennzahlen,
    vorperiode: vergleichsBlock(vorperiodenGrenzen(art, vonTag, bisTag)),
    vorjahr: vergleichsBlock(vorjahresGrenzen(vonTag, bisTag))
  };
}

// ---------- Produktanalyse: Bestseller, Ladenhüter, Marge pro Produkt (Spezifikation 9.4) ----------

const LADENHUETER_ANTEIL = 0.2;            // unterste 20 Prozent der Rangfolge: Ladenhüter
const LADENHUETER_VERKAUF_ANTEIL = 0.5;    // Verkauf unter 50 Prozent des Durchschnitts: Ladenhüter

// Kennzahlen je Produkt in einem Zeitraum (Umsatz, Wareneinsatz, Rohgewinn, Marge), tagesgenau verteilt.
// Aufgenommen werden Produkte, die in einem Fach stecken oder im Zeitraum Besuchsdaten haben.
// Produkte mit dem Namen "__TEST__" werden ignoriert.
// Ergebnis: Liste mit { produktId, name, stueck, umsatz, wareneinsatz, rohgewinn, marge, vorhanden }.
function produktWerteImZeitraum(zeilen, produkte, faecher, vonTag, bisTag) {
  const imFach = {};
  (faecher || []).forEach((f) => {
    if (f && f.produkt_id !== null && f.produkt_id !== undefined) imFach[f.produkt_id] = true;
  });
  const werte = [];
  (produkte || []).forEach((p) => {
    if (!p || p.name === "__TEST__") return;
    const gefiltert = (zeilen || []).filter((z) => z && z.produkt_id === p.id);
    const vorhanden = datenImZeitraum(gefiltert, vonTag, bisTag);
    if (!imFach[p.id] && !vorhanden) return;
    const stueck = zeilenWertImZeitraum(gefiltert, vonTag, bisTag, (z) => z.verkauf_berechnet);
    const umsatz = umsatzImZeitraum(gefiltert, vonTag, bisTag);
    const wareneinsatz = wareneinsatzImZeitraum(gefiltert, vonTag, bisTag);
    const rohgewinn = rohgewinnBerechnen(umsatz, wareneinsatz);
    werte.push({
      produktId: p.id,
      name: p.name,
      stueck: stueck,
      umsatz: umsatz,
      wareneinsatz: wareneinsatz,
      rohgewinn: rohgewinn,
      marge: margeProzent(umsatz, wareneinsatz),
      vorhanden: vorhanden
    });
  });
  return werte;
}

// Sortiert Produktwerte nach einem Feld absteigend (größter Wert zuerst).
// Bei Gleichstand entscheidet der Name.
function rangfolgeSortieren(produktWerte, feld) {
  return (produktWerte || []).slice().sort((a, b) => {
    if (a[feld] !== b[feld]) return b[feld] - a[feld];
    return a.name.localeCompare(b.name, "de");
  });
}

// Ladenhüter (Spezifikation 9.4): Produkte ganz unten in der Stückzahl-Rangfolge (unterste 20 Prozent)
// oder mit einem Verkauf unter 50 Prozent des Durchschnitts aller Produkte.
// "Unterste 20 Prozent" heißt: Rangplatz unter den letzten 20 Prozent der Liste
// (bei 5 Produkten der letzte, bei 10 Produkten die letzten beiden, bei weniger als 5 kein Produkt).
// Ergebnis: Liste der Ladenhüter (schlechtester Verkauf zuerst) mit den Feldern der Produktwerte
// und zwei Zusätzen: unten (in den untersten 20 Prozent) und unterDurchschnitt (unter 50 Prozent des Durchschnitts).
function ladenhueterErmitteln(produktWerte) {
  const liste = (produktWerte || []).slice();
  const anzahl = liste.length;
  if (anzahl === 0) return [];
  const durchschnitt = liste.reduce((summe, w) => summe + w.stueck, 0) / anzahl;
  const nachStueck = rangfolgeSortieren(liste, "stueck");
  const untenAb = Math.ceil(anzahl * (1 - LADENHUETER_ANTEIL));
  const ergebnis = [];
  nachStueck.forEach((w, index) => {
    const unten = index >= untenAb;
    const unterDurchschnitt = durchschnitt > 0 && w.stueck < LADENHUETER_VERKAUF_ANTEIL * durchschnitt;
    if (unten || unterDurchschnitt) {
      ergebnis.push(Object.assign({}, w, { unten: unten, unterDurchschnitt: unterDurchschnitt }));
    }
  });
  return ergebnis.sort((a, b) => (a.stueck !== b.stueck ? a.stueck - b.stueck : a.name.localeCompare(b.name, "de")));
}

// Gesamte Produktauswertung eines Zeitraums: Werte je Produkt, drei Rangfolgen und Ladenhüter.
// Ergebnis: { werte, durchschnittStueck, rangfolgeStueck, rangfolgeUmsatz, rangfolgeRohgewinn, ladenhueter }
function produktauswertungImZeitraum(zeilen, produkte, faecher, vonTag, bisTag) {
  const werte = produktWerteImZeitraum(zeilen, produkte, faecher, vonTag, bisTag);
  const durchschnittStueck = werte.length === 0
    ? 0
    : werte.reduce((summe, w) => summe + w.stueck, 0) / werte.length;
  return {
    werte: werte,
    durchschnittStueck: durchschnittStueck,
    rangfolgeStueck: rangfolgeSortieren(werte, "stueck"),
    rangfolgeUmsatz: rangfolgeSortieren(werte, "umsatz"),
    rangfolgeRohgewinn: rangfolgeSortieren(werte, "rohgewinn"),
    ladenhueter: ladenhueterErmitteln(werte)
  };
}

// ---------- Portfolio-Analyse ----------

// Namen der vier Felder der Portfolio-Analyse.
const PORTFOLIO_NAMEN = {
  star: "Star",
  melkkuh: "Melkkuh",
  fragezeichen: "Fragezeichen",
  sorgenkind: "Sorgenkind"
};

// Portfolio-Analyse: Produkte in vier Felder einteilen.
// X-Achse ist die verkaufte Menge (Stück), Y-Achse der Rohgewinn in Euro.
// Trennlinie ist jeweils der Durchschnitt aller Produkte.
// Ein Wert zählt als hoch, wenn er mindestens den Durchschnitt erreicht und größer als 0 ist.
// Felder: star (Menge hoch, Gewinn hoch), melkkuh (Menge hoch, Gewinn niedrig),
// fragezeichen (Menge niedrig, Gewinn hoch), sorgenkind (Menge niedrig, Gewinn niedrig).
// Fehlende oder ungültige Zahlen zählen als 0.
// Ergebnis: { mittelMenge, mittelGewinn, produkte }
// produkte: Liste mit { produktId, name, stueck, rohgewinn, klasse, klasseName }.
// Sortierung: meiste Stück zuerst, dann höchster Rohgewinn, dann Name.
function portfolioAnalyse(produktWerte) {
  const zahlVon = (wert) => (typeof wert === "number" && isFinite(wert) ? wert : 0);
  const liste = (produktWerte || []).map((w) => ({
    produktId: w.produktId,
    name: w.name,
    stueck: zahlVon(w.stueck),
    rohgewinn: zahlVon(w.rohgewinn)
  }));
  const anzahl = liste.length;
  const mittelMenge = anzahl === 0 ? 0 : liste.reduce((summe, w) => summe + w.stueck, 0) / anzahl;
  const mittelGewinn = anzahl === 0 ? 0 : liste.reduce((summe, w) => summe + w.rohgewinn, 0) / anzahl;
  const produkte = liste.map((w) => {
    const mengeHoch = w.stueck > 0 && w.stueck >= mittelMenge;
    const gewinnHoch = w.rohgewinn > 0 && w.rohgewinn >= mittelGewinn;
    let klasse = "sorgenkind";
    if (mengeHoch && gewinnHoch) klasse = "star";
    else if (mengeHoch) klasse = "melkkuh";
    else if (gewinnHoch) klasse = "fragezeichen";
    return {
      produktId: w.produktId,
      name: w.name,
      stueck: w.stueck,
      rohgewinn: w.rohgewinn,
      klasse: klasse,
      klasseName: PORTFOLIO_NAMEN[klasse]
    };
  }).sort((a, b) => {
    if (a.stueck !== b.stueck) return b.stueck - a.stueck;
    if (a.rohgewinn !== b.rohgewinn) return b.rohgewinn - a.rohgewinn;
    return a.name.localeCompare(b.name, "de");
  });
  return { mittelMenge: mittelMenge, mittelGewinn: mittelGewinn, produkte: produkte };
}

// ---------- Verkaufstempo und Reichweite (Spezifikation 9.4) ----------

// Verkauftes Stück eines Produkts in einem Zeitraum (tagesgenau verteilt, nicht gerundet).
function verkaufStueckImZeitraum(zeilen, produktId, vonTag, bisTag) {
  const gefiltert = (zeilen || []).filter((z) => z && z.produkt_id === produktId);
  return zeilenWertImZeitraum(gefiltert, vonTag, bisTag, (z) => z.verkauf_berechnet);
}

// Verkaufstempo eines Produkts in den letzten "tage" Tagen (Standard 28), tagesgenau verteilt.
// Ergebnis: {
//   vorhanden: Gibt es überhaupt Daten im Zeitfenster?
//   proTag: Stück pro Tag (oder null, wenn vorhanden false),
//   proMonat: Stück pro Monat (proTag mal 30, oder null),
//   vorhandeneTage: Tage vom frühesten Tag mit Daten bis zum Stichtag,
//   wenigDaten: true, wenn weniger als "tage" Tage mit Daten vorliegen
// }
// Gibt es weniger Tage mit Daten, werden die vorhandenen Tage geteilt (alle vorhandenen Daten).
function verkaufstempoErmitteln(zeilen, produktId, tagIso, tage) {
  const anzahl = tage || 28;
  const bisTag = tagNummer(tagIso);
  const vonIso = tagNummerZuDatum(bisTag - (anzahl - 1));
  let summe = 0;
  let fruehester = null;
  for (const zeile of zeilen || []) {
    if (!zeile || zeile.produkt_id !== produktId || !zeile.zeitraum_von || !zeile.zeitraum_bis) continue;
    let tageListe;
    try {
      tageListe = tageDesZeitraums(zeile.zeitraum_von, zeile.zeitraum_bis);
    } catch (fehler) {
      continue;
    }
    const treffer = tageListe.filter((tag) => tag >= vonIso && tag <= tagIso);
    if (treffer.length === 0) continue;
    // Für die Zahl der vorhandenen Tage zählt der früheste Tag mit Daten.
    if (fruehester === null || treffer[0] < fruehester) fruehester = treffer[0];
    const wert = zeile.verkauf_berechnet;
    if (typeof wert === "number" && isFinite(wert) && wert !== 0) {
      summe += (wert * treffer.length) / tageListe.length;
    }
  }
  if (fruehester === null) {
    return { vorhanden: false, proTag: null, proMonat: null, vorhandeneTage: 0, wenigDaten: false };
  }
  const vorhandeneTage = tageZwischen(fruehester, tagIso) + 1;
  const nenner = Math.max(1, Math.min(anzahl, vorhandeneTage));
  const proTag = summe / nenner;
  return {
    vorhanden: true,
    proTag: proTag,
    proMonat: proTag * 30,
    vorhandeneTage: vorhandeneTage,
    wenigDaten: vorhandeneTage < anzahl
  };
}

// Verkaufstempo eines Produkts in Stück pro Tag (nur die Zahl). Ohne Daten: null.
function verkaufstempoProTag(zeilen, produktId, tagIso, tage) {
  const info = verkaufstempoErmitteln(zeilen, produktId, tagIso, tage);
  return info.vorhanden ? info.proTag : null;
}

// Reichweite in Tagen = Bestand im Fach geteilt durch Verkaufstempo pro Tag.
// Bei Tempo 0, fehlendem Tempo oder ungültigem Bestand: null (nicht berechenbar).
function reichweiteTage(bestand, tempoProTag) {
  if (typeof bestand !== "number" || !isFinite(bestand) || bestand < 0) return null;
  if (typeof tempoProTag !== "number" || !isFinite(tempoProTag) || tempoProTag <= 0) return null;
  return bestand / tempoProTag;
}

// Verkaufstempo und Reichweite für jedes belegte Fach, sortiert nach Fachnummer.
// Produkte mit dem Namen "__TEST__" und unbekannte Produkte werden ignoriert.
// Ergebnis: Liste mit { fachId, fachNummer, produktId, produktName, bestand, tempo, reichweite }.
// "tempo" ist das Ergebnis von verkaufstempoErmitteln, "reichweite" das von reichweiteTage.
function fachReichweiten(zeilen, produkte, faecher, tagIso, tage) {
  const produktNachId = {};
  (produkte || []).forEach((p) => {
    if (p && p.name !== "__TEST__") produktNachId[p.id] = p;
  });
  const tempoNachProdukt = {};
  const liste = [];
  (faecher || []).slice().sort((a, b) => a.nummer - b.nummer).forEach((f) => {
    if (!f || f.produkt_id === null || f.produkt_id === undefined) return;
    const p = produktNachId[f.produkt_id];
    if (!p) return;
    if (!(p.id in tempoNachProdukt)) {
      tempoNachProdukt[p.id] = verkaufstempoErmitteln(zeilen, p.id, tagIso, tage);
    }
    const tempo = tempoNachProdukt[p.id];
    liste.push({
      fachId: f.id,
      fachNummer: f.nummer,
      produktId: p.id,
      produktName: p.name,
      bestand: f.bestand_aktuell,
      tempo: tempo,
      reichweite: reichweiteTage(f.bestand_aktuell, tempo.proTag)
    });
  });
  return liste;
}

// ---------- Nächster Besuch und Auffüllvorschlag (Spezifikation 9.7) ----------

// Median der Besuchsabstände in Tagen aus abgeschlossenen Besuchen.
// Eingabe: Liste mit { status, datum: "JJJJ-MM-TT" } oder { status, datum_zeit: ISO-Zeitpunkt }.
// Entwürfe und stornierte Besuche zählen nicht. Abstände von 0 Tagen (zwei Besuche am selben Tag)
// werden nicht mitgezählt. Ohne Abstand (weniger als 2 Besuche): null.
function medianBesuchsabstand(besuche) {
  const tageListe = [];
  for (const b of besuche || []) {
    if (!b || b.status !== "abgeschlossen") continue;
    let tag = b.datum;
    if (!tag && typeof b.datum_zeit === "string") tag = b.datum_zeit.slice(0, 10);
    if (!tag) continue;
    tageListe.push({ tag: tag, id: b.id || 0 });
  }
  tageListe.sort((a, b) => (a.tag !== b.tag ? (a.tag < b.tag ? -1 : 1) : a.id - b.id));
  const abstaende = [];
  for (let i = 1; i < tageListe.length; i++) {
    let tage;
    try {
      tage = tageZwischen(tageListe[i - 1].tag, tageListe[i].tag);
    } catch (fehler) {
      continue;
    }
    if (tage > 0) abstaende.push(tage);
  }
  if (abstaende.length === 0) return null;
  abstaende.sort((a, b) => a - b);
  const mitte = Math.floor(abstaende.length / 2);
  return abstaende.length % 2 === 1 ? abstaende[mitte] : (abstaende[mitte - 1] + abstaende[mitte]) / 2;
}

// Tage, bis der Bestand eines Fachs den Mindestbestand erreicht (Reichweite minus Puffer).
// tempoProTag <= 0 oder fehlend: null (nicht berechenbar). Kann negativ sein, wenn der Bestand schon
// unter dem Mindestbestand liegt.
function tageBisMindestbestand(bestand, mindestbestand, tempoProTag) {
  if (typeof tempoProTag !== "number" || !isFinite(tempoProTag) || tempoProTag <= 0) return null;
  const mindest = (typeof mindestbestand === "number" && isFinite(mindestbestand)) ? mindestbestand : 0;
  return (bestand - mindest) / tempoProTag;
}

// Nächster sinnvoller Besuch: Für jedes belegte Fach die Tage bis zum Mindestbestand berechnen.
// Der kleinste Wert minus 1 Tag (abgerundet, nie unter 0) ist der Vorschlag (Spezifikation 9.7).
// Fächer ohne Verkaufstempo (keine Daten oder Tempo 0) können nicht berechnet werden.
// Ergebnis: { tage (Vorschlag oder null), sofort, kleinsterTage, engstesFach, faecher }
function naechsterBesuchErmitteln(zeilen, produkte, faecher, heuteIso, tempoTage) {
  const produktNachId = {};
  (produkte || []).forEach((p) => { if (p && p.name !== "__TEST__") produktNachId[p.id] = p; });
  const tempoNachProdukt = {};
  const liste = [];
  let engstesFach = null;
  let kleinster = null;
  (faecher || []).slice().sort((a, b) => a.nummer - b.nummer).forEach((f) => {
    if (!f || f.produkt_id === null || f.produkt_id === undefined) return;
    const p = produktNachId[f.produkt_id];
    if (!p) return;
    if (!(p.id in tempoNachProdukt)) {
      tempoNachProdukt[p.id] = verkaufstempoErmitteln(zeilen, p.id, heuteIso, tempoTage);
    }
    const tempo = tempoNachProdukt[p.id];
    const mindest = p.mindestbestand || 0;
    const tempoProTag = tempo.vorhanden ? tempo.proTag : null;
    const tage = tageBisMindestbestand(f.bestand_aktuell, mindest, tempoProTag);
    const eintrag = {
      fachId: f.id, fachNummer: f.nummer, produktId: p.id, produktName: p.name,
      mindestbestand: mindest, bestand: f.bestand_aktuell, tempoProTag: tempoProTag, tageBisMindestbestand: tage
    };
    liste.push(eintrag);
    if (tage !== null && (kleinster === null || tage < kleinster)) {
      kleinster = tage;
      engstesFach = eintrag;
    }
  });
  if (kleinster === null) {
    return { tage: null, sofort: false, kleinsterTage: null, engstesFach: null, faecher: liste };
  }
  const vorschlag = Math.max(0, Math.floor(kleinster - 1 + 1e-9));
  return { tage: vorschlag, sofort: vorschlag === 0, kleinsterTage: kleinster, engstesFach: engstesFach, faecher: liste };
}

// Auffüllvorschlag je belegtem Fach (Spezifikation 9.7):
//   Bedarf = aufrunden(Verkaufstempo pro Tag × Tage bis zum nächsten Besuch × Sicherheitsfaktor)
//   Auffüllmenge = Bedarf − Bestand, mindestens 0 und begrenzt auf den freien Platz (Kapazität − Bestand).
// Ist der Bedarf größer als die Kapazität, gilt das Fach als zu klein (fachZuKlein).
// Ohne Verkaufstempo-Daten: berechenbar false. Bei Tempo 0: Bedarf und Auffüllmenge 0.
// Ergebnis: Liste (sortiert nach Fachnummer) mit { fachId, fachNummer, produktId, produktName, bestand,
//   kapazitaet, tempoProTag, tageBisBesuch, sicherheitsfaktor, bedarf, auffuellmenge, fachZuKlein, berechenbar }.
// Ungültige Tage oder Sicherheitsfaktoren werden durch 14 Tage bzw. 1,2 ersetzt.
function auffuellvorschlaege(zeilen, produkte, faecher, tagIso, tageBisBesuch, sicherheitsfaktor, tempoTage) {
  const tage = (typeof tageBisBesuch === "number" && isFinite(tageBisBesuch) && tageBisBesuch > 0) ? tageBisBesuch : 14;
  const faktor = (typeof sicherheitsfaktor === "number" && isFinite(sicherheitsfaktor) && sicherheitsfaktor > 0) ? sicherheitsfaktor : 1.2;
  const produktNachId = {};
  (produkte || []).forEach((p) => { if (p && p.name !== "__TEST__") produktNachId[p.id] = p; });
  const tempoNachProdukt = {};
  const liste = [];
  (faecher || []).slice().sort((a, b) => a.nummer - b.nummer).forEach((f) => {
    if (!f || f.produkt_id === null || f.produkt_id === undefined) return;
    const p = produktNachId[f.produkt_id];
    if (!p) return;
    if (!(p.id in tempoNachProdukt)) {
      tempoNachProdukt[p.id] = verkaufstempoErmitteln(zeilen, p.id, tagIso, tempoTage);
    }
    const tempo = tempoNachProdukt[p.id];
    const bestand = (typeof f.bestand_aktuell === "number" && isFinite(f.bestand_aktuell)) ? f.bestand_aktuell : 0;
    const kapazitaet = (typeof f.kapazitaet === "number" && isFinite(f.kapazitaet) && f.kapazitaet >= 0) ? f.kapazitaet : 0;
    if (!tempo.vorhanden) {
      liste.push({
        fachId: f.id, fachNummer: f.nummer, produktId: p.id, produktName: p.name,
        bestand: bestand, kapazitaet: kapazitaet, tempoProTag: null, tageBisBesuch: tage,
        sicherheitsfaktor: faktor, bedarf: null, auffuellmenge: null, fachZuKlein: false, berechenbar: false
      });
      return;
    }
    const bedarf = Math.max(0, Math.ceil(tempo.proTag * tage * faktor - 1e-9));
    const fachZuKlein = bedarf > kapazitaet;
    const freierPlatz = Math.max(0, kapazitaet - bestand);
    const auffuellmenge = Math.max(0, Math.min(bedarf - bestand, freierPlatz));
    liste.push({
      fachId: f.id, fachNummer: f.nummer, produktId: p.id, produktName: p.name,
      bestand: bestand, kapazitaet: kapazitaet, tempoProTag: tempo.proTag, tageBisBesuch: tage,
      sicherheitsfaktor: faktor, bedarf: bedarf, auffuellmenge: auffuellmenge, fachZuKlein: fachZuKlein, berechenbar: true
    });
  });
  return liste;
}

// ---------- Fach- und Platzanalyse (Spezifikation 9.5) ----------

const AUSTAUSCH_MINDESTTAGE = 56;      // mindestens 8 Wochen Daten für dieses Produkt im Fach
const AUSTAUSCH_ANTEIL = 0.5;          // Rohgewinn pro Woche unter 50 % des Durchschnitts
const AUSTAUSCH_UNTEN_ANTEIL = 0.2;    // Rang unter den untersten 20 % (2 von 10 Fächern)

// Gehört ein Tag zu einer Fachbelegung? von_datum zählt mit, bis_datum nicht
// (bis_datum ist der Tag, ab dem schon das neue Produkt gilt).
function tagInBelegung(tag, belegung) {
  return tag >= belegung.von_datum && (!belegung.bis_datum || tag < belegung.bis_datum);
}

// Rohgewinn einer Besuchszeile: Umsatz minus Wareneinsatz.
function zeilenRohgewinn(zeile) {
  const umsatz = typeof zeile.umsatz_berechnet === "number" && isFinite(zeile.umsatz_berechnet) ? zeile.umsatz_berechnet : 0;
  return umsatz - wareneinsatzWertVonZeile(zeile);
}

// Fach- und Platzanalyse (Spezifikation 9.5): Rohgewinn pro Woche je belegtem Fach, gewichtet über die
// Belegungs-Historie. Für jede Besuchszeile eines Produkts in einem Fach zählt nur der Anteil der Tage,
// an denen dieses Produkt laut Fachbelegungen in diesem Fach war. Gibt es keine Belegungseinträge für
// dieses Produkt in diesem Fach, zählt die ganze Zeile (ältere Daten ohne Historie).
// Bezugszeitraum: vom ersten Tag mit Daten bis heute. Wochen = Tage / 7 (mindestens 1 Tag).
// "genugDaten": mindestens 56 Tage (8 Wochen) zwischen erstem Tag mit Daten und heute.
// Rang: 1 = bester Rohgewinn pro Woche unter allen Fächern mit Daten. "unterste": unterste 20 %
// (bei 10 Fächern die letzten 2).
// "austausch": genugDaten, Durchschnitt > 0, Rohgewinn pro Woche unter 50 % des Durchschnitts und unterste.
// Ergebnis: { faecher: [...], durchschnittProWoche, anzahlMitWert, austausch: [...] } (austausch: schlechtester zuerst)
function fachanalyseErmitteln(zeilen, faecher, produkte, belegungen, heuteIso) {
  const produktNachId = {};
  (produkte || []).forEach((p) => { if (p && p.name !== "__TEST__") produktNachId[p.id] = p; });
  const alleBelegungen = belegungen || [];
  const liste = [];
  (faecher || []).slice().sort((a, b) => a.nummer - b.nummer).forEach((f) => {
    if (!f || f.produkt_id === null || f.produkt_id === undefined) return;
    const p = produktNachId[f.produkt_id];
    if (!p) return;
    const eigeneBelegungen = alleBelegungen.filter((b) => b && b.fach_id === f.id && b.produkt_id === p.id && b.von_datum);
    let summe = 0;
    let fruehester = null;
    (zeilen || []).forEach((z) => {
      if (!z || z.fach_id !== f.id || z.produkt_id !== p.id || !z.zeitraum_von || !z.zeitraum_bis) return;
      let tage;
      try {
        tage = tageDesZeitraums(z.zeitraum_von, z.zeitraum_bis);
      } catch (fehler) {
        return;
      }
      let gueltigeTage = tage;
      if (eigeneBelegungen.length > 0) {
        gueltigeTage = tage.filter((tag) => eigeneBelegungen.some((b) => tagInBelegung(tag, b)));
      }
      if (gueltigeTage.length === 0) return;
      if (fruehester === null || gueltigeTage[0] < fruehester) fruehester = gueltigeTage[0];
      summe += zeilenRohgewinn(z) * (gueltigeTage.length / tage.length);
    });
    let rohgewinnProWoche = null;
    let datentage = null;
    let wochen = null;
    if (fruehester !== null) {
      datentage = tageZwischen(fruehester, heuteIso);
      wochen = Math.max(datentage, 1) / 7;
      rohgewinnProWoche = aufCentRunden(summe / wochen);
    }
    liste.push({
      fachId: f.id, fachNummer: f.nummer, produktId: p.id, produktName: p.name,
      rohgewinnProWoche: rohgewinnProWoche, datentage: datentage, wochen: wochen,
      genugDaten: datentage !== null && datentage >= AUSTAUSCH_MINDESTTAGE,
      rang: null, unterste: false, austausch: false
    });
  });

  const mitWert = liste.filter((e) => e.rohgewinnProWoche !== null);
  const durchschnitt = mitWert.length === 0
    ? 0
    : mitWert.reduce((summe, e) => summe + e.rohgewinnProWoche, 0) / mitWert.length;
  const sortiert = mitWert.slice().sort((a, b) => (a.rohgewinnProWoche !== b.rohgewinnProWoche
    ? b.rohgewinnProWoche - a.rohgewinnProWoche
    : a.fachNummer - b.fachNummer));
  const untersteAnzahl = mitWert.length === 0 ? 0 : Math.max(1, Math.ceil(mitWert.length * AUSTAUSCH_UNTEN_ANTEIL));
  sortiert.forEach((e, index) => {
    e.rang = index + 1;
    e.unterste = index >= mitWert.length - untersteAnzahl;
    e.austausch = e.genugDaten && durchschnitt > 0 &&
      e.rohgewinnProWoche < AUSTAUSCH_ANTEIL * durchschnitt && e.unterste;
  });
  const austausch = liste.filter((e) => e.austausch).sort((a, b) => (a.rohgewinnProWoche !== b.rohgewinnProWoche
    ? a.rohgewinnProWoche - b.rohgewinnProWoche
    : a.fachNummer - b.fachNummer));
  return { faecher: liste, durchschnittProWoche: durchschnitt, anzahlMitWert: mitWert.length, austausch: austausch };
}

// ---------- Saison und Heatmap (Spezifikation 9.6) ----------

const SAISON_MONATE = 2;               // Saison = die letzten 2 Kalendermonate
const SAISON_MINDESTTAGE = 60;         // mindestens 2 Monate (60 Tage) Daten
const HEATMAP_WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const HEATMAP_MONATE_KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const HEATMAP_MONATE_LANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

// Kleines Datum "JJJJ-MM-TT" als "TT.MM.JJJJ" (ohne format.js, damit analytics.js rein bleibt).
function tagDeutsch(tagIso) {
  const teile = String(tagIso).split("-");
  return teile.length === 3 ? teile[2] + "." + teile[1] + "." + teile[0] : String(tagIso);
}

// Geschätzter Verkauf pro Tag: Der Verkauf jeder Besuchszeile wird gleichmäßig auf die Tage ihres Zeitraums
// verteilt (Spezifikation 9.2). Ergebnis: Objekt { "JJJJ-MM-TT": Stückzahl }.
// Optional nur für ein Produkt (produktId) oder für alle Produkte (produktId null/weglassen).
function tagesVerkaeufeErmitteln(zeilen, produktId) {
  const proTag = {};
  for (const z of zeilen || []) {
    if (!z || !z.zeitraum_von || !z.zeitraum_bis) continue;
    if (produktId !== undefined && produktId !== null && z.produkt_id !== produktId) continue;
    const menge = z.verkauf_berechnet;
    if (typeof menge !== "number" || !isFinite(menge) || menge === 0) continue;
    let tage;
    try {
      tage = tageDesZeitraums(z.zeitraum_von, z.zeitraum_bis);
    } catch (fehler) {
      continue;
    }
    const anteil = menge / tage.length;
    for (const tag of tage) proTag[tag] = (proTag[tag] || 0) + anteil;
  }
  return proTag;
}

// Erster Tag mit Daten in einer Liste von Besuchszeilen (oder null).
function fruehesterZeilentag(zeilen) {
  let fruehester = null;
  for (const z of zeilen || []) {
    if (!z || !z.zeitraum_von || !z.zeitraum_bis) continue;
    let tage;
    try {
      tage = tageDesZeitraums(z.zeitraum_von, z.zeitraum_bis);
    } catch (fehler) {
      continue;
    }
    if (fruehester === null || tage[0] < fruehester) fruehester = tage[0];
  }
  return fruehester;
}

// ISO-Kalenderwoche (1 bis 53) eines Tages.
function isoKalenderwoche(tagIso) {
  const nr = tagNummer(tagIso);
  const wochentag = new Date(nr * 86400000).getUTCDay();
  const versatz = (wochentag + 6) % 7;              // Montag = 0 ... Sonntag = 6
  const donnerstag = nr + (3 - versatz);
  const jahr = new Date(donnerstag * 86400000).getUTCFullYear();
  const ersterJanuar = tagNummer(jahr + "-01-01");
  return Math.floor((donnerstag - ersterJanuar) / 7) + 1;
}

// Saison-Auswertung: Verkauf pro Monat und Produkt in den letzten 2 Kalendermonaten
// (einschließlich des Monats von heute). Index = Monatsverkauf geteilt durch den Durchschnitt pro Monat
// (Gesamtverkauf der 2 Monate / 2), auf 2 Stellen gerundet. Ist der Durchschnitt 0, ist der Index null.
// Sinnvoll erst ab 2 Monaten Daten: Dafür müssen zwischen erstem Tag mit Daten und heute (beide mitgezählt)
// mindestens 60 Tage liegen. Sonst bleibt der Index leer (genugDaten false, fehlendeTage).
// Produkte ohne Daten werden nicht aufgeführt. Produkte mit "__TEST__" werden ignoriert.
// Ergebnis: { produkte: [...], genugDaten, fenster: { von, bis } }
function saisonAnalyse(zeilen, produkte, heuteIso) {
  const jahrHeute = Number(heuteIso.slice(0, 4));
  const monatHeute = Number(heuteIso.slice(5, 7));
  const monateFenster = [];
  for (let i = SAISON_MONATE - 1; i >= 0; i--) {
    const gesamt = jahrHeute * 12 + (monatHeute - 1) - i;
    const jahr = Math.floor(gesamt / 12);
    const monat = (gesamt % 12) + 1;
    const von = jahr + "-" + String(monat).padStart(2, "0") + "-01";
    const letzterTag = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
    const bis = jahr + "-" + String(monat).padStart(2, "0") + "-" + String(letzterTag).padStart(2, "0");
    monateFenster.push({ jahr: jahr, monat: monat, von: von, bis: bis });
  }
  const liste = [];
  (produkte || []).slice()
    .filter((p) => p && p.name !== "__TEST__")
    .sort((a, b) => a.name.localeCompare(b.name, "de"))
    .forEach((p) => {
      const eigeneZeilen = (zeilen || []).filter((z) => z && z.produkt_id === p.id);
      const fruehester = fruehesterZeilentag(eigeneZeilen);
      if (fruehester === null) return;
      const datentage = tageZwischen(fruehester, heuteIso) + 1;
      const genugDaten = datentage >= SAISON_MINDESTTAGE;
      if (!genugDaten) {
        liste.push({
          produktId: p.id, name: p.name, genugDaten: false, datentage: datentage,
          fehlendeTage: SAISON_MINDESTTAGE - datentage, monate: [], durchschnittProMonat: null, gesamt: null
        });
        return;
      }
      const proTag = tagesVerkaeufeErmitteln(eigeneZeilen, p.id);
      let gesamt = 0;
      const monatswerte = monateFenster.map((m) => {
        let summe = 0;
        for (let nr = tagNummer(m.von); nr <= tagNummer(m.bis); nr++) {
          const tag = tagNummerZuDatum(nr);
          if (proTag[tag]) summe += proTag[tag];
        }
        gesamt += summe;
        return { jahr: m.jahr, monat: m.monat, verkauf: summe, index: null };
      });
      const durchschnitt = gesamt / SAISON_MONATE;
      monatswerte.forEach((m) => {
        m.index = durchschnitt > 0 ? aufStellenRunden(m.verkauf / durchschnitt, 2) : null;
        m.verkauf = aufStellenRunden(m.verkauf, 2);
      });
      liste.push({
        produktId: p.id, name: p.name, genugDaten: true, datentage: datentage, fehlendeTage: 0,
        monate: monatswerte, durchschnittProMonat: aufStellenRunden(durchschnitt, 2), gesamt: aufStellenRunden(gesamt, 2)
      });
    });
  return {
    produkte: liste,
    genugDaten: liste.some((p) => p.genugDaten),
    fenster: { von: monateFenster[0].von, bis: heuteIso }
  };
}

// Saison-Historie: Speichert die aktuelle Saison-Auswertung in der Liste der früheren Auswertungen.
// Nur sinnvoll, wenn genug Daten da sind (genugDaten true). Pro Tag und Zeitfenster wird nur ein Eintrag
// behalten (der neue ersetzt den alten). Die Liste wird auf die letzten "maximum" Einträge gekürzt (Standard 12).
// Historieneintrag: { erstelltAm, fenster: { von, bis }, produkte: [{ name, gesamt, durchschnittProMonat, monate }] }
function saisonHistorieAktualisieren(historie, saison, zeitpunkt, maximum) {
  const liste = Array.isArray(historie) ? historie.slice() : [];
  if (!saison || !saison.genugDaten) return liste;
  const max = (typeof maximum === "number" && maximum > 0) ? Math.floor(maximum) : 12;
  const tag = String(zeitpunkt || "").slice(0, 10);
  const eintrag = {
    erstelltAm: zeitpunkt,
    fenster: { von: saison.fenster.von, bis: saison.fenster.bis },
    produkte: (saison.produkte || []).filter((p) => p.genugDaten).map((p) => ({
      name: p.name,
      gesamt: p.gesamt,
      durchschnittProMonat: p.durchschnittProMonat,
      monate: (p.monate || []).map((m) => ({ jahr: m.jahr, monat: m.monat, verkauf: m.verkauf, index: m.index }))
    }))
  };
  const letzter = liste[liste.length - 1];
  const gleicherTag = letzter && letzter.erstelltAm && String(letzter.erstelltAm).slice(0, 10) === tag &&
    letzter.fenster && letzter.fenster.von === eintrag.fenster.von && letzter.fenster.bis === eintrag.fenster.bis;
  if (gleicherTag) {
    liste[liste.length - 1] = eintrag;
  } else {
    liste.push(eintrag);
  }
  return liste.slice(-max);
}

// Heatmap (Spezifikation 9.6): Zeilen = Wochentage (Mo bis So), Spalten = Kalenderwochen oder Monate.
// Wert je Zelle = geschätzter Verkauf (gleichmäßig verteilt, siehe tagesVerkaeufeErmitteln).
// art "woche": letzte "anzahl" Kalenderwochen (Standard 12), Montag bis Sonntag; Zelle = Verkauf an diesem Tag.
// art "monat": letzte "anzahl" Kalendermonate (Standard 12); Zelle = Summe des Verkaufs an allen Tagen
//   dieses Wochentags im Monat.
// Ergebnis: { art, wochentage, spalten: [{ label, titel, werte: [7 Zahlen] }], maxWert, gesamt }
function heatmapErmitteln(zeilen, heuteIso, art, anzahl) {
  const artWahl = art === "monat" ? "monat" : "woche";
  const spaltenAnzahl = (typeof anzahl === "number" && Number.isInteger(anzahl) && anzahl > 0) ? anzahl : 12;
  const proTag = tagesVerkaeufeErmitteln(zeilen);
  const spalten = [];
  if (artWahl === "woche") {
    const dieseWoche = wochenGrenzen(heuteIso);
    const montagHeute = tagNummer(dieseWoche.von);
    for (let i = spaltenAnzahl - 1; i >= 0; i--) {
      const montag = montagHeute - 7 * i;
      const tage = [];
      const werte = [];
      for (let wt = 0; wt < 7; wt++) {
        const tag = tagNummerZuDatum(montag + wt);
        tage.push(tag);
        werte.push(aufStellenRunden(proTag[tag] || 0, 2));
      }
      spalten.push({
        label: "KW " + isoKalenderwoche(tage[0]),
        titel: "Woche " + tagDeutsch(tage[0]) + " – " + tagDeutsch(tage[6]),
        werte: werte
      });
    }
  } else {
    const jahrHeute = Number(heuteIso.slice(0, 4));
    const monatHeute = Number(heuteIso.slice(5, 7));
    for (let i = spaltenAnzahl - 1; i >= 0; i--) {
      const gesamt = jahrHeute * 12 + (monatHeute - 1) - i;
      const jahr = Math.floor(gesamt / 12);
      const monat = (gesamt % 12) + 1;
      const letzterTag = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
      const werte = [0, 0, 0, 0, 0, 0, 0];
      for (let d = 1; d <= letzterTag; d++) {
        const tag = jahr + "-" + String(monat).padStart(2, "0") + "-" + String(d).padStart(2, "0");
        if (!proTag[tag]) continue;
        const wt = (new Date(tagNummer(tag) * 86400000).getUTCDay() + 6) % 7;
        werte[wt] += proTag[tag];
      }
      spalten.push({
        label: HEATMAP_MONATE_KURZ[monat - 1] + " " + String(jahr).slice(-2),
        titel: HEATMAP_MONATE_LANG[monat - 1] + " " + jahr,
        werte: werte.map((w) => aufStellenRunden(w, 2))
      });
    }
  }
  let maxWert = 0;
  let gesamt = 0;
  spalten.forEach((s) => s.werte.forEach((w) => {
    if (w > maxWert) maxWert = w;
    gesamt += w;
  }));
  return {
    art: artWahl, wochentage: HEATMAP_WOCHENTAGE.slice(), spalten: spalten,
    maxWert: maxWert, gesamt: aufStellenRunden(gesamt, 2)
  };
}

// Bestseller je Monat: Für jeden Kalendermonat von vonIso bis bisIso das Produkt mit den meisten verkauften Stück.
// Der Verkauf wird wie in den Auswertungen gleichmäßig auf die Tage verteilt. Produkte mit "__TEST__" werden ignoriert.
// Monate ohne Verkauf haben bestseller null. Bei gleicher Stückzahl steht das Produkt mit dem alphabetisch ersten Namen vorn.
// Ergebnis: { monate: [{ jahr, monat, name, label, bestseller: { name, stueck } oder null, gesamt }] }
function bestsellerProMonatErmitteln(zeilen, produkte, vonIso, bisIso) {
  const vonJahr = Number(vonIso.slice(0, 4));
  const vonMonat = Number(vonIso.slice(5, 7));
  const bisJahr = Number(bisIso.slice(0, 4));
  const bisMonat = Number(bisIso.slice(5, 7));
  const monate = [];
  if (!(vonJahr > 0) || !(bisJahr > 0) || !(vonMonat >= 1 && vonMonat <= 12) || !(bisMonat >= 1 && bisMonat <= 12)) {
    return { monate: monate };
  }
  const produktListen = [];
  (produkte || []).slice()
    .filter((p) => p && p.name !== "__TEST__")
    .sort((a, b) => a.name.localeCompare(b.name, "de"))
    .forEach((p) => {
      const eigeneZeilen = (zeilen || []).filter((z) => z && z.produkt_id === p.id);
      if (eigeneZeilen.length === 0) return;
      produktListen.push({ name: p.name, proTag: tagesVerkaeufeErmitteln(eigeneZeilen, p.id) });
    });
  let gesamtNr = vonJahr * 12 + (vonMonat - 1);
  const endeNr = bisJahr * 12 + (bisMonat - 1);
  while (gesamtNr <= endeNr) {
    const jahr = Math.floor(gesamtNr / 12);
    const monat = (gesamtNr % 12) + 1;
    const letzterTag = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
    const werte = [];
    let monatsSumme = 0;
    produktListen.forEach((p) => {
      let summe = 0;
      for (let d = 1; d <= letzterTag; d++) {
        const tag = jahr + "-" + String(monat).padStart(2, "0") + "-" + String(d).padStart(2, "0");
        if (p.proTag[tag]) summe += p.proTag[tag];
      }
      summe = aufStellenRunden(summe, 2);
      if (summe > 0) {
        monatsSumme += summe;
        werte.push({ name: p.name, stueck: summe });
      }
    });
    werte.sort((a, b) => (b.stueck !== a.stueck ? b.stueck - a.stueck : a.name.localeCompare(b.name, "de")));
    monate.push({
      jahr: jahr,
      monat: monat,
      name: HEATMAP_MONATE_LANG[monat - 1] + " " + jahr,
      label: HEATMAP_MONATE_KURZ[monat - 1] + " " + String(jahr).slice(-2),
      bestseller: werte.length > 0 ? werte[0] : null,
      gesamt: aufStellenRunden(monatsSumme, 2)
    });
    gesamtNr++;
  }
  return { monate: monate };
}

// Heatmap für die Jahres-Auswertung: verkaufte Stück je Produkt und Besuchsperiode (nicht pro Tag).
// zeilen: Besuchszeilen abgeschlossener Besuche; produkte: Produktliste; vonIso/bisIso: Jahr als "JJJJ-MM-TT".
// Spalten = Besuche mit Zeitraum-Ende im Jahr, sortiert nach Datum. Zeilen = Produkte mit Verkauf über 0,
// sortiert nach Gesamtverkauf (größter zuerst). Produkte mit "__TEST__" werden ignoriert.
// Ergebnis: { spalten: [{ besuchId, label, titel }], produkte: [{ name, werte, gesamt }], maxWert, gesamt }
function heatmapProdukteProBesuch(zeilen, produkte, vonIso, bisIso) {
  const produktName = {};
  (produkte || []).forEach((p) => { if (p && p.name !== "__TEST__") produktName[p.id] = p.name; });
  const spaltenNachBesuch = {};
  const werteNachProdukt = {};
  for (const z of zeilen || []) {
    if (!z || !z.zeitraum_von || !z.zeitraum_bis) continue;
    if (z.zeitraum_bis < vonIso || z.zeitraum_bis > bisIso) continue;
    if (produktName[z.produkt_id] === undefined) continue;
    const menge = z.verkauf_berechnet;
    if (typeof menge !== "number" || !isFinite(menge) || menge === 0) continue;
    const schluessel = String(z.besuch_id);
    if (!spaltenNachBesuch[schluessel]) {
      spaltenNachBesuch[schluessel] = {
        besuchId: z.besuch_id,
        von: z.zeitraum_von,
        bis: z.zeitraum_bis,
        label: tagDeutsch(z.zeitraum_bis).slice(0, 6),
        titel: "Besuch am " + tagDeutsch(z.zeitraum_bis) +
          " (Zeitraum " + tagDeutsch(z.zeitraum_von) + " – " + tagDeutsch(z.zeitraum_bis) + ")"
      };
    }
    if (z.zeitraum_von < spaltenNachBesuch[schluessel].von) spaltenNachBesuch[schluessel].von = z.zeitraum_von;
    if (!werteNachProdukt[z.produkt_id]) werteNachProdukt[z.produkt_id] = {};
    werteNachProdukt[z.produkt_id][schluessel] = (werteNachProdukt[z.produkt_id][schluessel] || 0) + menge;
  }
  const spalten = Object.values(spaltenNachBesuch).sort((a, b) =>
    (a.bis !== b.bis ? (a.bis < b.bis ? -1 : 1) : a.besuchId - b.besuchId));
  const produktListe = [];
  Object.keys(werteNachProdukt).forEach((id) => {
    const werte = spalten.map((s) => aufStellenRunden(werteNachProdukt[id][String(s.besuchId)] || 0, 2));
    const gesamt = aufStellenRunden(werte.reduce((a, w) => a + w, 0), 2);
    if (gesamt <= 0) return;
    produktListe.push({ name: produktName[id], werte: werte, gesamt: gesamt });
  });
  produktListe.sort((a, b) => (b.gesamt !== a.gesamt ? b.gesamt - a.gesamt : a.name.localeCompare(b.name, "de")));
  let maxWert = 0;
  let gesamt = 0;
  produktListe.forEach((p) => {
    p.werte.forEach((w) => {
      if (w > maxWert) maxWert = w;
      gesamt += w;
    });
  });
  return { spalten: spalten, produkte: produktListe, maxWert: maxWert, gesamt: aufStellenRunden(gesamt, 2) };
}

// Verlauf für das Liniendiagramm (Schritt 34): Umsatz und Rohgewinn je Kalenderwoche oder Kalendermonat.
// art "woche": letzte "anzahl" Wochen (Standard 12), Montag bis Sonntag.
// art "monat": letzte "anzahl" Monate (Standard 12).
// Der Verkauf wird wie bei den Auswertungen gleichmäßig auf die Tage verteilt.
// Ergebnis: { art, labels, umsatz: [...], rohgewinn: [...], gesamt }
function umsatzVerlaufErmitteln(zeilen, heuteIso, art, anzahl) {
  const artWahl = art === "monat" ? "monat" : "woche";
  const anzahlWert = (typeof anzahl === "number" && Number.isInteger(anzahl) && anzahl > 0) ? anzahl : 12;
  const labels = [];
  const umsatz = [];
  const rohgewinn = [];
  if (artWahl === "woche") {
    const montagHeute = tagNummer(wochenGrenzen(heuteIso).von);
    for (let i = anzahlWert - 1; i >= 0; i--) {
      const von = tagNummerZuDatum(montagHeute - 7 * i);
      const bis = tagNummerZuDatum(montagHeute - 7 * i + 6);
      labels.push("KW " + isoKalenderwoche(von));
      umsatz.push(umsatzImZeitraum(zeilen, von, bis));
      rohgewinn.push(rohgewinnImZeitraum(zeilen, von, bis));
    }
  } else {
    const jahrHeute = Number(heuteIso.slice(0, 4));
    const monatHeute = Number(heuteIso.slice(5, 7));
    for (let i = anzahlWert - 1; i >= 0; i--) {
      const gesamt = jahrHeute * 12 + (monatHeute - 1) - i;
      const jahr = Math.floor(gesamt / 12);
      const monat = (gesamt % 12) + 1;
      const von = jahr + "-" + String(monat).padStart(2, "0") + "-01";
      const letzterTag = new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
      const bis = jahr + "-" + String(monat).padStart(2, "0") + "-" + String(letzterTag).padStart(2, "0");
      labels.push(HEATMAP_MONATE_KURZ[monat - 1] + " " + String(jahr).slice(-2));
      umsatz.push(umsatzImZeitraum(zeilen, von, bis));
      rohgewinn.push(rohgewinnImZeitraum(zeilen, von, bis));
    }
  }
  const gesamt = aufCentRunden(umsatz.reduce((summe, wert) => summe + wert, 0));
  return { art: artWahl, labels: labels, umsatz: umsatz, rohgewinn: rohgewinn, gesamt: gesamt };
}

// ---------- Summen eines Besuchs (für das Besuchsprotokoll) ----------

// Fasse die Zeilen eines Besuchs zusammen: verkaufte Stück, Umsatz, Auffüllmenge, Schwundmenge.
// zeilen: Liste mit { verkauf_berechnet, umsatz_berechnet, auffuellmenge, schwund_menge }.
// Fehlende oder ungültige Zahlen zählen als 0. Der Umsatz wird auf Cent gerundet.
function besuchSummen(zeilen) {
  const zahl = (wert) => (typeof wert === "number" && isFinite(wert) ? wert : 0);
  let verkauf = 0;
  let umsatz = 0;
  let auffuellung = 0;
  let schwund = 0;
  for (const z of zeilen || []) {
    verkauf += zahl(z.verkauf_berechnet);
    umsatz += zahl(z.umsatz_berechnet);
    auffuellung += zahl(z.auffuellmenge);
    schwund += zahl(z.schwund_menge);
  }
  return {
    verkaufStueck: verkauf,
    umsatz: aufCentRunden(umsatz),
    auffuellStueck: auffuellung,
    schwundStueck: schwund
  };
}
