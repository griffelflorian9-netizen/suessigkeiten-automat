// Fächer-Übersicht (Planogramm): die 10 Fächer des Automaten als Raster.
// Tippen auf ein Fach öffnet "Fach bearbeiten": Produkt zuweisen und Kapazität festlegen.
// Jede Belegung wird mit Datum gemerkt (Fachbelegungs-Historie), damit spätere Auswertungen
// auch nach einem Produkttausch stimmen.

let faecherPlatz = null;
let faecherMeldung = "";
let faecherZeichenNr = 0;

bildschirmRegistrieren("faecher", {
  titel: "Fächer",
  bereich: "faecher",
  zeichnen: function (platz) {
    faecherPlatz = platz;
    faecherMeldung = "";
    faecherUebersichtZeigen();
  }
});

// ---------- Übersicht ----------
async function faecherUebersichtZeigen() {
  const platz = faecherPlatz;
  const meineNr = ++faecherZeichenNr;

  let faecher;
  let produkte;
  try {
    faecher = await db.faecher.toArray();
    produkte = await db.produkte.toArray();
  } catch (fehler) {
    platz.textContent = "";
    platz.appendChild(elementBauen("p", "hinweis", "Die Fächer konnten nicht geladen werden: " + fehler.message));
    return;
  }
  // Inzwischen anderen Bildschirm gewählt oder neu gezeichnet? Dann nichts mehr tun.
  if (meineNr !== faecherZeichenNr || aktuellerBildschirm !== "faecher") return;

  const produktNachId = {};
  produkte.forEach((p) => { produktNachId[p.id] = p; });
  faecher.sort((a, b) => a.nummer - b.nummer);

  fotoAdressenAlleFreigeben();
  platz.textContent = "";

  if (faecherMeldung) {
    const ok = elementBauen("p", "meldung-ok", faecherMeldung);
    ok.setAttribute("role", "status");
    platz.appendChild(ok);
    faecherMeldung = "";
  }

  // Kurze Zusammenfassung
  let belegt = 0;
  let knapp = 0;
  faecher.forEach((fach) => {
    const produkt = fach.produkt_id !== null ? produktNachId[fach.produkt_id] : null;
    if (produkt) {
      belegt++;
      if (fach.bestand_aktuell < produkt.mindestbestand) knapp++;
    }
  });
  platz.appendChild(elementBauen("p", "klein",
    belegt + " von " + faecher.length + " Fächern belegt · " + knapp + " unter Mindestbestand"));

  if (belegt === 0) {
    platz.appendChild(elementBauen("p", "hinweis",
      "Noch kein Fach belegt. Lege zuerst unter „Produkte“ deine Produkte an und tippe dann hier auf ein Fach."));
  }

  const raster = elementBauen("div", "faecherraster");
  faecher.forEach((fach) => {
    const produkt = fach.produkt_id !== null ? produktNachId[fach.produkt_id] : null;
    const istKnapp = !!produkt && fach.bestand_aktuell < produkt.mindestbestand;

    const karte = elementBauen("button", "fachkarte" + (produkt ? "" : " leer") + (istKnapp ? " knapp" : ""));
    karte.type = "button";
    karte.setAttribute("aria-label",
      "Fach " + fach.nummer + ": " + (produkt ? produkt.name + ", Bestand " + fach.bestand_aktuell + " von " + fach.kapazitaet : "kein Produkt"));

    const kopf = elementBauen("div", "fach-kopf");
    kopf.appendChild(elementBauen("span", "", "Fach " + fach.nummer));
    if (istKnapp) kopf.appendChild(elementBauen("span", "badge badge-rot", "knapp"));
    karte.appendChild(kopf);

    karte.appendChild(fotoBox(produkt ? produkt.foto : null));

    if (produkt) {
      karte.appendChild(elementBauen("div", "produktname", produkt.name));

      const balken = elementBauen("div", "balken");
      balken.setAttribute("role", "progressbar");
      balken.setAttribute("aria-valuemin", "0");
      balken.setAttribute("aria-valuemax", String(fach.kapazitaet));
      balken.setAttribute("aria-valuenow", String(fach.bestand_aktuell));
      const anteil = fach.kapazitaet > 0 ? Math.min(100, (fach.bestand_aktuell / fach.kapazitaet) * 100) : 0;
      const fuellung = elementBauen("div", "balken-fuellung");
      fuellung.style.width = anteil + "%";
      balken.appendChild(fuellung);
      karte.appendChild(balken);

      karte.appendChild(elementBauen("div", "fach-zahl", fach.bestand_aktuell + " von " + fach.kapazitaet + " Stück"));
      if (istKnapp) {
        karte.appendChild(elementBauen("div", "klein fach-warnung", "Mindestbestand: " + produkt.mindestbestand));
      }
    } else {
      karte.appendChild(elementBauen("div", "produktname", "Kein Produkt"));
      karte.appendChild(elementBauen("div", "klein", "Tippen zum Zuweisen"));
    }

    karte.addEventListener("click", () => faecherFormularZeigen(fach.id));
    raster.appendChild(karte);
  });
  platz.appendChild(raster);
}

