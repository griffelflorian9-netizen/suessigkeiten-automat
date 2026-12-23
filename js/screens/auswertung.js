// Auswertungen: Umsatz, Wareneinsatz, Rohgewinn und Marge nach Monat und Jahr mit Vergleich
// zur Vorperiode und zum Vorjahr. Dazu Bestseller, Portfolio-Analyse, Verkaufstempo,
// Saison-Auswertung (2 Monate) mit Historie, Bestseller je Monat, Diagramme und die Warnungen zu Mindestbestand und MHD.

let auswertungZeichenNr = 0;
let auswertungArt = "monat";
let auswertungTag = null;     // Tag im gewählten Zeitraum; null = heute
let auswertungDiagramme = [];         // laufende Chart.js-Diagramme (für destroy beim Neuzeichnen)

const AUSWERTUNG_MONATE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember"
];

bildschirmRegistrieren("auswertung", {
  titel: "Auswertungen",
  bereich: "mehr",
  zeichnen: function (platz) {
    auswertungArt = "monat";
    auswertungTag = null;
    const meineNr = ++auswertungZeichenNr;
    auswertungZeigen(platz, meineNr);
  }
});

// Name eines Zeitraums, z. B. "Woche 21.12.2026 – 27.12.2026", "Dezember 2026", "Jahr 2026".
function auswertungZeitraumName(art, von, bis) {
  if (art === "woche") return "Woche " + datumAnzeigen(von) + " – " + datumAnzeigen(bis);
  if (art === "monat") {
    const monat = Number(von.slice(5, 7));
    return AUSWERTUNG_MONATE[monat - 1] + " " + von.slice(0, 4);
  }
  return "Jahr " + von.slice(0, 4);
}

// Plus- oder Minuszeichen für einen Vergleich (bei 0 leer).
function auswertungVorzeichen(zahl) {
  return zahl > 0 ? "+" : zahl < 0 ? "−" : "";
}

// Zeichnet die Auswertung neu, ohne den Bildschirm zu wechseln (z. B. nach einem Knopfdruck).
function auswertungNeuZeichnen() {
  if (aktuellerBildschirm !== "auswertung") return;
  const meineNr = ++auswertungZeichenNr;
  auswertungZeigen(document.getElementById("inhalt"), meineNr);
}

// Eine Rangfolge (Bestseller) als auffällige Liste mit Medaillen, Balken und Wert.
// wertZahl gibt den Zahlenwert für die Balkenlänge zurück (z. B. Stückzahl oder Euro).
function auswertungRangfolgeBauen(titel, liste, wertText, wertZahl) {
  const block = elementBauen("div", "bestseller-rangfolge");
  block.appendChild(elementBauen("h3", "bestseller-titel", titel));
  const medaillen = ["🥇", "🥈", "🥉"];
  const werte = liste.map((w) => (typeof wertZahl === "function" ? Number(wertZahl(w)) || 0 : 0));
  const maximum = Math.max(0, ...werte);
  const ol = elementBauen("ol", "rangliste bestseller-liste");
  liste.forEach((w, index) => {
    const eintrag = elementBauen("li", "rang-eintrag" + (index === 0 ? " rang-top" : ""));
    const nr = elementBauen("span", "rang-nr" + (index < 3 ? " rang-medaille" : ""),
      index < 3 ? medaillen[index] : String(index + 1));
    eintrag.appendChild(nr);
    const mitte = elementBauen("div", "rang-mitte");
    mitte.appendChild(elementBauen("span", "rang-name", w.name));
    const balken = elementBauen("div", "bestseller-balken");
    const fuellung = elementBauen("div", "bestseller-balken-fuellung");
    fuellung.style.width = (maximum > 0 ? Math.max(4, Math.round((werte[index] / maximum) * 100)) : 0) + "%";
    balken.appendChild(fuellung);
    mitte.appendChild(balken);
    eintrag.appendChild(mitte);
    eintrag.appendChild(elementBauen("span", "rang-wert", wertText(w)));
    ol.appendChild(eintrag);
  });
  block.appendChild(ol);
  return block;
}

