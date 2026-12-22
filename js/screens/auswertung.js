// Auswertungen: Umsatz, Wareneinsatz, Rohgewinn, Marge, Schwundkosten und Gewinn nach Schwund
// nach Woche, Monat und Jahr mit Vergleich zur Vorperiode und zum Vorjahr
// (Schritt 27, Spezifikation 9.1 bis 9.3). Dazu die Warnungen zu Mindestbestand und MHD.

let auswertungZeichenNr = 0;
let auswertungArt = "woche";
let auswertungTag = null;     // Tag im gewählten Zeitraum; null = heute
let auswertungHeatmapArt = "woche";   // Spalten der Heatmap: "woche" oder "monat"
let auswertungDiagramme = [];         // laufende Chart.js-Diagramme (für destroy beim Neuzeichnen)

const AUSWERTUNG_MONATE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember"
];

bildschirmRegistrieren("auswertung", {
  titel: "Auswertungen",
  bereich: "mehr",
  zeichnen: function (platz) {
    auswertungArt = "woche";
    auswertungTag = null;
    auswertungHeatmapArt = "woche";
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

// Eine Rangfolge (Bestseller) als nummerierte Liste mit Name und Wert.
function auswertungRangfolgeBauen(titel, liste, wertText) {
  const block = elementBauen("div", "auswertung-vergleich");
  block.appendChild(elementBauen("h3", "auswertung-vergleich-titel", titel));
  const ol = elementBauen("ol", "rangliste");
  liste.forEach((w, index) => {
    const eintrag = elementBauen("li", "rang-eintrag");
    eintrag.appendChild(elementBauen("span", "rang-nr", String(index + 1)));
    eintrag.appendChild(elementBauen("span", "rang-name", w.name));
    eintrag.appendChild(elementBauen("span", "rang-wert", wertText(w)));
    ol.appendChild(eintrag);
  });
  block.appendChild(ol);
  return block;
}

// Karte "ABC-Analyse" für den gewählten Zeitraum (Schritt 30, Spezifikation 9.4).
// abc ist das Ergebnis von abcAnalyse.
function auswertungAbcKarteBauen(abc, vorhanden) {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "ABC-Analyse"));
  if (!vorhanden || abc.produkte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", vorhanden
      ? "Noch keine Produkte angelegt."
      : "Für diesen Zeitraum gibt es keine abgeschlossenen Besuche."));
    return karte;
  }
  karte.appendChild(elementBauen("p", "klein",
    "Produkte nach Rohgewinn sortiert. Der kumulierte Anteil zeigt, wie viel vom Gesamtgewinn bis zu diesem " +
    "Produkt zusammenkommt. A bis " + abc.grenzeA + " %, B bis " + abc.grenzeB + " %, C = Rest. " +
    "Die Grenzen stellst du unter „Mehr“ → „Einstellungen“ ein."));
  if (abc.gesamtGewinn <= 0) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Kein positiver Rohgewinn in diesem Zeitraum. Die ABC-Analyse ist deshalb nicht berechenbar."));
    return karte;
  }

  const anzahl = { A: 0, B: 0, C: 0 };
  abc.produkte.forEach((p) => { anzahl[p.klasse] += 1; });
  karte.appendChild(elementBauen("p", "klein",
    "Gesamtgewinn (nur positive Rohgewinne): " + euroText(abc.gesamtGewinn) + " · A: " + anzahl.A +
    " · B: " + anzahl.B + " · C: " + anzahl.C));

  const liste = elementBauen("ol", "abc-liste");
  abc.produkte.forEach((p, index) => {
    const eintrag = elementBauen("li", "abc-eintrag");
    eintrag.appendChild(elementBauen("span", "rang-nr", String(index + 1)));
    const mitte = elementBauen("div", "abc-mitte");
    mitte.appendChild(elementBauen("div", "abc-name", p.name));
    mitte.appendChild(elementBauen("div", "klein",
      "Rohgewinn " + euroText(p.rohgewinn) + " · kumuliert " + prozentText(p.anteil)));
    eintrag.appendChild(mitte);
    eintrag.appendChild(elementBauen("span", "abc-klasse abc-" + p.klasse.toLowerCase(), p.klasse));
    liste.appendChild(eintrag);
  });
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein", "Produkte mit Rohgewinn 0 oder Verlust zählen als C."));
  return karte;
}

