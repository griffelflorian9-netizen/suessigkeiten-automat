// CSV-Export für Excel (Schritt 35, Spezifikation Abschnitt 4).
// Deutschen Excel: Semikolon als Trennzeichen, Komma als Dezimalzeichen, UTF-8 mit BOM (für Umlaute).
// Die reinen Funktionen (csvZahl bis csvWareneingaengeBauen) brauchen keinen Browser und werden in test.html geprüft.

const CSV_TRENNER = ";";
const CSV_ZEILENENDE = "\r\n";
const CSV_BOM = "\uFEFF";

// Zahl für Excel als Text mit Dezimalkomma, ohne Tausenderpunkt, z. B. 1234.5 -> "1234,5".
// maxStellen: höchstens so viele Nachkommastellen (Standard 2). Nullen am Ende fallen weg.
function csvZahl(wert, maxStellen) {
  if (typeof wert !== "number" || !isFinite(wert)) return "";
  const stellen = (typeof maxStellen === "number" && maxStellen >= 0) ? Math.min(6, Math.floor(maxStellen)) : 2;
  const faktor = Math.pow(10, stellen);
  let gerundet = Math.round((wert + (wert >= 0 ? 1 : -1) * Number.EPSILON) * faktor) / faktor;
  if (gerundet === 0) gerundet = 0;   // kein "-0"
  let text = gerundet.toFixed(stellen);
  if (stellen > 0 && text.includes(".")) {
    text = text.replace(/0+$/, "").replace(/\.$/, "");
  }
  return text.replace(".", ",");
}

// Ein Feld für eine CSV-Zelle. Zahlen mit Komma, Wahr/Falsch als ja/nein, leer als leer.
// Texte mit Semikolon, Anführungszeichen oder Zeilenumbruch kommen in Anführungszeichen; " wird verdoppelt.
function csvFeld(wert) {
  if (wert === null || wert === undefined) return "";
  if (typeof wert === "number") return csvZahl(wert, 2);
  if (typeof wert === "boolean") return wert ? "ja" : "nein";
  const text = String(wert);
  if (text === "") return "";
  if (/[;"\r\n]/.test(text) || /^\s|\s$/.test(text)) {
    return "\"" + text.replace(/"/g, "\"\"") + "\"";
  }
  return text;
}

// Eine Zeile aus Werten bauen, z. B. ["Bonbons", 1.5] -> "Bonbons;1,5".
function csvZeileBauen(werte) {
  const liste = Array.isArray(werte) ? werte : [];
  return liste.map((wert) => csvFeld(wert)).join(CSV_TRENNER);
}

// Ganze Tabelle bauen: BOM, Kopfzeile, Datenzeilen. Jede Zeile endet mit Windows-Zeilenende (CR LF).
function csvTabelleBauen(kopf, zeilen) {
  const kopfZeile = csvZeileBauen(Array.isArray(kopf) ? kopf : []);
  const daten = (Array.isArray(zeilen) ? zeilen : []).map((zeile) => csvZeileBauen(zeile) + CSV_ZEILENENDE).join("");
  return CSV_BOM + kopfZeile + CSV_ZEILENENDE + daten;
}

// Dateiname, z. B. "suessigkeiten-automat-auswertung-woche-2026-12-22_1405.csv" (Datum und Uhrzeit in Ortszeit).
function csvDateiname(name, zeitpunkt) {
  const d = zeitpunkt instanceof Date ? zeitpunkt : new Date(zeitpunkt === undefined ? Date.now() : zeitpunkt);
  const datum = isNaN(d.getTime()) ? new Date() : d;
  const zwei = (n) => String(n).padStart(2, "0");
  const teil = String(name || "export").trim().replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "export";
  return "suessigkeiten-automat-" + teil + "-" + datumAlsIso(datum) + "_" +
    zwei(datum.getHours()) + zwei(datum.getMinutes()) + ".csv";
}

// Datum und Uhrzeit eines Zeitpunkts in Ortszeit, z. B. "20.12.2026" und "09:30".
function csvDatumUndUhrzeit(zeitpunkt) {
  const d = new Date(zeitpunkt);
  if (isNaN(d.getTime())) return { datum: "", uhrzeit: "" };
  return {
    datum: datumAnzeigen(datumAlsIso(d)),
    uhrzeit: String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
  };
}

// ---------- Tabellen für die Exporte ----------

// Kennzahlen eines Auswertungszeitraums. kennzahlen ist das Ergebnis von kennzahlenImZeitraum.
function csvAuswertungBauen(zeitraumName, kennzahlen) {
  const k = kennzahlen || {};
  const zahlOderLeer = (wert) => (typeof wert === "number" && isFinite(wert) ? wert : "");
  const marge = (typeof k.marge === "number" && isFinite(k.marge)) ? Math.round(k.marge * 10) / 10 : "";
  const kopf = ["Zeitraum", "Umsatz in €", "Wareneinsatz in €", "Rohgewinn in €", "Marge in %",
    "Schwundkosten in €", "Gewinn nach Schwund in €"];
  return csvTabelleBauen(kopf, [[
    zeitraumName || "",
    zahlOderLeer(k.umsatz),
    zahlOderLeer(k.wareneinsatz),
    zahlOderLeer(k.rohgewinn),
    marge,
    zahlOderLeer(k.schwundkosten),
    zahlOderLeer(k.gewinnNachSchwund)
  ]]);
}

// Produkte eines Auswertungszeitraums, alphabetisch nach Name.
// produktAuswertung ist das Ergebnis von produktauswertungImZeitraum.
function csvProdukteBauen(produktAuswertung) {
  const kopf = ["Produkt", "Verkaufte Stück", "Umsatz in €", "Wareneinsatz in €", "Rohgewinn in €", "Marge in %"];
  const werte = (produktAuswertung && Array.isArray(produktAuswertung.werte)) ? produktAuswertung.werte.slice() : [];
  werte.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "de"));
  const zeilen = werte.map((w) => [
    w.name,
    w.stueck,
    w.umsatz,
    w.wareneinsatz,
    w.rohgewinn,
    (typeof w.marge === "number" && isFinite(w.marge)) ? Math.round(w.marge * 10) / 10 : ""
  ]);
  return csvTabelleBauen(kopf, zeilen);
}