// Karte "Portfolio-Analyse" für den gewählten Zeitraum: 2x2-Matrix mit vier bunten Feldern.
// portfolio ist das Ergebnis von portfolioAnalyse.
function auswertungPortfolioKarteBauen(portfolio, vorhanden) {
  const karte = elementBauen("section", "karte portfolio-karte");
  karte.appendChild(elementBauen("h2", "", "Portfolio-Analyse"));
  if (!vorhanden || portfolio.produkte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", vorhanden
      ? "Noch keine Produkte angelegt."
      : "Für diesen Zeitraum gibt es keine abgeschlossenen Besuche."));
    return karte;
  }
  karte.appendChild(elementBauen("p", "klein",
    "Deine Produkte nach verkaufter Menge (X) und Rohgewinn (Y). Die Trennlinie ist der Durchschnitt aller Produkte. " +
    "Star: viel verkauft und viel Gewinn. Melkkuh: viel verkauft, wenig Gewinn. " +
    "Fragezeichen: wenig verkauft, viel Gewinn. Sorgenkind: wenig verkauft, wenig Gewinn."));

  const anzahl = { star: 0, melkkuh: 0, fragezeichen: 0, sorgenkind: 0 };
  portfolio.produkte.forEach((p) => { anzahl[p.klasse] += 1; });

  const mittel = elementBauen("div", "portfolio-mittel");
  mittel.appendChild(elementBauen("span", "portfolio-mittel-chip", "Ø Menge: " + stueckFeinText(portfolio.mittelMenge)));
  mittel.appendChild(elementBauen("span", "portfolio-mittel-chip", "Ø Rohgewinn: " + euroText(portfolio.mittelGewinn)));
  karte.appendChild(mittel);

  // 2x2-Matrix: oben viel Gewinn, rechts viel Menge.
  const namen = { star: "Star", melkkuh: "Melkkuh", fragezeichen: "Fragezeichen", sorgenkind: "Sorgenkind" };
  const symbole = { star: "⭐", melkkuh: "🐄", fragezeichen: "❓", sorgenkind: "😟" };
  const matrix = elementBauen("div", "portfolio-matrix");
  ["fragezeichen", "star", "sorgenkind", "melkkuh"].forEach((klasse) => {
    const feld = elementBauen("div", "portfolio-feld portfolio-feld-" + klasse);
    const kopf = elementBauen("div", "portfolio-feld-kopf");
    kopf.appendChild(elementBauen("span", "portfolio-feld-symbol", symbole[klasse]));
    kopf.appendChild(elementBauen("span", "portfolio-feld-name", namen[klasse]));
    feld.appendChild(kopf);
    feld.appendChild(elementBauen("div", "portfolio-feld-anzahl",
      anzahl[klasse] + (anzahl[klasse] === 1 ? " Produkt" : " Produkte")));
    const produkte = portfolio.produkte.filter((p) => p.klasse === klasse);
    if (produkte.length === 0) {
      feld.appendChild(elementBauen("div", "portfolio-feld-leer", "–"));
    } else {
      const chips = elementBauen("div", "portfolio-chips");
      produkte.forEach((p) => chips.appendChild(elementBauen("span", "portfolio-chip", p.name)));
      feld.appendChild(chips);
    }
    matrix.appendChild(feld);
  });
  karte.appendChild(matrix);
  karte.appendChild(elementBauen("p", "portfolio-achsen", "↑ mehr Rohgewinn · → mehr verkaufte Stück"));

  karte.appendChild(elementBauen("h3", "portfolio-liste-titel", "Alle Produkte"));
  const liste = elementBauen("ol", "portfolio-liste");
  portfolio.produkte.forEach((p, index) => {
    const eintrag = elementBauen("li", "portfolio-eintrag portfolio-eintrag-" + p.klasse);
    eintrag.appendChild(elementBauen("span", "rang-nr", String(index + 1)));
    const mitte = elementBauen("div", "portfolio-mitte");
    mitte.appendChild(elementBauen("div", "portfolio-name", p.name));
    mitte.appendChild(elementBauen("div", "portfolio-werte",
      "Verkauft: " + stueckFeinText(p.stueck) + " · Rohgewinn " + euroText(p.rohgewinn)));
    eintrag.appendChild(mitte);
    eintrag.appendChild(elementBauen("span", "portfolio-klasse portfolio-" + p.klasse,
      symbole[p.klasse] + " " + p.klasseName));
    liste.appendChild(eintrag);
  });
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein", "Produkte mit 0 Stück oder 0 € Rohgewinn liegen immer in einem " +
    "niedrigen Feld."));
  return karte;
}

// Kurzer Text für ein Zeitfenster aus Monat und Jahr, z. B. "Nov 2026 – Dez 2026".
function auswertungFensterText(fenster) {
  if (!fenster || !fenster.von || !fenster.bis) return "";
  const monatName = (iso) => AUSWERTUNG_MONATE[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(0, 4);
  return monatName(fenster.von) + " – " + monatName(fenster.bis);
}

// Karte "Saison-Auswertung" (2 Monate) mit Historie der früheren Auswertungen.
// saison ist das Ergebnis von saisonAnalyse, historie die Liste aus saisonHistorieAktualisieren.
function auswertungSaisonKarteBauen(saison, historie) {
  const karte = elementBauen("section", "karte saison-karte");
  karte.appendChild(elementBauen("h2", "", "Saison-Auswertung (2 Monate)"));
  karte.appendChild(elementBauen("p", "klein",
    "Verkauf pro Monat je Produkt in den letzten 2 Monaten. Index = Verkauf dieses Monats geteilt durch den " +
    "Durchschnitt pro Monat. Über 1 heißt: mehr als üblich. Unter 1 heißt: weniger als üblich. " +
    "Sinnvoll erst ab 2 Monaten Daten."));
  if (!saison.produkte || saison.produkte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", "Noch keine Verkaufsdaten für die Saison-Auswertung."));
  } else {
    if (!saison.genugDaten) {
      karte.appendChild(elementBauen("p", "hinweis",
        "Für die Saison-Auswertung sind mindestens 2 Monate (60 Tage) Daten nötig. Für keines deiner Produkte liegen so " +
        "viele Daten vor. Deshalb gibt es noch keinen Index."));
    }
    saison.produkte.forEach((p) => {
      const block = elementBauen("div", "saison-produkt");
      block.appendChild(elementBauen("h3", "saison-name", p.name));
      if (!p.genugDaten) {
        block.appendChild(elementBauen("p", "klein",
          "Erst " + p.datentage + (p.datentage === 1 ? " Tag" : " Tage") + " Daten. Für die Saison-Auswertung fehlen noch " +
          p.fehlendeTage + (p.fehlendeTage === 1 ? " Tag" : " Tage") + " (mindestens 2 Monate)."));
      } else {
        block.appendChild(elementBauen("p", "klein",
          "Durchschnitt pro Monat: " + stueckFeinText(p.durchschnittProMonat) +
          " · Verkauf der letzten 2 Monate: " + stueckFeinText(p.gesamt)));
        const liste = elementBauen("ul", "saison-liste");
        p.monate.forEach((m) => {
          const klasse = m.index === null ? "" : m.index > 1 ? " saison-hoch" : m.index < 1 ? " saison-tief" : "";
          const eintrag = elementBauen("li", "saison-eintrag" + klasse);
          eintrag.appendChild(elementBauen("span", "saison-monat", AUSWERTUNG_MONATE[m.monat - 1] + " " + m.jahr));
          eintrag.appendChild(elementBauen("span", "saison-wert", stueckFeinText(m.verkauf)));
          eintrag.appendChild(elementBauen("span", "saison-index", m.index === null ? "Index n. v." : "Index " + indexText(m.index)));
          liste.appendChild(eintrag);
        });
        block.appendChild(liste);
      }
      karte.appendChild(block);
    });
    karte.appendChild(elementBauen("p", "klein",
      "Der Index ist ein Anhaltspunkt. Kleine Datenmengen und die gleichmäßige Verteilung des Verkaufs auf die " +
      "Tage zwischen zwei Besuchen machen die Werte ungenau."));
  }

  // ----- Historie der letzten Saison-Auswertungen -----
  if (Array.isArray(historie) && historie.length > 0) {
    const hist = elementBauen("div", "saison-historie");
    hist.appendChild(elementBauen("h3", "saison-historie-titel", "Frühere Saison-Auswertungen"));
    hist.appendChild(elementBauen("p", "klein",
      "Die letzten gespeicherten Auswertungen. Tippe auf eine, um sie zu öffnen."));
    historie.slice().reverse().forEach((e) => {
      const details = elementBauen("details", "saison-historie-eintrag");
      const summary = elementBauen("summary", "saison-historie-kopf",
        datumZeitAnzeigen(e.erstelltAm) + " · " + auswertungFensterText(e.fenster));
      details.appendChild(summary);
      (e.produkte || []).forEach((p) => {
        const zeile = elementBauen("div", "saison-historie-produkt");
        zeile.appendChild(elementBauen("div", "saison-historie-name", p.name));
        zeile.appendChild(elementBauen("div", "klein",
          "Gesamt: " + stueckFeinText(p.gesamt) + " · Ø pro Monat: " + stueckFeinText(p.durchschnittProMonat) + ": " +
          (p.monate || []).map((m) => AUSWERTUNG_MONATE[m.monat - 1] + " " + m.jahr + ": " +
            stueckFeinText(m.verkauf) + (m.index === null ? "" : " (Index " + indexText(m.index) + ")")).join(" · ")));
        details.appendChild(zeile);
      });
      hist.appendChild(details);
    });
    karte.appendChild(hist);
  }
  return karte;
}

// Karte "Bestseller je Monat": zeigt für jeden Monat des Jahres das meistverkaufte Produkt.
// daten ist das Ergebnis von bestsellerProMonatErmitteln.
function auswertungBestsellerProMonatKarteBauen(daten, jahrText) {
  const karte = elementBauen("section", "karte monats-bestseller-karte");
  karte.appendChild(elementBauen("h2", "", "🏆 Bestseller je Monat"));
  karte.appendChild(elementBauen("p", "klein",
    "Das meistverkaufte Produkt in jedem Monat des Jahres " + jahrText + ". Der Verkauf wird gleichmäßig auf die Tage verteilt."));
  if (!daten || !daten.monate || daten.monate.length === 0 || !daten.monate.some((m) => m.bestseller)) {
    karte.appendChild(elementBauen("p", "hinweis", "Keine Verkäufe im Jahr " + jahrText + "."));
    return karte;
  }
  const liste = elementBauen("ul", "monats-bestseller-liste");
  daten.monate.forEach((m) => {
    const eintrag = elementBauen("li", "monats-bestseller-eintrag" + (m.bestseller ? "" : " monats-bestseller-leer"));
    eintrag.appendChild(elementBauen("span", "monats-bestseller-monat", m.name));
    if (m.bestseller) {
      const produkt = elementBauen("span", "monats-bestseller-produkt");
      produkt.appendChild(elementBauen("span", "monats-bestseller-medaille", "🥇"));
      produkt.appendChild(elementBauen("span", "", m.bestseller.name));
      eintrag.appendChild(produkt);
      eintrag.appendChild(elementBauen("span", "monats-bestseller-wert", stueckFeinText(m.bestseller.stueck)));
    } else {
      eintrag.appendChild(elementBauen("span", "monats-bestseller-produkt monats-bestseller-keine", "– keine Verkäufe"));
    }
    liste.appendChild(eintrag);
  });
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein",
    "Die Stückzahl ist der geschätzte Verkauf im Monat, gleichmäßig auf die Tage zwischen zwei Besuchen verteilt."));
  return karte;
}

