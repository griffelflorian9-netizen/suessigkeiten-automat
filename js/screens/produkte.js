// Produkte: Liste mit Suche, Produkt anlegen und bearbeiten.
// Mit Foto aus der Galerie (Schritt 8). Mit Preishistorie (Schritt 9).

let produktePlatz = null;
let produkteSuche = "";
let produkteMeldung = "";
let produkteFuellNr = 0;

bildschirmRegistrieren("produkte", {
  titel: "Produkte",
  bereich: "produkte",
  zeichnen: function (platz) {
    produktePlatz = platz;
    produkteSuche = "";
    produkteMeldung = "";
    produkteListeZeigen();
  }
});

// ---------- Liste ----------
function produkteListeZeigen() {
  const platz = produktePlatz;
  platz.textContent = "";

  if (produkteMeldung) {
    const ok = elementBauen("p", "meldung-ok", produkteMeldung);
    ok.setAttribute("role", "status");
    platz.appendChild(ok);
    produkteMeldung = "";
  }

  const neuKnopf = elementBauen("button", "knopf knopf-gross", "+ Neues Produkt");
  neuKnopf.type = "button";
  neuKnopf.addEventListener("click", () => produkteFormularZeigen(null));
  platz.appendChild(neuKnopf);

  const suchfeld = elementBauen("input", "eingabe suchfeld");
  suchfeld.type = "search";
  suchfeld.placeholder = "Produkt suchen ...";
  suchfeld.setAttribute("aria-label", "Produkt suchen");
  suchfeld.value = produkteSuche;
  platz.appendChild(suchfeld);

  const liste = elementBauen("div", "menueliste");
  platz.appendChild(liste);

  suchfeld.addEventListener("input", () => {
    produkteSuche = suchfeld.value;
    produkteListeFuellen(liste);
  });

  produkteListeFuellen(liste);
}

async function produkteListeFuellen(liste) {
  const meineNr = ++produkteFuellNr;
  let alle;
  try {
    alle = await db.produkte.toArray();
  } catch (fehler) {
    liste.textContent = "";
    liste.appendChild(elementBauen("p", "hinweis", "Die Produkte konnten nicht geladen werden: " + fehler.message));
    return;
  }
  if (meineNr !== produkteFuellNr) return; // eine neuere Suche läuft schon

  alle = alle.filter((p) => p.name !== "__TEST__");
  const gesamt = alle.length;
  const suchtext = produkteSuche.trim().toLowerCase();
  if (suchtext) {
    alle = alle.filter((p) => p.name.toLowerCase().includes(suchtext));
  }
  // Aktive zuerst, dann nach Name sortiert
  alle.sort((a, b) => {
    if (a.aktiv !== b.aktiv) return a.aktiv ? -1 : 1;
    return a.name.localeCompare(b.name, "de");
  });

  fotoAdressenAlleFreigeben();
  liste.textContent = "";
  if (gesamt === 0) {
    liste.appendChild(elementBauen("p", "hinweis", "Noch keine Produkte. Tippe oben auf „+ Neues Produkt“."));
    return;
  }
  if (alle.length === 0) {
    liste.appendChild(elementBauen("p", "hinweis", "Kein Produkt gefunden."));
    return;
  }

  alle.forEach((produkt) => {
    const karte = elementBauen("button", "produktkarte" + (produkt.aktiv ? "" : " inaktiv"));
    karte.type = "button";

    karte.appendChild(fotoBox(produkt.foto));
    const text = elementBauen("div", "kartentext");

    const kopf = elementBauen("div", "produktname", produkt.name);
    if (!produkt.aktiv) kopf.appendChild(elementBauen("span", "badge", "inaktiv"));
    text.appendChild(kopf);

    text.appendChild(elementBauen("div", "klein",
      "Einkauf: " + euroText(produkt.einkaufspreis_aktuell) + " · Verkauf: " + euroText(produkt.verkaufspreis_aktuell)));

    let dritte = "Mindestbestand: " + produkt.mindestbestand;
    if (produkt.mhd_grob) dritte += " · MHD: " + datumAnzeigen(produkt.mhd_grob);
    text.appendChild(elementBauen("div", "klein", dritte));
    karte.appendChild(text);

    karte.addEventListener("click", () => produkteFormularZeigen(produkt.id));
    liste.appendChild(karte);
  });
}