// Karte "Saison-Auswertung" (Schritt 33, Spezifikation 9.6). saison ist das Ergebnis von saisonAnalyse.
function auswertungSaisonKarteBauen(saison) {
  const karte = elementBauen("section", "karte saison-karte");
  karte.appendChild(elementBauen("h2", "", "Saison-Auswertung"));
  karte.appendChild(elementBauen("p", "klein",
    "Verkauf pro Monat je Produkt in den letzten 12 Monaten. Index = Verkauf dieses Monats geteilt durch den " +
    "Jahresdurchschnitt pro Monat. Über 1 heißt: mehr als üblich. Unter 1 heißt: weniger als üblich. " +
    "Sinnvoll erst ab 12 Monaten Daten."));
  if (!saison.produkte || saison.produkte.length === 0) {
    karte.appendChild(elementBauen("p", "hinweis", "Noch keine Verkaufsdaten für die Saison-Auswertung."));
    return karte;
  }
  if (!saison.genugDaten) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Für die Saison-Auswertung sind mindestens 12 Monate Daten nötig. Für keines deiner Produkte liegen so " +
      "viele Daten vor. Deshalb gibt es noch keinen Index."));
  }
  saison.produkte.forEach((p) => {
    const block = elementBauen("div", "saison-produkt");
    block.appendChild(elementBauen("h3", "saison-name", p.name));
    if (!p.genugDaten) {
      block.appendChild(elementBauen("p", "klein",
        "Erst " + p.datentage + (p.datentage === 1 ? " Tag" : " Tage") + " Daten. Für die Saison-Auswertung fehlen noch " +
        p.fehlendeTage + (p.fehlendeTage === 1 ? " Tag" : " Tage") + " (mindestens 12 Monate)."));
    } else {
      block.appendChild(elementBauen("p", "klein",
        "Jahresdurchschnitt pro Monat: " + stueckFeinText(p.durchschnittProMonat) +
        " · Verkauf der letzten 12 Monate: " + stueckFeinText(p.gesamt)));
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
  return karte;
}

// Karte "Heatmap" (Schritt 33, Spezifikation 9.6). heatmap ist das Ergebnis von heatmapErmitteln.
function auswertungHeatmapKarteBauen(heatmap) {
  const karte = elementBauen("section", "karte heatmap-karte");
  karte.appendChild(elementBauen("h2", "", "Heatmap: Verkauf nach Wochentag"));
  karte.appendChild(elementBauen("p", "klein",
    "Geschätzter Verkauf je Wochentag. Zeilen sind Wochentage, Spalten sind Kalenderwochen oder Monate. " +
    "Je dunkler die Farbe, desto mehr wurde geschätzt verkauft."));

  const wahl = elementBauen("div", "auswahl-reihe");
  [["woche", "Kalenderwochen"], ["monat", "Monate"]].forEach((eintrag) => {
    const aktiv = eintrag[0] === heatmap.art;
    const knopf = elementBauen("button", "auswahl-knopf" + (aktiv ? " aktiv" : ""), eintrag[1]);
    knopf.type = "button";
    knopf.setAttribute("aria-pressed", aktiv ? "true" : "false");
    knopf.addEventListener("click", () => {
      if (aktuellerBildschirm !== "auswertung") return;
      auswertungHeatmapArt = eintrag[0];
      auswertungNeuZeichnen();
    });
    wahl.appendChild(knopf);
  });
  karte.appendChild(wahl);

  karte.appendChild(elementBauen("p", "heatmap-hinweis",
    "Wichtig: Der Verkauf wird gleichmäßig auf die Tage zwischen zwei Besuchen verteilt. Wochentagsmuster sind " +
    "deshalb nur eine Schätzung und keine echten Verkaufszahlen pro Tag."));

  if (!heatmap.spalten || heatmap.spalten.length === 0 || heatmap.gesamt === 0) {
    karte.appendChild(elementBauen("p", "hinweis",
      "Keine Verkäufe in den letzten 12 " + (heatmap.art === "woche" ? "Kalenderwochen" : "Monaten") + "."));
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
    auswertungDiagrammKarteBauen("Umsatz und Rohgewinn – letzte 12 Wochen", "diagramm-verlauf",
      "Umsatz und Rohgewinn je Kalenderwoche in den letzten 12 Wochen bis heute. Der Verkauf wird gleichmäßig auf die Tage verteilt.",
      verlauf.gesamt > 0 ? "" : "In den letzten 12 Wochen gibt es noch keine Verkäufe."),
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
      auswertungDiagramme.push(new Chart(balkenCanvas, {
        type: "bar",
        data: {
          labels: balken.map((b) => b.name),
          datasets: [{ label: "Verkaufte Stück", data: balken.map((b) => b.stueck),
            backgroundColor: dunkel ? "#6fb3ec" : "#5a97d0", borderRadius: 4 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textFarbe }, grid: { color: gitterFarbe } },
            y: { beginAtZero: true, ticks: { color: textFarbe, precision: 0 }, grid: { color: gitterFarbe } }
          }
        }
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

// Karten "Bestseller", "Ladenhüter" und "Marge pro Produkt" für den gewählten Zeitraum (Schritt 28).
function auswertungProduktKartenBauen(produktAuswertung, vorhanden) {
  const karten = [];
  const keineDaten = !vorhanden || produktAuswertung.werte.length === 0;
  const hinweis = vorhanden
    ? "Noch keine Produkte angelegt."
    : "Für diesen Zeitraum gibt es keine abgeschlossenen Besuche.";

  // ----- Bestseller: drei getrennte Rangfolgen -----
  const bestseller = elementBauen("section", "karte");
  bestseller.appendChild(elementBauen("h2", "", "Bestseller"));
  if (keineDaten) {
    bestseller.appendChild(elementBauen("p", "hinweis", hinweis));
  } else {
    bestseller.appendChild(elementBauen("p", "klein",
      "Drei Rangfolgen für diesen Zeitraum. Oben steht der jeweils beste Wert."));
    bestseller.appendChild(auswertungRangfolgeBauen("Nach Stückzahl", produktAuswertung.rangfolgeStueck, (w) => stueckText(w.stueck)));
    bestseller.appendChild(auswertungRangfolgeBauen("Nach Umsatz", produktAuswertung.rangfolgeUmsatz, (w) => euroText(w.umsatz)));
    bestseller.appendChild(auswertungRangfolgeBauen("Nach Rohgewinn", produktAuswertung.rangfolgeRohgewinn, (w) => euroText(w.rohgewinn)));
  }
  karten.push(bestseller);

  // ----- Ladenhüter -----
  const ladenhueterKarte = elementBauen("section", "karte");
  ladenhueterKarte.appendChild(elementBauen("h2", "", "Ladenhüter"));
  if (keineDaten) {
    ladenhueterKarte.appendChild(elementBauen("p", "hinweis", hinweis));
  } else if (produktAuswertung.ladenhueter.length === 0) {
    ladenhueterKarte.appendChild(elementBauen("p", "", "✅ Keine Ladenhüter gefunden."));
    ladenhueterKarte.appendChild(elementBauen("p", "klein",
      "Durchschnittsverkauf aller Produkte: " + stueckText(produktAuswertung.durchschnittStueck) + "."));
  } else {
    ladenhueterKarte.appendChild(elementBauen("p", "klein",
      "Als Ladenhüter gelten Produkte ganz unten in der Rangfolge (unterste 20 Prozent) oder mit einem " +
      "Verkauf unter der Hälfte des Durchschnitts. Durchschnittsverkauf: " +
      stueckText(produktAuswertung.durchschnittStueck) + "."));
    const liste = elementBauen("ul", "ladenhueter-liste");
    produktAuswertung.ladenhueter.forEach((w) => {
      const eintrag = elementBauen("li", "ladenhueter-eintrag");
      eintrag.appendChild(elementBauen("div", "ladenhueter-name", "„" + w.name + "“"));
      eintrag.appendChild(elementBauen("div", "klein",
        stueckText(w.stueck) + " verkauft · " + euroText(w.umsatz) + " Umsatz · " +
        euroText(w.rohgewinn) + " Rohgewinn · Marge " + (w.marge === null ? "n. v." : prozentText(w.marge))));
      let grund;
      if (w.unten && w.unterDurchschnitt) {
        grund = "Ganz unten in der Rangfolge und weniger als die Hälfte des Durchschnitts.";
      } else if (w.unten) {
        grund = "Ganz unten in der Rangfolge (unterste 20 Prozent).";
      } else {
        grund = "Verkauf unter der Hälfte des Durchschnitts.";
      }
      eintrag.appendChild(elementBauen("div", "ladenhueter-grund", grund));
      liste.appendChild(eintrag);
    });
    ladenhueterKarte.appendChild(liste);
  }
  karten.push(ladenhueterKarte);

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
  let abcGrenzen;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
    besuche = await db.besuche.toArray();
    alleZeilen = await db.besuchszeilen.toArray();
    schwundRoh = await db.schwund.toArray();
    lagerDaten = await lagerDatenLaden();
    abcGrenzen = await einstellungLesen("abc_grenzen");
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
  const abc = abcAnalyse(produktAuswertung.werte, abcGrenzen);
  // Stichtag für das Verkaufstempo: heute, wenn der Zeitraum heute enthält, sonst das Ende des Zeitraums.
  const tempoTag = (heute >= zeitraum.von && heute <= zeitraum.bis) ? heute : zeitraum.bis;
  const fachTempos = fachReichweiten(zeilen, produkte, faecher, tempoTag, 28);
  const saison = saisonAnalyse(zeilen, produkte, heute);
  const heatmap = heatmapErmitteln(zeilen, heute, auswertungHeatmapArt, 12);
  const verlauf = umsatzVerlaufErmitteln(zeilen, heute, "woche", 12);
  const naechster = nachperiodenGrenzen(auswertungArt, zeitraum.von, zeitraum.bis);
  const kannWeiter = naechster.von <= heute;
  const einheit = auswertungArt === "woche" ? "Woche" : auswertungArt === "monat" ? "Monat" : "Jahr";

  const meldungen = warnungenErmitteln(faecher, produkte, heute);
  auswertungDiagrammeEntsorgen();
  platz.textContent = "";

  // ----- Karte: Zeitraum und Kennzahlen -----
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Auswertungen"));
  karte.appendChild(elementBauen("p", "klein",
    "Umsatz, Wareneinsatz und Gewinn nach Woche, Monat und Jahr. Der Verkauf zwischen zwei Besuchen " +
    "wird gleichmäßig auf die Tage verteilt."));

  const wahl = elementBauen("div", "auswahl-reihe");
  [["woche", "Woche"], ["monat", "Monat"], ["jahr", "Jahr"]].forEach((eintrag) => {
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
  wertZeile("Rohgewinn", euroText(kennzahlen.rohgewinn));
  wertZeile("Marge", kennzahlen.marge === null ? "n. v." : prozentText(kennzahlen.marge));
  wertZeile("Schwundkosten", euroText(kennzahlen.schwundkosten));
  wertZeile("Gewinn nach Schwund", euroText(kennzahlen.gewinnNachSchwund), "auswertung-summe");
  karte.appendChild(liste);
  karte.appendChild(elementBauen("p", "klein",
    "Wareneinsatz = verkaufte Stück × Einkaufspreis. Rohgewinn = Umsatz − Wareneinsatz. " +
    "Gewinn nach Schwund = Rohgewinn − Schwundkosten. Marge = Rohgewinn geteilt durch Umsatz."));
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
    vergleichZeile("Gewinn nach Schwund", kennzahlen.gewinnNachSchwund, k.gewinnNachSchwund, block.gewinnNachSchwund, false);
    abschnitt.appendChild(listeV);
    vergleichKarte.appendChild(abschnitt);
  });
  platz.appendChild(vergleichKarte);

  // ----- Bestseller, Ladenhüter und Marge pro Produkt (Schritt 28) -----
  auswertungProduktKartenBauen(produktAuswertung, kennzahlen.vorhanden).forEach((produktKarte) => {
    platz.appendChild(produktKarte);
  });

  // ----- ABC-Analyse (Schritt 30) -----
  platz.appendChild(auswertungAbcKarteBauen(abc, kennzahlen.vorhanden));

  // ----- Verkaufstempo und Reichweite (Schritt 29) -----
  platz.appendChild(auswertungReichweiteKarteBauen(fachTempos, tempoTag));

  // ----- Saison-Auswertung und Heatmap (Schritt 33) -----
  platz.appendChild(auswertungSaisonKarteBauen(saison));
  platz.appendChild(auswertungHeatmapKarteBauen(heatmap));

  // ----- Diagramme mit Chart.js (Schritt 34) -----
  const balken = auswertungProduktBalken(produktAuswertung);
  auswertungDiagrammeKartenBauen(verlauf, produktAuswertung, kennzahlen.vorhanden,
    auswertungZeitraumName(auswertungArt, zeitraum.von, zeitraum.bis)).forEach((karte) => platz.appendChild(karte));
  auswertungDiagrammeZeichnen(verlauf, balken);

  // ----- Warnungen (Mindestbestand und MHD) -----
  platz.appendChild(warnungsKarteBauen("Warnungen: Mindestbestand und MHD", meldungen, ""));
}