// Karte "Heatmap" (Schritt 33, Spezifikation 9.6). heatmap ist das Ergebnis von heatmapErmitteln.
function auswertungHeatmapKarteBauen(heatmap) {
  const karte = elementBauen("section", "karte heatmap-karte");
  karte.appendChild(elementBauen("h2", "", "Heatmap: Verkauf nach Wochentag"));
  karte.appendChild(elementBauen("p", "klein",
    "Geschätzter Verkauf je Wochentag in den letzten 12 Monaten. Zeilen sind Wochentage, Spalten sind Monate. " +
    "Je dunkler die Farbe, desto mehr wurde geschätzt verkauft."));

  karte.appendChild(elementBauen("p", "heatmap-hinweis",
    "Wichtig: Der Verkauf wird gleichmäßig auf die Tage zwischen zwei Besuchen verteilt. Wochentagsmuster sind " +
    "deshalb nur eine Schätzung und keine echten Verkaufszahlen pro Tag."));

  if (!heatmap.spalten || heatmap.spalten.length === 0 || heatmap.gesamt === 0) {
    karte.appendChild(elementBauen("p", "hinweis", "Keine Verkäufe in den letzten 12 Monaten."));
    return karte;
  }

  const scroll = elementBauen("div", "heatmap-scroll");
  const raster = elementBauen("div", "heatmap-raster");
  raster.style.gridTemplateColumns = "2.2rem repeat(" + heatmap.spalten.length + ", minmax(2.3rem, 1fr))";
  raster.appendChild(elementBauen("div", "heatmap-ecke"));
  heatmap.spalten.forEach((sp) => {
    const kopf = elementBauen("div", "heatmap-spaltenkopf", sp.label);
    kopf.title = sp.titel;
    raster.appendChild(kopf);
  });
  heatmap.wochentage.forEach((wt, wd) => {
    raster.appendChild(elementBauen("div", "heatmap-tag", wt));
    heatmap.spalten.forEach((sp) => {
      const wert = sp.werte[wd];
      const stufe = wert <= 0 || heatmap.maxWert <= 0 ? 0
        : Math.max(1, Math.min(4, Math.ceil((wert / heatmap.maxWert) * 4)));
      const zelle = elementBauen("div", "heatmap-zelle heatmap-stufe-" + stufe);
      zelle.title = wt + ": " + stueckFeinText(wert) + " (geschätzt)";
      zelle.setAttribute("aria-label", wt + " " + sp.titel + ": " + stueckFeinText(wert) + " geschätzt");
      raster.appendChild(zelle);
    });
  });
  scroll.appendChild(raster);
  karte.appendChild(scroll);
  karte.appendChild(elementBauen("p", "klein", "Farbe: 0 = kein Verkauf. Dunkler heißt: mehr geschätzter Verkauf."));
  return karte;
}