// ---------- Formular ----------
function feldBauen(beschriftung, eingabe, hilfe) {
  const feld = elementBauen("div", "feld");
  const label = elementBauen("label", "", beschriftung);
  eingabe.id = "feld-" + Math.random().toString(36).slice(2, 8);
  label.htmlFor = eingabe.id;
  feld.appendChild(label);
  feld.appendChild(eingabe);
  if (hilfe) feld.appendChild(elementBauen("p", "klein hilfe", hilfe));
  return feld;
}

async function produkteFormularZeigen(id) {
  const platz = produktePlatz;
  let produkt = null;
  if (id !== null) {
    try {
      produkt = await db.produkte.get(id);
    } catch (fehler) {
      produkteMeldung = "";
      produkteListeZeigen();
      return;
    }
    if (!produkt) {
      produkteListeZeigen();
      return;
    }
  }

  fotoAdressenAlleFreigeben();
  platz.textContent = "";
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", produkt ? "Produkt bearbeiten" : "Neues Produkt"));

  const name = elementBauen("input", "eingabe");
  name.type = "text";
  name.maxLength = 60;
  name.autocomplete = "off";
  name.value = produkt ? produkt.name : "";
  karte.appendChild(feldBauen("Name", name));

  // ----- Foto -----
  // neuesFoto: undefined = nichts geändert, Blob = neues Foto gewählt, null = Foto entfernen
  let neuesFoto;
  let fotoArbeit = Promise.resolve();
  let vorschauAdresse = null;

  const fotoFeld = elementBauen("div", "feld");
  fotoFeld.appendChild(elementBauen("div", "feld-titel", "Foto (freiwillig)"));
  const vorschau = elementBauen("div", "foto-vorschau");
  fotoFeld.appendChild(vorschau);

  const dateiWahl = elementBauen("input");
  dateiWahl.type = "file";
  dateiWahl.accept = "image/*";
  dateiWahl.hidden = true;
  fotoFeld.appendChild(dateiWahl);

  const fotoReihe = elementBauen("div", "knopfreihe knopfreihe-eng");
  const waehlen = elementBauen("button", "knopf knopf-hell knopf-klein", "Foto aus Galerie wählen");
  waehlen.type = "button";
  const entfernen = elementBauen("button", "knopf knopf-hell knopf-klein", "Foto entfernen");
  entfernen.type = "button";
  fotoReihe.appendChild(waehlen);
  fotoReihe.appendChild(entfernen);
  fotoFeld.appendChild(fotoReihe);

  const fotoFehler = elementBauen("p", "meldung");
  fotoFehler.setAttribute("role", "alert");
  fotoFeld.appendChild(fotoFehler);
  karte.appendChild(fotoFeld);

  function aktuellesFoto() {
    if (neuesFoto !== undefined) return neuesFoto;
    return produkt ? produkt.foto : null;
  }

  function vorschauZeichnen() {
    if (vorschauAdresse) {
      fotoAdresseFreigeben(vorschauAdresse);
      vorschauAdresse = null;
    }
    vorschau.textContent = "";
    const foto = aktuellesFoto();
    if (foto) {
      vorschauAdresse = fotoAdresse(foto);
      const bild = elementBauen("img");
      bild.src = vorschauAdresse;
      bild.alt = "Vorschau des Produktfotos";
      vorschau.appendChild(bild);
    } else {
      vorschau.textContent = "🍬";
    }
    entfernen.hidden = !foto;
    waehlen.textContent = foto ? "Anderes Foto wählen" : "Foto aus Galerie wählen";
  }

  waehlen.addEventListener("click", () => dateiWahl.click());
  entfernen.addEventListener("click", () => {
    neuesFoto = null;
    fotoFehler.textContent = "";
    vorschauZeichnen();
  });
  dateiWahl.addEventListener("change", () => {
    const datei = dateiWahl.files && dateiWahl.files[0];
    if (!datei) return;
    fotoFehler.textContent = "";
    fotoArbeit = (async () => {
      try {
        neuesFoto = await fotoVerkleinern(datei);
        vorschauZeichnen();
      } catch (fehlerObjekt) {
        fotoFehler.textContent = fehlerObjekt.message;
      }
      dateiWahl.value = "";   // damit man dasselbe Bild später noch einmal wählen kann
    })();
  });
  vorschauZeichnen();

  const einkauf = elementBauen("input", "eingabe");
  einkauf.type = "text";
  einkauf.inputMode = "decimal";
  einkauf.autocomplete = "off";
  einkauf.placeholder = "z. B. 0,45";
  einkauf.value = produkt ? String(produkt.einkaufspreis_aktuell).replace(".", ",") : "";
  karte.appendChild(feldBauen("Einkaufspreis pro Stück (€)", einkauf, "Wenn du eine Packung kaufst: Packungspreis geteilt durch die Stückzahl."));

  const verkauf = elementBauen("input", "eingabe");
  verkauf.type = "text";
  verkauf.inputMode = "decimal";
  verkauf.autocomplete = "off";
  verkauf.placeholder = "z. B. 1,00";
  verkauf.value = produkt ? String(produkt.verkaufspreis_aktuell).replace(".", ",") : "";
  karte.appendChild(feldBauen("Verkaufspreis im Automaten (€)", verkauf));

  // Datum für eine Preisänderung: erscheint nur beim Bearbeiten, sobald ein Preis geändert wurde.
  const abDatum = elementBauen("input", "eingabe");
  abDatum.type = "date";
  abDatum.value = heuteAlsIso();
  abDatum.max = heuteAlsIso();
  const abFeld = feldBauen("Neuer Preis gilt ab", abDatum,
    "Du hast einen Preis geändert. Ab welchem Tag gilt der neue Preis? Normalerweise ist das heute.");
  abFeld.hidden = true;
  karte.appendChild(abFeld);

  function preisAenderungPruefen() {
    if (!produkt) return;
    const e = zahlAusText(einkauf.value, 4);
    const v = zahlAusText(verkauf.value, 2);
    const geaendert =
      (e !== null && e !== produkt.einkaufspreis_aktuell) ||
      (v !== null && v !== produkt.verkaufspreis_aktuell);
    abFeld.hidden = !geaendert;
  }
  einkauf.addEventListener("input", preisAenderungPruefen);
  verkauf.addEventListener("input", preisAenderungPruefen);

  const mindest = elementBauen("input", "eingabe");
  mindest.type = "text";
  mindest.inputMode = "numeric";
  mindest.autocomplete = "off";
  mindest.value = produkt ? String(produkt.mindestbestand) : "3";
  karte.appendChild(feldBauen("Mindestbestand (Stück im Fach)", mindest, "Darunter warnt dich die App später, dass du auffüllen solltest."));

  const mhd = elementBauen("input", "eingabe");
  mhd.type = "date";
  mhd.value = produkt && produkt.mhd_grob ? produkt.mhd_grob : "";
  karte.appendChild(feldBauen("Mindesthaltbarkeit, grob (freiwillig)", mhd, "Das früheste Datum, das auf deinen Packungen steht."));

  let aktiv = null;
  if (produkt) {
    const zeile = elementBauen("label", "checkzeile");
    aktiv = elementBauen("input");
    aktiv.type = "checkbox";
    aktiv.checked = produkt.aktiv !== false;
    zeile.appendChild(aktiv);
    zeile.appendChild(elementBauen("span", "", " Produkt ist aktiv"));
    karte.appendChild(zeile);
    karte.appendChild(elementBauen("p", "klein hilfe", "Produkte werden nie gelöscht, damit alte Auswertungen stimmen. Nimm das Häkchen heraus, wenn du es nicht mehr verkaufst."));
  }

  const fehler = elementBauen("p", "meldung");
  fehler.setAttribute("role", "alert");
  karte.appendChild(fehler);

  const reihe = elementBauen("div", "knopfreihe");
  const speichern = elementBauen("button", "knopf", "Speichern");
  speichern.type = "button";
  const abbrechen = elementBauen("button", "knopf knopf-hell", "Abbrechen");
  abbrechen.type = "button";
  reihe.appendChild(speichern);
  reihe.appendChild(abbrechen);
  karte.appendChild(reihe);
  platz.appendChild(karte);
  if (produkt) produkteHistorieAnzeigen(platz, produkt.id);

  abbrechen.addEventListener("click", () => produkteListeZeigen());

  speichern.addEventListener("click", async () => {
    fehler.textContent = "";
    await fotoArbeit;   // falls ein Foto gerade noch verkleinert wird
    const pruefung = await produkteEingabePruefen(produkt, name, einkauf, verkauf, mindest, mhd, abDatum);
    if (pruefung.fehler) {
      fehler.textContent = pruefung.fehler;
      return;
    }
    const werte = pruefung.werte;
    if (neuesFoto !== undefined) werte.foto = neuesFoto;

    if (werte.verkaufspreis_aktuell < werte.einkaufspreis_aktuell) {
      const weiter = confirm(
        "Der Verkaufspreis (" + euroText(werte.verkaufspreis_aktuell) + ") liegt unter dem Einkaufspreis (" +
        euroText(werte.einkaufspreis_aktuell) + "). Du machst pro Stück Verlust.\n\nTrotzdem speichern?"
      );
      if (!weiter) return;
    }

    speichern.disabled = true;
    let neueProduktId = null;
    let protokollAlt = null;
    let protokollNeu = null;
    let protokollGrund = "";
    try {
      if (produkt) {
        werte.aktiv = aktiv.checked;
        // Welche Felder haben sich geändert? Nur die geänderten kommen ins Änderungsprotokoll.
        const vorher = [];
        const nachher = [];
        const feldVergleichen = (name, alt, neu) => {
          if (alt !== neu) { vorher.push(name + ": " + alt); nachher.push(name + ": " + neu); }
        };
        feldVergleichen("Name", produkt.name, werte.name);
        feldVergleichen("Einkaufspreis", euroText(produkt.einkaufspreis_aktuell), euroText(werte.einkaufspreis_aktuell));
        feldVergleichen("Verkaufspreis", euroText(produkt.verkaufspreis_aktuell), euroText(werte.verkaufspreis_aktuell));
        feldVergleichen("Mindestbestand", String(produkt.mindestbestand), String(werte.mindestbestand));
        feldVergleichen("MHD", produkt.mhd_grob ? datumAnzeigen(produkt.mhd_grob) : "–",
          werte.mhd_grob ? datumAnzeigen(werte.mhd_grob) : "–");
        feldVergleichen("aktiv", produkt.aktiv !== false ? "ja" : "nein", werte.aktiv ? "ja" : "nein");
        if (neuesFoto !== undefined) {
          feldVergleichen("Foto", produkt.foto ? "vorhanden" : "keins", werte.foto ? "vorhanden" : "keins");
        }
        // Produkt und Preishistorie werden zusammen gespeichert (ganz oder gar nicht).
        await db.transaction("rw", db.produkte, db.preishistorie, async () => {
          await db.produkte.update(produkt.id, werte);
          for (const aenderung of pruefung.preisAenderungen) {
            await preisEintragen(produkt.id, aenderung.art, aenderung.preis, pruefung.gueltigAb);
          }
        });
        if (vorher.length > 0) {
          protokollAlt = vorher.join("; ");
          protokollNeu = nachher.join("; ");
          protokollGrund = pruefung.preisAenderungen.length > 0
            ? "Preisänderung, gültig ab " + datumAnzeigen(pruefung.gueltigAb)
            : "";
        }
      } else {
        werte.aktiv = true;
        if (werte.foto === undefined) werte.foto = null;
        const heute = heuteAlsIso();
        await db.transaction("rw", db.produkte, db.preishistorie, async () => {
          neueProduktId = await db.produkte.add(werte);
          await db.preishistorie.bulkAdd([
            { produkt_id: neueProduktId, art: "Einkauf", preis: werte.einkaufspreis_aktuell, gueltig_ab: heute },
            { produkt_id: neueProduktId, art: "Verkauf", preis: werte.verkaufspreis_aktuell, gueltig_ab: heute }
          ]);
        });
        protokollNeu = "Name: " + werte.name +
          "; Einkaufspreis: " + euroText(werte.einkaufspreis_aktuell) +
          "; Verkaufspreis: " + euroText(werte.verkaufspreis_aktuell) +
          "; Mindestbestand: " + werte.mindestbestand +
          "; MHD: " + (werte.mhd_grob ? datumAnzeigen(werte.mhd_grob) : "–") + "; aktiv: ja";
      }
      if (produkt && protokollNeu !== null) {
        await protokollSchreiben("Produkt", produkt.id, "geändert", protokollAlt, protokollNeu, protokollGrund);
      } else if (!produkt && neueProduktId !== null) {
        await protokollSchreiben("Produkt", neueProduktId, "neu", null, protokollNeu, "");
      }
      produkteMeldung = "„" + werte.name + "“ wurde gespeichert. ✅";
      produkteListeZeigen();
    } catch (fehlerObjekt) {
      speichern.disabled = false;
      fehler.textContent = "Speichern fehlgeschlagen: " + fehlerObjekt.message;
    }
  });
}