// ---------- Fach bearbeiten ----------
async function faecherFormularZeigen(fachId) {
  const platz = faecherPlatz;
  const meineNr = ++faecherZeichenNr;

  let fach;
  let alleProdukte;
  let alleFaecher;
  let belegungen;
  try {
    fach = await db.faecher.get(fachId);
    alleProdukte = await db.produkte.toArray();
    alleFaecher = await db.faecher.toArray();
    belegungen = await db.fachbelegungen.where("fach_id").equals(fachId).toArray();
  } catch (fehler) {
    faecherUebersichtZeigen();
    return;
  }
  if (!fach) {
    faecherUebersichtZeigen();
    return;
  }
  if (meineNr !== faecherZeichenNr || aktuellerBildschirm !== "faecher") return;

  alleProdukte = alleProdukte.filter((p) => p.name !== "__TEST__");
  const produktNachId = {};
  alleProdukte.forEach((p) => { produktNachId[p.id] = p; });
  const aktuellesProdukt = fach.produkt_id !== null ? produktNachId[fach.produkt_id] : null;

  fotoAdressenAlleFreigeben();
  platz.textContent = "";
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Fach " + fach.nummer + " bearbeiten"));

  // ----- Produkt -----
  const auswahl = elementBauen("select", "eingabe");
  if (!aktuellesProdukt) {
    const leer = elementBauen("option", "", "– bitte wählen –");
    leer.value = "";
    auswahl.appendChild(leer);
  }
  const waehlbar = alleProdukte
    .filter((p) => p.aktiv !== false || (aktuellesProdukt && p.id === aktuellesProdukt.id))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  waehlbar.forEach((p) => {
    const option = elementBauen("option", "", p.name + (p.aktiv === false ? " (inaktiv)" : ""));
    option.value = String(p.id);
    auswahl.appendChild(option);
  });
  auswahl.value = aktuellesProdukt ? String(aktuellesProdukt.id) : "";
  const produktHilfe = waehlbar.length === 0
    ? "Es gibt noch keine Produkte. Lege sie zuerst unter „Produkte“ an."
    : "Wenn du das Produkt tauschst, merkt sich die App die Belegung mit Datum. So stimmen alte Auswertungen weiterhin.";
  karte.appendChild(feldBauen("Produkt in diesem Fach", auswahl, produktHilfe));

  const doppeltHinweis = elementBauen("p", "klein hilfe");
  doppeltHinweis.hidden = true;
  karte.appendChild(doppeltHinweis);

  // ----- Kapazität -----
  const kapazitaet = elementBauen("input", "eingabe");
  kapazitaet.type = "text";
  kapazitaet.inputMode = "numeric";
  kapazitaet.autocomplete = "off";
  kapazitaet.value = String(fach.kapazitaet);
  karte.appendChild(feldBauen("Kapazität (wie viele Stück passen höchstens hinein)", kapazitaet));

  // ----- Bestand -----
  // Den Bestand ändert normalerweise der Besuch. Von Hand eintragen kann man ihn nur, wenn das Fach
  // zum ersten Mal ein Produkt bekommt oder das Produkt getauscht wird.
  const bestandFeld = elementBauen("input", "eingabe");
  bestandFeld.type = "text";
  bestandFeld.inputMode = "numeric";
  bestandFeld.autocomplete = "off";
  bestandFeld.value = "0";
  const bestandBlock = feldBauen("Aktueller Bestand im Fach (Stück)", bestandFeld,
    "Wie viele Stück liegen jetzt im Fach? Wenn das Fach leer ist: 0.");
  karte.appendChild(bestandBlock);

  const tauschHinweis = elementBauen("p", "hinweis");
  tauschHinweis.hidden = true;
  karte.appendChild(tauschHinweis);

  const bestandAnzeige = elementBauen("p", "");
  karte.appendChild(bestandAnzeige);

  function produktGeaendert() {
    return auswahl.value !== "" && (!aktuellesProdukt || Number(auswahl.value) !== aktuellesProdukt.id);
  }

  function ansichtAktualisieren() {
    const geaendert = produktGeaendert();
    bestandBlock.hidden = !geaendert;
    bestandAnzeige.hidden = geaendert || !aktuellesProdukt;
    if (aktuellesProdukt && !geaendert) {
      bestandAnzeige.textContent = "Aktueller Bestand: " + fach.bestand_aktuell + " Stück. Den Bestand zählst du beim nächsten Besuch neu.";
    }
    // Hinweis beim Tausch
    if (geaendert && aktuellesProdukt && fach.bestand_aktuell > 0) {
      tauschHinweis.textContent =
        "Laut App liegen noch " + fach.bestand_aktuell + " Stück „" + aktuellesProdukt.name +
        "“ im Fach. Nach dem Tausch zählt die App nur noch den Bestand des neuen Produkts. " +
        "Nimm die alten Stück aus dem Fach und buche sie später im Lager wieder ein oder erfasse sie als Schwund.";
      tauschHinweis.hidden = false;
    } else {
      tauschHinweis.hidden = true;
    }
    // Hinweis, wenn dasselbe Produkt schon in einem anderen Fach steckt
    const gewaehlt = auswahl.value !== "" ? Number(auswahl.value) : null;
    const andere = gewaehlt === null ? [] : alleFaecher
      .filter((f) => f.id !== fach.id && f.produkt_id === gewaehlt)
      .map((f) => f.nummer)
      .sort((a, b) => a - b);
    if (andere.length > 0) {
      doppeltHinweis.textContent = "Dieses Produkt steckt auch in Fach " + andere.join(", ") + ". Das ist erlaubt.";
      doppeltHinweis.hidden = false;
    } else {
      doppeltHinweis.hidden = true;
    }
  }
  auswahl.addEventListener("change", () => {
    bestandFeld.value = "0";
    ansichtAktualisieren();
  });
  ansichtAktualisieren();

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

  faecherBelegungenAnzeigen(platz, belegungen, produktNachId);

  abbrechen.addEventListener("click", () => faecherUebersichtZeigen());

  speichern.addEventListener("click", async () => {
    fehler.textContent = "";

    if (auswahl.value === "") {
      fehler.textContent = "Bitte wähle ein Produkt für dieses Fach.";
      return;
    }
    const neuesProduktId = Number(auswahl.value);
    const neuesProdukt = produktNachId[neuesProduktId];
    if (!neuesProdukt) {
      fehler.textContent = "Dieses Produkt gibt es nicht mehr. Bitte wähle ein anderes.";
      return;
    }

    const kapText = kapazitaet.value.trim();
    if (!/^\d+$/.test(kapText) || Number(kapText) < 1 || Number(kapText) > 99) {
      fehler.textContent = "Die Kapazität muss eine ganze Zahl von 1 bis 99 sein.";
      return;
    }
    const neueKapazitaet = Number(kapText);

    const getauscht = produktGeaendert();
    let neuerBestand = fach.bestand_aktuell;
    if (getauscht) {
      const bestandText = bestandFeld.value.trim();
      if (!/^\d+$/.test(bestandText)) {
        fehler.textContent = "Der Bestand muss eine ganze Zahl sein (0 oder mehr).";
        return;
      }
      neuerBestand = Number(bestandText);
    }
    if (neuerBestand > neueKapazitaet) {
      fehler.textContent = getauscht
        ? "Der Bestand (" + neuerBestand + ") darf nicht größer sein als die Kapazität (" + neueKapazitaet + ")."
        : "Die Kapazität darf nicht kleiner sein als der aktuelle Bestand (" + neuerBestand + " Stück).";
      return;
    }

    // Während ein Besuch unfertig ist, darf sich die Belegung nicht ändern, sonst passen die Zahlen nicht mehr.
    if (getauscht || !aktuellesProdukt) {
      const offenerBesuch = await besuchEntwurfLaden();
      if (offenerBesuch) {
        fehler.textContent = "Es gibt einen unfertigen Besuch. Schließe oder verwirf ihn zuerst (Menü „Besuch“), bevor du das Produkt eines Fachs änderst.";
        return;
      }
    }

    if (getauscht && aktuellesProdukt && fach.bestand_aktuell > 0) {
      const weiter = confirm(
        "Fach " + fach.nummer + " enthält laut App noch " + fach.bestand_aktuell + " Stück „" + aktuellesProdukt.name +
        "“.\n\nNach dem Tausch gilt „" + neuesProdukt.name + "“ mit " + neuerBestand + " Stück.\n\nTrotzdem tauschen?"
      );
      if (!weiter) return;
    }

    // Welche Felder ändern sich? Für das Änderungsprotokoll.
    const protokollVorher = [];
    const protokollNachher = [];
    const feldVergleichen = (name, alt, neu) => {
      if (alt !== neu) { protokollVorher.push(name + ": " + alt); protokollNachher.push(name + ": " + neu); }
    };
    feldVergleichen("Produkt", aktuellesProdukt ? aktuellesProdukt.name : "kein Produkt", neuesProdukt.name);
    feldVergleichen("Kapazität", String(fach.kapazitaet), String(neueKapazitaet));
    feldVergleichen("Bestand", String(fach.bestand_aktuell), String(neuerBestand));

    speichern.disabled = true;
    try {
      const heute = heuteAlsIso();
      await db.transaction("rw", db.faecher, db.fachbelegungen, async () => {
        const offene = (await db.fachbelegungen.where("fach_id").equals(fach.id).toArray())
          .filter((b) => !b.bis_datum);

        if (getauscht || !aktuellesProdukt) {
          // Belegung ändert sich: alte abschließen, neue beginnen.
          // bis_datum = Tag, ab dem schon das neue Produkt gilt.
          let korrigiert = false;
          for (const b of offene) {
            if (b.von_datum === heute) {
              // Am selben Tag nur korrigiert: keine Belegung mit Länge null anlegen.
              await db.fachbelegungen.update(b.id, { produkt_id: neuesProduktId });
              korrigiert = true;
            } else {
              await db.fachbelegungen.update(b.id, { bis_datum: heute });
            }
          }
          if (!korrigiert) {
            await db.fachbelegungen.add({ fach_id: fach.id, produkt_id: neuesProduktId, von_datum: heute, bis_datum: null });
          }
        } else if (offene.length === 0) {
          // Sicherheitsnetz: Fach hat ein Produkt, aber noch keinen Historie-Eintrag.
          await db.fachbelegungen.add({ fach_id: fach.id, produkt_id: neuesProduktId, von_datum: heute, bis_datum: null });
        }

        await db.faecher.update(fach.id, {
          produkt_id: neuesProduktId,
          kapazitaet: neueKapazitaet,
          bestand_aktuell: neuerBestand
        });
      });
      if (protokollVorher.length > 0) {
        await protokollSchreiben("Fach", fach.id, "geändert",
          protokollVorher.join("; "), protokollNachher.join("; "), getauscht && aktuellesProdukt ? "Produktwechsel" : "");
      }
      faecherMeldung = "Fach " + fach.nummer + " wurde gespeichert. ✅";
      faecherUebersichtZeigen();
    } catch (fehlerObjekt) {
      speichern.disabled = false;
      fehler.textContent = "Speichern fehlgeschlagen: " + fehlerObjekt.message;
    }
  });
}

// Zeigt unter dem Formular, welche Produkte in diesem Fach waren (neueste zuerst).
function faecherBelegungenAnzeigen(platz, belegungen, produktNachId) {
  const karte = elementBauen("section", "karte");
  karte.appendChild(elementBauen("h2", "", "Belegungs-Historie"));
  if (belegungen.length === 0) {
    karte.appendChild(elementBauen("p", "klein", "Noch keine Einträge."));
  } else {
    belegungen.sort((a, b) => {
      if (a.von_datum !== b.von_datum) return a.von_datum < b.von_datum ? 1 : -1;
      return b.id - a.id;
    });
    const liste = elementBauen("ul", "belegungen");
    belegungen.forEach((b) => {
      const produkt = produktNachId[b.produkt_id];
      const zeile = elementBauen("li");
      zeile.appendChild(elementBauen("span", "belegung-name", produkt ? produkt.name : "(unbekanntes Produkt)"));
      zeile.appendChild(elementBauen("span", "belegung-zeit",
        datumAnzeigen(b.von_datum) + " – " + (b.bis_datum ? datumAnzeigen(b.bis_datum) : "heute")));
      liste.appendChild(zeile);
    });
    karte.appendChild(liste);
  }
  platz.appendChild(karte);
}