// Karte "Heatmap: Verkaufte Produkte pro Besuch" für die Jahres-Auswertung.
// daten ist das Ergebnis von heatmapProdukteProBesuch.
function auswertungHeatmapProdukteKarteBauen(daten, jahrText) {
  const karte = elementBauen("section", "karte heatmap-karte");
  karte.appendChild(elementBauen("h2", "", "Heatmap: Verkaufte Produkte pro Besuch"));
  karte.appendChild(elementBauen("p", "klein",
    "Verkaufte Stück je Produkt und Besuch im Jahr " + jahrText + ". Zeilen sind Produkte, Spalten sind Besuche. " +
    "Gezählt werden die verkauften Stück je Besuchszeitraum, nicht pro Tag. Je dunkler die Farbe, desto mehr Stück."));

  if (!daten || !daten.spalten || daten.spalten.length === 0 || daten.produkte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", "Keine Verkäufe im Jahr " + jahrText + "."));
    return karte;
  }

  const scroll = elementBauen("div", "heatmap-scroll");
  const raster = elementBauen("div", "heatmap-raster");
  raster.style.gridTemplateColumns = "8.5rem repeat(" + daten.spalten.length + ", minmax(2.6rem, 1fr))";
  raster.appendChild(elementBauen("div", "heatmap-ecke", "Produkt"));
  daten.spalten.forEach((sp) => {
    const kopf = elementBauen("div", "heatmap-spaltenkopf", sp.label);
    kopf.title = sp.titel;
    raster.appendChild(kopf);
  });
  daten.produkte.forEach((p) => {
    const name = elementBauen("div", "heatmap-tag heatmap-produkt-name", p.name);
    name.title = p.name + " · gesamt " + stueckFeinText(p.gesamt);
    raster.appendChild(name);
    p.werte.forEach((wert, i) => {
      const sp = daten.spalten[i];
      const stufe = wert <= 0 || daten.maxWert <= 0 ? 0
        : Math.max(1, Math.min(4, Math.ceil((wert / daten.maxWert) * 4)));
      const zelle = elementBauen("div", "heatmap-zelle heatmap-wertzelle heatmap-stufe-" + stufe,
        wert > 0 ? stueckFeinText(wert) : "");
      zelle.title = p.name + " · " + sp.titel + ": " + stueckFeinText(wert);
      zelle.setAttribute("aria-label", p.name + " " + sp.titel + ": " + stueckFeinText(wert));
      raster.appendChild(zelle);
    });
  });
  scroll.appendChild(raster);
  karte.appendChild(scroll);
  karte.appendChild(elementBauen("p", "klein", "Farbe: 0 = kein Verkauf. Dunkler heißt: mehr verkaufte Stück. Die Zahl in der Zelle sind die verkauften Stück."));
  return karte;
}

// Diagramme (Schritt 34, Chart.js als lokale Datei).
// Alte Diagramme abbrechen, damit beim Neuzeichnen keine doppelten Zeichenflächen entstehen.
function auswertungDiagrammeEntsorgen() {
  auswertungDiagramme.forEach((diagramm) => {
    try {
      if (diagramm && typeof diagramm.destroy === "function") diagramm.destroy();
    } catch (fehler) {
      // egal
    }
  });
  auswertungDiagramme = [];
}

// Werte für das Balkendiagramm: verkaufte Stück je Produkt im gewählten Zeitraum, größter Wert zuerst.
// Produkte mit 0 Stück werden nicht angezeigt.
function auswertungProduktBalken(produktAuswertung) {
  if (!produktAuswertung || !produktAuswertung.werte) return [];
  return produktAuswertung.werte
    .filter((w) => w.stueck > 0)
    .slice()
    .sort((a, b) => (b.stueck !== a.stueck ? b.stueck - a.stueck : a.name.localeCompare(b.name, "de")))
    .map((w) => ({ name: w.name, stueck: w.stueck }));
}

// Eine Diagramm-Karte mit Zeichenfläche. diagrammText: Wenn gesetzt, erscheint statt des Diagramms ein Hinweis.
function auswertungDiagrammKarteBauen(titel, canvasId, hinweis, diagrammText) {
  const karte = elementBauen("section", "karte diagramm-karte");
  karte.appendChild(elementBauen("h2", "", titel));
  if (typeof Chart === "undefined") {
    karte.appendChild(elementBauen("p", "hinweis",
      "Die Diagramme konnten nicht geladen werden. Bitte lade die App neu."));
    return karte;
  }
  if (diagrammText) {
    karte.appendChild(elementBauen("p", "hinweis", diagrammText));
    return karte;
  }
  karte.appendChild(elementBauen("p", "klein", hinweis));
  const box = elementBauen("div", "diagramm-box");
  const canvas = elementBauen("canvas", "diagramm-canvas");
  canvas.id = canvasId;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", titel);
  box.appendChild(canvas);
  karte.appendChild(box);
  return karte;
}

// Baut die beiden Diagramm-Karten: Liniendiagramm (Umsatz und Rohgewinn) und Balkendiagramm (Stück je Produkt).
function auswertungDiagrammeKartenBauen(verlauf, produktAuswertung, vorhanden, zeitraumName) {
  const balken = auswertungProduktBalken(produktAuswertung);
  return [
    auswertungDiagrammKarteBauen("Umsatz und Rohgewinn – letzte 12 Monate", "diagramm-verlauf",
      "Umsatz und Rohgewinn je Kalendermonat in den letzten 12 Monaten bis heute. Der Verkauf wird gleichmäßig auf die Tage verteilt.",
      verlauf.gesamt > 0 ? "" : "In den letzten 12 Monaten gibt es noch keine Verkäufe."),
    auswertungDiagrammKarteBauen("Verkaufte Stück je Produkt", "diagramm-produkte",
      "Verkaufte Stück je Produkt im Zeitraum " + zeitraumName + ". Produkte mit 0 Stück werden nicht angezeigt.",
      (!vorhanden || balken.length === 0) ? "Für diesen Zeitraum wurden keine Produkte verkauft." : "")
  ];
}