// Prüft die Eingaben. Gibt entweder { fehler: "Text" } oder { werte: {...} } zurück.
async function produkteEingabePruefen(produkt, name, einkauf, verkauf, mindest, mhd, abDatum) {
  const nameText = name.value.trim().replace(/\s+/g, " ");
  if (nameText === "") return { fehler: "Bitte gib einen Namen ein." };

  const alle = await db.produkte.toArray();
  const doppelt = alle.some((p) =>
    p.name !== "__TEST__" &&
    p.name.toLowerCase() === nameText.toLowerCase() &&
    (!produkt || p.id !== produkt.id)
  );
  if (doppelt) return { fehler: "Ein Produkt mit diesem Namen gibt es schon." };

  const einkaufsPreis = zahlAusText(einkauf.value, 4);
  if (einkaufsPreis === null) {
    return { fehler: "Bitte gib den Einkaufspreis als Zahl ein, z. B. 0,45 (höchstens 4 Nachkommastellen)." };
  }

  const verkaufsPreis = zahlAusText(verkauf.value, 2);
  if (verkaufsPreis === null) {
    return { fehler: "Bitte gib den Verkaufspreis als Zahl ein, z. B. 1,00 (höchstens 2 Nachkommastellen)." };
  }
  if (verkaufsPreis <= 0) return { fehler: "Der Verkaufspreis muss größer als 0 sein." };

  const mindestText = mindest.value.trim();
  if (!/^\d+$/.test(mindestText) || Number(mindestText) > 999) {
    return { fehler: "Der Mindestbestand muss eine ganze Zahl von 0 bis 999 sein." };
  }

  let mhdWert = null;
  if (mhd.value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mhd.value) || isNaN(new Date(mhd.value).getTime())) {
      return { fehler: "Das Datum bei der Haltbarkeit ist ungültig." };
    }
    mhdWert = mhd.value;
  }

  // Preisänderungen (nur beim Bearbeiten): Welche Preise sind neu, und ab wann gelten sie?
  const preisAenderungen = [];
  let gueltigAb = heuteAlsIso();
  if (produkt) {
    if (einkaufsPreis !== produkt.einkaufspreis_aktuell) preisAenderungen.push({ art: "Einkauf", preis: einkaufsPreis });
    if (verkaufsPreis !== produkt.verkaufspreis_aktuell) preisAenderungen.push({ art: "Verkauf", preis: verkaufsPreis });
  }
  if (preisAenderungen.length > 0) {
    gueltigAb = abDatum.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(gueltigAb) || isNaN(new Date(gueltigAb).getTime())) {
      return { fehler: "Bitte gib an, ab welchem Tag der neue Preis gilt." };
    }
    if (gueltigAb > heuteAlsIso()) {
      return { fehler: "Das Datum für den neuen Preis darf nicht in der Zukunft liegen." };
    }
    const eintraege = await db.preishistorie.where("produkt_id").equals(produkt.id).toArray();
    const preisWort = { Einkauf: "Einkaufspreis", Verkauf: "Verkaufspreis" };
    for (const aenderung of preisAenderungen) {
      const letzter = eintraege
        .filter((e) => e.art === aenderung.art)
        .map((e) => e.gueltig_ab)
        .sort()
        .pop();
      if (letzter && gueltigAb < letzter) {
        return {
          fehler: "Der letzte " + preisWort[aenderung.art] + " gilt seit dem " + datumAnzeigen(letzter) +
            ". Das neue Datum darf nicht davor liegen."
        };
      }
    }
  }

  return {
    preisAenderungen: preisAenderungen,
    gueltigAb: gueltigAb,
    werte: {
      name: nameText,
      einkaufspreis_aktuell: einkaufsPreis,
      verkaufspreis_aktuell: verkaufsPreis,
      mindestbestand: Number(mindestText),
      mhd_grob: mhdWert
    }
  };
}