// Besuche für das Besuchsprotokoll: abgeschlossene und stornierte Besuche, neueste zuerst.
// Entwürfe werden nicht ausgegeben. Die Summen je Besuch kommen aus den Besuchszeilen.
function csvBesucheBauen(besuche, zeilen) {
  const kopf = ["Datum", "Uhrzeit", "Status", "Verkaufte Stück", "Umsatz in €", "Kassendifferenz in €"];
  const zeilenNachBesuch = {};
  (zeilen || []).forEach((z) => {
    if (!z) return;
    if (!zeilenNachBesuch[z.besuch_id]) zeilenNachBesuch[z.besuch_id] = [];
    zeilenNachBesuch[z.besuch_id].push(z);
  });
  const liste = (besuche || [])
    .filter((b) => b && (b.status === "abgeschlossen" || b.status === "storniert"))
    .slice()
    .sort((a, b) => {
      const az = String(a.datum_zeit || "");
      const bz = String(b.datum_zeit || "");
      if (az !== bz) return az < bz ? 1 : -1;
      return (b.id || 0) - (a.id || 0);
    });
  const daten = liste.map((b) => {
    const zeit = csvDatumUndUhrzeit(b.datum_zeit);
    const summen = besuchSummen(zeilenNachBesuch[b.id] || []);
    const differenz = (typeof b.kassendifferenz === "number" && isFinite(b.kassendifferenz)) ? b.kassendifferenz : "";
    return [zeit.datum, zeit.uhrzeit, b.status, summen.verkaufStueck, summen.umsatz, differenz];
  });
  return csvTabelleBauen(kopf, daten);
}

// Lagerbestand je Produkt. zeilen: [{ name, bestand, einkaufspreis, lagerwert }].
// einkaufspreis null bedeutet: noch kein Wareneingang erfasst; dann bleibt die Zelle leer.
function csvLagerbestandBauen(zeilen) {
  const kopf = ["Produkt", "Bestand in Stück", "Ø Einkaufspreis in €", "Lagerwert in €"];
  const daten = (zeilen || []).map((z) => [
    z.name,
    z.bestand,
    (typeof z.einkaufspreis === "number" && isFinite(z.einkaufspreis)) ? z.einkaufspreis : "",
    z.lagerwert
  ]);
  return csvTabelleBauen(kopf, daten);
}

// Wareneingänge. zeilen: [{ datum, produkt, menge, einkaufspreis, gesamtpreis }].
function csvWareneingaengeBauen(zeilen) {
  const kopf = ["Datum", "Produkt", "Menge in Stück", "Einkaufspreis pro Stück in €", "Gesamtpreis in €"];
  const daten = (zeilen || []).map((z) => [
    datumAnzeigen(z.datum),
    z.produkt,
    z.menge,
    z.einkaufspreis,
    z.gesamtpreis
  ]);
  return csvTabelleBauen(kopf, daten);
}

// ---------- Speichern im Browser ----------

// Lädt die CSV-Datei als Download herunter (PC und Handy). text enthält schon BOM und Zeilenumbrüche.
function csvHerunterladen(dateiname, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const adresse = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = adresse;
  link.download = dateiname;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 10000);
}