// Zeichnet beide Diagramme mit Chart.js. Die Zeichenflächen müssen schon im Dokument stehen.
function auswertungDiagrammeZeichnen(verlauf, balken) {
  auswertungDiagrammeEntsorgen();
  if (typeof Chart === "undefined") return;
  try {
    // Farben passend zum Dunkelmodus (Schritt 36): helle Schrift und Linien auf dunklem Grund.
    const dunkel = typeof dunkelmodusAktiv === "function" && dunkelmodusAktiv();
    const textFarbe = dunkel ? "#f0e9df" : "#2b2118";
    const gitterFarbe = dunkel ? "rgba(255, 255, 255, 0.16)" : "rgba(0, 0, 0, 0.1)";
    const umsatzFarbe = dunkel ? "#ff8a80" : "#b3261e";
    const umsatzFlaeche = dunkel ? "rgba(255, 138, 128, 0.18)" : "rgba(179, 38, 30, 0.12)";
    const gewinnFarbe = dunkel ? "#7bd88f" : "#1f6f3f";
    const gewinnFlaeche = dunkel ? "rgba(123, 216, 143, 0.18)" : "rgba(31, 111, 63, 0.12)";
    const linienCanvas = document.getElementById("diagramm-verlauf");
    if (linienCanvas) {
      auswertungDiagramme.push(new Chart(linienCanvas, {
        type: "line",
        data: {
          labels: verlauf.labels,
          datasets: [
            { label: "Umsatz", data: verlauf.umsatz, borderColor: umsatzFarbe,
              backgroundColor: umsatzFlaeche, tension: 0.25 },
            { label: "Rohgewinn", data: verlauf.rohgewinn, borderColor: gewinnFarbe,
              backgroundColor: gewinnFlaeche, tension: 0.25 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "bottom", labels: { color: textFarbe } } },
          scales: {
            x: { ticks: { color: textFarbe }, grid: { color: gitterFarbe } },
            y: { beginAtZero: true, ticks: { color: textFarbe, callback: (wert) => euroText(wert) }, grid: { color: gitterFarbe } }
          }
        }
      }));
    }
    const balkenCanvas = document.getElementById("diagramm-produkte");
    if (balkenCanvas) {
      // Schöneres Balkendiagramm: waagerechte, bunte Balken mit Zahl am Ende.
      if (balkenCanvas.parentElement) {
        balkenCanvas.parentElement.style.height = Math.max(260, balken.length * 36 + 60) + "px";
      }
      const farben = dunkel
        ? ["#ff8a65", "#ffd54f", "#7bd88f", "#6fb3ec", "#c39bf0", "#f48fb1", "#4db6ac", "#bcaaa4", "#9fa8da", "#ffab91"]
        : ["#e0551b", "#f4a300", "#2e9e4f", "#2f8fb0", "#8a5cc7", "#c2185b", "#00897b", "#6d4c41", "#3f51b5", "#d84315"];
      const balkenFarben = balken.map((b, i) => farben[i % farben.length]);
      const balkenTexte = balken.map((b) => stueckFeinText(b.stueck));
      const wertePlugin = {
        id: "balkenWerte",
        afterDatasetsDraw: (diagramm) => {
          const ctx = diagramm.ctx;
          const meta = diagramm.getDatasetMeta(0);
          ctx.save();
          ctx.fillStyle = textFarbe;
          ctx.font = "700 12px system-ui, sans-serif";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          meta.data.forEach((balkenTeil, i) => {
            ctx.fillText(balkenTexte[i], balkenTeil.x + 8, balkenTeil.y);
          });
          ctx.restore();
        }
      };
      auswertungDiagramme.push(new Chart(balkenCanvas, {
        type: "bar",
        data: {
          labels: balken.map((b) => b.name),
          datasets: [{ label: "Verkaufte Stück", data: balken.map((b) => b.stueck),
            backgroundColor: balkenFarben, hoverBackgroundColor: balkenFarben,
            borderRadius: 8, borderSkipped: false, barPercentage: 0.72, categoryPercentage: 0.82 }]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: 52 } },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (c) => " " + stueckFeinText(c.parsed.x) + " verkauft" } }
          },
          scales: {
            x: { beginAtZero: true, ticks: { color: textFarbe, precision: 0 }, grid: { color: gitterFarbe } },
            y: { ticks: { color: textFarbe, font: { weight: "600" } }, grid: { display: false } }
          }
        },
        plugins: [wertePlugin]
      }));
    }
  } catch (fehler) {
    document.querySelectorAll(".diagramm-box").forEach((box) => {
      box.textContent = "Das Diagramm konnte nicht gezeichnet werden: " + fehler.message;
    });
  }
}

// Karte "Verkaufstempo und Reichweite" für alle belegten Fächer (Schritt 29, Spezifikation 9.4).
// tempoTag ist der Stichtag der letzten 28 Tage (heute oder Ende des gewählten Zeitraums).
function auswertungReichweiteKarteBauen(fachListe, tempoTag) {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Verkaufstempo und Reichweite"));
  karte.appendChild(elementBauen("p", "klein",
    "Verkaufstempo der letzten 28 Tage bis " + datumAnzeigen(tempoTag) + ", gleichmäßig auf die Tage verteilt. " +
    "Reichweite = jetziger Bestand im Fach geteilt durch das Tempo pro Tag. " +
    "Bei weniger als 28 Tagen mit Daten steht dabei „wenig Daten“."));

  if (fachListe.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Kein Fach hat ein Produkt. Weise zuerst unter „Fächer“ Produkte zu."));
    return karte;
  }

  const liste = elementBauen("ul", "reichweite-liste");
  fachListe.forEach((f) => {
    const eintrag = elementBauen("li", "reichweite-eintrag");
    const kopf = elementBauen("div", "reichweite-kopf");
    kopf.appendChild(elementBauen("span", "reichweite-name", "Fach " + f.fachNummer + " · " + f.produktName));
    kopf.appendChild(elementBauen("span", "reichweite-bestand", "Bestand im Fach: " + f.bestand + " Stück"));
    eintrag.appendChild(kopf);

    if (!f.tempo.vorhanden) {
      eintrag.appendChild(elementBauen("div", "reichweite-tempo", "Noch keine Verkaufsdaten in den letzten 28 Tagen."));
      eintrag.appendChild(elementBauen("div", "reichweite-ergebnis", "Reichweite: nicht berechenbar (keine Verkaufsdaten)."));
    } else {
      let tempoText = "Tempo: " + stueckFeinText(f.tempo.proTag) + " pro Tag · " +
        stueckFeinText(f.tempo.proMonat) + " pro Monat";
      if (f.tempo.wenigDaten) {
        tempoText += " · wenig Daten (erst " + f.tempo.vorhandeneTage +
          (f.tempo.vorhandeneTage === 1 ? " Tag" : " Tage") + " mit Daten)";
      }
      eintrag.appendChild(elementBauen("div", "reichweite-tempo", tempoText));
      if (f.reichweite === null) {
        eintrag.appendChild(elementBauen("div", "reichweite-ergebnis", "Reichweite: nicht berechenbar (Verkaufstempo 0)."));
      } else {
        eintrag.appendChild(elementBauen("div", "reichweite-ergebnis",
          "Bestand reicht noch ca. " + tageKurzText(f.reichweite) + "."));
      }
    }
    liste.appendChild(eintrag);
  });
  karte.appendChild(liste);
  return karte;
}