// Zeigt unter dem Formular alle bisherigen Preise mit Datum (neueste zuerst).
async function produkteHistorieAnzeigen(platz, produktId) {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Preishistorie"));
  let eintraege = [];
  try {
    eintraege = await db.preishistorie.where("produkt_id").equals(produktId).toArray();
  } catch (fehler) {
    karte.appendChild(elementBauen("p", "hinweis", "Die Preishistorie konnte nicht geladen werden: " + fehler.message));
  }
  eintraege.sort((a, b) => {
    if (a.gueltig_ab !== b.gueltig_ab) return a.gueltig_ab < b.gueltig_ab ? 1 : -1;
    return b.id - a.id;
  });
  if (eintraege.length === 0) {
    karte.appendChild(elementBauen("p", "klein", "Noch keine Einträge."));
  } else {
    const liste = elementBauen("ul", "historie");
    eintraege.forEach((e) => {
      const zeile = elementBauen("li");
      zeile.appendChild(elementBauen("span", "historie-datum", "ab " + datumAnzeigen(e.gueltig_ab)));
      zeile.appendChild(elementBauen("span", "historie-art", e.art));
      zeile.appendChild(elementBauen("span", "historie-preis", euroText(e.preis)));
      liste.appendChild(zeile);
    });
    karte.appendChild(liste);
  }
  if (platz.isConnected) platz.appendChild(karte);
}
