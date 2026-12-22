// Kleine Hilfsfunktionen für Euro, Zahlen und Datum (deutsches Format).

// Liest eine Zahl aus einem Text. Erlaubt Komma oder Punkt als Dezimalzeichen, z. B. "1,5" oder "1.50".
// Gibt die Zahl zurück oder null, wenn der Text keine gültige (nicht negative) Zahl ist
// oder mehr Nachkommastellen hat als erlaubt.
function zahlAusText(text, maxStellen) {
  if (maxStellen === undefined) maxStellen = 2;
  let t = String(text).replace(/€/g, "").replace(/\s/g, "");
  if (t === "") return null;
  if (t.includes(",") && t.includes(".")) {
    t = t.replace(/\./g, "").replace(",", ".");   // "1.234,50" -> "1234.50"
  } else if (t.includes(",")) {
    t = t.replace(",", ".");
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const teile = t.split(".");
  if (teile[1] && teile[1].length > maxStellen) return null;
  return Number(t);
}

// Zahl als Euro-Text, z. B. 0.5 -> "0,50 €"
const euroFormat = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
});

function euroText(zahl) {
  return euroFormat.format(zahl);
}

// Prozentzahl mit einer Nachkommastelle, z. B. 20 -> "20,0 %", −2.5 -> "-2,5 %"
const prozentFormat = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
});

function prozentText(zahl) {
  return prozentFormat.format(zahl) + " %";
}

// Prozentpunkte, z. B. 2.5 -> "2,5 Prozentpunkte"
function prozentpunkteText(zahl) {
  return prozentFormat.format(zahl) + " Prozentpunkte";
}

// Stückzahl mit bis zu einer Nachkommastelle, z. B. 14 -> "14 Stück", 12.25 -> "12,3 Stück"
const stueckFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

function stueckText(zahl) {
  return stueckFormat.format(zahl) + " Stück";
}

// Stückzahl mit bis zu zwei Nachkommastellen, z. B. für das Verkaufstempo: 2.5 -> "2,5 Stück", 0.04 -> "0,04 Stück"
const stueckFeinFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

function stueckFeinText(zahl) {
  return stueckFeinFormat.format(zahl) + " Stück";
}

// Index mit genau zwei Nachkommastellen, z. B. 1.25 -> "1,25"
const indexFormat = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function indexText(zahl) {
  return indexFormat.format(zahl);
}

// Tage mit bis zu einer Nachkommastelle, z. B. 2.5 -> "2,5 Tage", 1 -> "1 Tag"
const tageKurzFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

function tageKurzText(tage) {
  const gerundet = Math.round(tage * 10) / 10;
  return tageKurzFormat.format(tage) + (gerundet === 1 ? " Tag" : " Tage");
}

// Datum "2026-12-20" -> "20.12.2026" (Spezifikation: TT.MM.JJJJ)
function datumAnzeigen(isoDatum) {
  if (!isoDatum) return "";
  const teile = String(isoDatum).slice(0, 10).split("-");
  if (teile.length !== 3) return String(isoDatum);
  return teile[2] + "." + teile[1] + "." + teile[0];
}

// Datum (Date-Objekt) als "2026-12-20" in der Ortszeit des Geräts
function datumAlsIso(datum) {
  const monat = String(datum.getMonth() + 1).padStart(2, "0");
  const tag = String(datum.getDate()).padStart(2, "0");
  return datum.getFullYear() + "-" + monat + "-" + tag;
}

// Heutiges Datum als "2026-12-20"
function heuteAlsIso() {
  return datumAlsIso(new Date());
}

// Zeitpunkt (z. B. "2026-12-20T13:30:00.000Z") als "20.12.2026, 14:30" in der Ortszeit des Geräts
function datumZeitAnzeigen(isoZeit) {
  const d = new Date(isoZeit);
  if (isNaN(d.getTime())) return "";
  const stunde = String(d.getHours()).padStart(2, "0");
  const minute = String(d.getMinutes()).padStart(2, "0");
  return datumAnzeigen(datumAlsIso(d)) + ", " + stunde + ":" + minute;
}