// Karten "Bestseller" und "Marge pro Produkt" für den gewählten Zeitraum.
function auswertungProduktKartenBauen(produktAuswertung, vorhanden) {
  const karten = [];
  const keineDaten = !vorhanden || produktAuswertung.werte.length === 0;
  const hinweis = vorhanden
    ? "Noch keine Produkte angelegt."
    : "Für diesen Zeitraum gibt es keine abgeschlossenen Besuche.";

  // ----- Bestseller: drei getrennte Rangfolgen, auffällig mit Medaillen und Balken -----
  const bestseller = elementBauen("section", "karte bestseller-karte");
  bestseller.appendChild(elementBauen("h2", "", "🏆 Bestseller"));
  if (keineDaten) {
    bestseller.appendChild(elementBauen("p", "hinweis", hinweis));
  } else {
    bestseller.appendChild(elementBauen("p", "klein",
      "Drei Rangfolgen für diesen Zeitraum. Oben steht der jeweils beste Wert."));
    bestseller.appendChild(auswertungRangfolgeBauen("Nach Stückzahl", produktAuswertung.rangfolgeStueck,
      (w) => stueckText(w.stueck), (w) => w.stueck));
    bestseller.appendChild(auswertungRangfolgeBauen("Nach Umsatz", produktAuswertung.rangfolgeUmsatz,
      (w) => euroText(w.umsatz), (w) => w.umsatz));
    bestseller.appendChild(auswertungRangfolgeBauen("Nach Rohgewinn", produktAuswertung.rangfolgeRohgewinn,
      (w) => euroText(w.rohgewinn), (w) => w.rohgewinn));
  }
  karten.push(bestseller);

  // ----- Marge pro Produkt -----
  const margeKarte = elementBauen("section", "karte");
  margeKarte.appendChild(elementBauen("h2", "", "Marge pro Produkt"));
  if (keineDaten) {
    margeKarte.appendChild(elementBauen("p", "hinweis", hinweis));
  } else {
    margeKarte.appendChild(elementBauen("p", "klein",
      "Marge = Rohgewinn geteilt durch Umsatz. Sortiert nach Umsatz. Bei Umsatz 0 ist keine Marge berechenbar (n. v.)."));
    const liste = elementBauen("ul", "auswertung-liste");
    produktAuswertung.rangfolgeUmsatz.forEach((w) => {
      const eintrag = elementBauen("li", "marge-eintrag");
      const kopf = elementBauen("div", "marge-kopf");
      kopf.appendChild(elementBauen("span", "marge-name", w.name));
      kopf.appendChild(elementBauen("span", "marge-wert", w.marge === null ? "n. v." : prozentText(w.marge)));
      eintrag.appendChild(kopf);
      eintrag.appendChild(elementBauen("div", "klein",
        "Umsatz " + euroText(w.umsatz) + " · Wareneinsatz " + euroText(w.wareneinsatz) +
        " · Rohgewinn " + euroText(w.rohgewinn) + " · " + stueckText(w.stueck) + " verkauft"));
      liste.appendChild(eintrag);
    });
    margeKarte.appendChild(liste);
  }
  karten.push(margeKarte);

  return karten;
}

async function auswertungZeigen(platz, meineNr) {
  let faecher;
  let produkte;
  let besuche;
  let alleZeilen;
  let schwundRoh;
  let lagerDaten;
  let saisonHistorie;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
    besuche = await db.besuche.toArray();
    alleZeilen = await db.besuchszeilen.toArray();
    schwundRoh = await db.schwund.toArray();
    lagerDaten = await lagerDatenLaden();
    saisonHistorie = await einstellungLesen("saison_historie");
  } catch (fehler) {
    if (meineNr !== auswertungZeichenNr) return;
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Auswertungen konnten nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== auswertungZeichenNr || aktuellerBildschirm !== "auswertung") return;

  const heute = heuteAlsIso();

  // Nur abgeschlossene Besuche zählen. Entwürfe und stornierte Besuche bleiben außen vor.
  const abgeschlosseneIds = new Set(besuche.filter((b) => b.status === "abgeschlossen").map((b) => b.id));
  const zeilen = alleZeilen.filter((z) => abgeschlosseneIds.has(z.besuch_id));

  // Einkaufspreis für jeden Schwund-Eintrag bestimmen:
  // im Automaten der Preis aus der Besuchszeile, sonst der gleitende Einkaufspreis am Schwundtag,
  // ersatzweise der aktuelle Einkaufspreis des Produkts.
  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  const zeileNachBesuchFach = {};
  zeilen.forEach((z) => { zeileNachBesuchFach[z.besuch_id + "|" + z.fach_id] = z; });

  const schwund = schwundRoh
    .filter((s) => s && (s.besuch_id === null || s.besuch_id === undefined || abgeschlosseneIds.has(s.besuch_id)))
    .map((s) => {
      let preis = null;
      if (s.besuch_id !== null && s.besuch_id !== undefined) {
        const z = zeileNachBesuchFach[s.besuch_id + "|" + s.fach_id];
        if (z && typeof z.einkaufspreis_zum_besuch === "number") preis = z.einkaufspreis_zum_besuch;
      }
      if (preis === null) preis = lagerPreisAmTag(lagerDaten, s.produkt_id, s.datum);
      if (preis === null) {
        const p = produktNachId[s.produkt_id];
        if (p && typeof p.einkaufspreis_aktuell === "number") preis = p.einkaufspreis_aktuell;
      }
      return { datum: s.datum, menge: s.menge, einkaufspreis: preis === null ? 0 : preis };
    });

  const bezug = auswertungTag || heute;
  const zeitraum = zeitraumGrenzen(auswertungArt, bezug);
  const auswertung = auswertungBerechnen(zeilen, schwund, auswertungArt, zeitraum.von, zeitraum.bis);
  const kennzahlen = auswertung.kennzahlen;
  const produktAuswertung = produktauswertungImZeitraum(zeilen, produkte, faecher, zeitraum.von, zeitraum.bis);
  const portfolio = portfolioAnalyse(produktAuswertung.werte);
  // Stichtag für das Verkaufstempo: heute, wenn der Zeitraum heute enthält, sonst das Ende des Zeitraums.
  const tempoTag = (heute >= zeitraum.von && heute <= zeitraum.bis) ? heute : zeitraum.bis;
  const fachTempos = fachReichweiten(zeilen, produkte, faecher, tempoTag, 28);
  const saison = saisonAnalyse(zeilen, produkte, heute);
  const neueSaisonHistorie = saisonHistorieAktualisieren(saisonHistorie, saison, jetztAlsIso(), 12);
  if (JSON.stringify(neueSaisonHistorie) !== JSON.stringify(Array.isArray(saisonHistorie) ? saisonHistorie : [])) {
    einstellungSchreiben("saison_historie", neueSaisonHistorie).catch(() => {});
  }
  const jahrFuerBestseller = zeitraum.von.slice(0, 4);
  const monatsBestseller = bestsellerProMonatErmitteln(zeilen, produkte,
    jahrFuerBestseller + "-01-01", jahrFuerBestseller + "-12-31");
  const verlauf = umsatzVerlaufErmitteln(zeilen, heute, "monat", 12);
  const naechster = nachperiodenGrenzen(auswertungArt, zeitraum.von, zeitraum.bis);
  const kannWeiter = naechster.von <= heute;
  const einheit = auswertungArt === "monat" ? "Monat" : "Jahr";

  const meldungen = warnungenErmitteln(faecher, produkte, heute);
  auswertungDiagrammeEntsorgen();
  platz.textContent = "";

  // ----- Karte: Zeitraum und Kennzahlen -----
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Auswertungen"));
  karte.appendChild(elementBauen("p", "klein",
    "Umsatz, Wareneinsatz und Gewinn nach Monat und Jahr. Der Verkauf zwischen zwei Besuchen " +
    "wird gleichmäßig auf die Tage verteilt."));

  const wahl = elementBauen("div", "auswahl-reihe");
  [["monat", "Monat"], ["jahr", "Jahr"]].forEach((eintrag) => {
    const art = eintrag[0];
    const aktiv = art === auswertungArt;
    const knopf = elementBauen("button", "auswahl-knopf" + (aktiv ? " aktiv" : ""), eintrag[1]);
    knopf.type = "button";
    knopf.setAttribute("aria-pressed", aktiv ? "true" : "false");
    knopf.addEventListener("click", () => {
      if (aktuellerBildschirm !== "auswertung") return;
      auswertungArt = art;
      auswertungTag = null;
      auswertungNeuZeichnen();
    });
    wahl.appendChild(knopf);
  });
  karte.appendChild(wahl);

  const navigation = elementBauen("div", "zeitraum-nav");
  const zurueck = elementBauen("button", "knopf knopf-hell knopf-klein", "‹ Zurück");
  zurueck.type = "button";
  zurueck.setAttribute("aria-label", "Vorherige " + einheit);
  zurueck.addEventListener("click", () => {
    if (aktuellerBildschirm !== "auswertung") return;
    const vor = vorperiodenGrenzen(auswertungArt, zeitraum.von, zeitraum.bis);
    auswertungTag = vor.von;
    auswertungNeuZeichnen();
  });
  const weiter = elementBauen("button", "knopf knopf-hell knopf-klein", "Weiter ›");
  weiter.type = "button";
  weiter.setAttribute("aria-label", "Nächste " + einheit);
  weiter.disabled = !kannWeiter;
  weiter.addEventListener("click", () => {
    if (aktuellerBildschirm !== "auswertung" || !kannWeiter) return;
    auswertungTag = naechster.von;
    auswertungNeuZeichnen();
  });
  navigation.appendChild(zurueck);
  navigation.appendChild(elementBauen("span", "zeitraum-name", auswertungZeitraumName(auswertungArt, zeitraum.von, zeitraum.bis)));
  navigation.appendChild(weiter);
  karte.appendChild(navigation);

  // ----- CSV-Export für Excel (Schritt 35) -----
  const csvMeldung = elementBauen("p", "klein");
  csvMeldung.setAttribute("role", "status");
  const csvReihe = elementBauen("div", "knopfreihe");
  const csvKennzahlenKnopf = elementBauen("button", "knopf knopf-hell knopf-klein", "Kennzahlen als CSV");
  csvKennzahlenKnopf.type = "button";
  csvKennzahlenKnopf.addEventListener("click", () => {
    const name = csvDateiname("auswertung-" + auswertungArt + "-" + zeitraum.von, jetztAlsIso());
    csvHerunterladen(name, csvAuswertungBauen(auswertungZeitraumName(auswertungArt, zeitraum.von, zeitraum.bis), kennzahlen));
    csvMeldung.textContent = "CSV-Datei heruntergeladen: " + name;
  });
  const csvProdukteKnopf = elementBauen("button", "knopf knopf-hell knopf-klein", "Produkte als CSV");
  csvProdukteKnopf.type = "button";
  csvProdukteKnopf.addEventListener("click", () => {
    const name = csvDateiname("produkte-" + auswertungArt + "-" + zeitraum.von, jetztAlsIso());
    csvHerunterladen(name, csvProdukteBauen(produktAuswertung));
    csvMeldung.textContent = "CSV-Datei heruntergeladen: " + name;
  });
  csvReihe.appendChild(csvKennzahlenKnopf);
  csvReihe.appendChild(csvProdukteKnopf);
  karte.appendChild(csvReihe);
  karte.appendChild(csvMeldung);

  if (!kennzahlen.vorhanden) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Für diesen Zeitraum gibt es keine abgeschlossenen Besuche. Die Werte sind deshalb 0,00 €."));
  }
  if (kennzahlen.schaetzung) {
    karte.appendChild(elementBauen("p", "auswertung-schaetzung",
      "Schätzung: Mindestens ein Besuchszeitraum ist länger als eine Woche. Der Verkauf wurde gleichmäßig " +
      "auf die Tage verteilt. Die Zahlen sind deshalb geschätzt."));
  }

  const liste = elementBauen("ul", "auswertung-liste");
  const wertZeile = (bezeichnung, wert, klasse) => {
    const eintrag = elementBauen("li", "auswertung-zeile" + (klasse ? " " + klasse : ""));
    eintrag.appendChild(elementBauen("span", "auswertung-label", bezeichnung));
    eintrag.appendChild(elementBauen("span", "auswertung-wert", wert));
    liste.appendChild(eintrag);
  };
  wertZeile("Umsatz", euroText(kennzahlen.umsatz));
  wertZeile("Wareneinsatz", euroText(kennzahlen.wareneinsatz));
  wertZeile("Rohgewinn", euroText(kennzahlen.rohgewinn), "auswertung-summe");
  wertZeile("Marge", kennzahlen.marge === null ? "n. v." : prozentText(kennzahlen.marge));
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein",
    "Wareneinsatz = verkaufte Stück × Einkaufspreis. Rohgewinn = Umsatz − Wareneinsatz. " +
    "Marge = Rohgewinn geteilt durch Umsatz."));
  platz.appendChild(karte);

  // ----- Karte: Vergleich mit Vorperiode und Vorjahr -----
  const vergleichKarte = elementBauen("section", "karte");
  vergleichKarte.appendChild(elementBauen("h2", "", "Vergleich"));
  vergleichKarte.appendChild(elementBauen("p", "klein",
    "Differenz und Veränderung in Prozent. „n. v.“ heißt: Für diesen Zeitraum oder die Vergleichsperiode " +
    "fehlen Daten."));

  const vergleiche = auswertungArt === "jahr"
    ? [["Vorjahr", auswertung.vorjahr]]
    : [["Vorperiode", auswertung.vorperiode], ["Vorjahr", auswertung.vorjahr]];

  vergleiche.forEach((eintrag) => {
    const titel = eintrag[0];
    const block = eintrag[1];
    const abschnitt = elementBauen("div", "auswertung-vergleich");
    abschnitt.appendChild(elementBauen("h3", "auswertung-vergleich-titel",
      titel + ": " + auswertungZeitraumName(auswertungArt, block.zeitraum.von, block.zeitraum.bis)));

    const listeV = elementBauen("ul", "auswertung-liste");
    const vergleichZeile = (bezeichnung, jetztWert, vorherWert, v, istMarge) => {
      const zeile = elementBauen("li", "auswertung-zeile");
      zeile.appendChild(elementBauen("span", "auswertung-label", bezeichnung));
      let text;
      if (!v.vorhanden) {
        text = "n. v.";
      } else {
        const jetztText = istMarge ? prozentText(jetztWert) : euroText(jetztWert);
        const vorherText = istMarge ? prozentText(vorherWert) : euroText(vorherWert);
        text = jetztText + " statt " + vorherText + " · " + auswertungVorzeichen(v.differenz) +
          (istMarge ? prozentpunkteText(Math.abs(v.differenz)) : euroText(Math.abs(v.differenz)));
        if (!istMarge) {
          text += " (" + (v.prozent === null
            ? "n. v."
            : auswertungVorzeichen(v.prozent) + prozentText(Math.abs(v.prozent))) + ")";
        }
      }
      zeile.appendChild(elementBauen("span", "auswertung-wert", text));
      listeV.appendChild(zeile);
    };

    const k = block.kennzahlen;
    vergleichZeile("Umsatz", kennzahlen.umsatz, k.umsatz, block.umsatz, false);
    vergleichZeile("Wareneinsatz", kennzahlen.wareneinsatz, k.wareneinsatz, block.wareneinsatz, false);
    vergleichZeile("Rohgewinn", kennzahlen.rohgewinn, k.rohgewinn, block.rohgewinn, false);
    vergleichZeile("Marge", kennzahlen.marge, k.marge, block.marge, true);
    abschnitt.appendChild(listeV);
    vergleichKarte.appendChild(abschnitt);
  });
  platz.appendChild(vergleichKarte);

  // ----- Bestseller und Marge pro Produkt -----
  auswertungProduktKartenBauen(produktAuswertung, kennzahlen.vorhanden).forEach((produktKarte) => {
    platz.appendChild(produktKarte);
  });

  // ----- Portfolio-Analyse -----
  platz.appendChild(auswertungPortfolioKarteBauen(portfolio, kennzahlen.vorhanden));

  // ----- Verkaufstempo und Reichweite (Schritt 29) -----
  platz.appendChild(auswertungReichweiteKarteBauen(fachTempos, tempoTag));

  // ----- Saison-Auswertung (2 Monate) und Bestseller je Monat -----
  platz.appendChild(auswertungSaisonKarteBauen(saison, neueSaisonHistorie));
  platz.appendChild(auswertungBestsellerProMonatKarteBauen(monatsBestseller, jahrFuerBestseller));

  // ----- Diagramme mit Chart.js (Schritt 34) -----
  const balken = auswertungProduktBalken(produktAuswertung);
  auswertungDiagrammeKartenBauen(verlauf, produktAuswertung, kennzahlen.vorhanden,
    auswertungZeitraumName(auswertungArt, zeitraum.von, zeitraum.bis)).forEach((karte) => platz.appendChild(karte));
  auswertungDiagrammeZeichnen(verlauf, balken);

  // ----- Warnungen (Mindestbestand und MHD) -----
  platz.appendChild(warnungsKarteBauen("Warnungen: Mindestbestand und MHD", meldungen, ""));
}
