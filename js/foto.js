// Fotos: aus der Galerie wählen, verkleinern und als kleines JPEG speichern.
// So bleibt der Speicher klein (Spezifikation: ca. 400 Pixel Kantenlänge, JPEG-Qualität 0,8).

const FOTO_MAX_KANTE = 400;
const FOTO_QUALITAET = 0.8;

// Lädt die gewählte Bilddatei. Die Drehung aus dem Foto (Hoch- oder Querformat) wird dabei beachtet.
async function fotoBildLaden(datei) {
  if (window.createImageBitmap) {
    try {
      return await createImageBitmap(datei, { imageOrientation: "from-image" });
    } catch (fehler) {
      // weiter mit dem Ersatzweg unten
    }
  }
  return await new Promise((fertig, schiefgegangen) => {
    const url = URL.createObjectURL(datei);
    const bild = new Image();
    bild.onload = () => { URL.revokeObjectURL(url); fertig(bild); };
    bild.onerror = () => { URL.revokeObjectURL(url); schiefgegangen(new Error("lesen")); };
    bild.src = url;
  });
}

// Macht aus einer Bilddatei ein kleines JPEG (Blob). Wirft einen Fehler mit deutschem Text, wenn es nicht klappt.
async function fotoVerkleinern(datei) {
  if (!datei || !datei.type || !datei.type.startsWith("image/")) {
    throw new Error("Das ist keine Bilddatei.");
  }
  let bild;
  try {
    bild = await fotoBildLaden(datei);
  } catch (fehler) {
    throw new Error("Dieses Bild konnte nicht gelesen werden. Nimm am besten ein normales Foto (JPG oder PNG).");
  }

  const faktor = Math.min(1, FOTO_MAX_KANTE / Math.max(bild.width, bild.height));
  const breite = Math.max(1, Math.round(bild.width * faktor));
  const hoehe = Math.max(1, Math.round(bild.height * faktor));

  const leinwand = document.createElement("canvas");
  leinwand.width = breite;
  leinwand.height = hoehe;
  const stift = leinwand.getContext("2d");
  stift.fillStyle = "#ffffff";          // durchsichtige PNGs bekommen einen weißen Hintergrund
  stift.fillRect(0, 0, breite, hoehe);
  stift.drawImage(bild, 0, 0, breite, hoehe);
  if (bild.close) bild.close();

  const blob = await new Promise((fertig) => leinwand.toBlob(fertig, "image/jpeg", FOTO_QUALITAET));
  if (!blob) throw new Error("Das Bild konnte nicht verkleinert werden.");
  return blob;
}

// Ein gespeichertes Foto (Blob) braucht eine Adresse, damit man es anzeigen kann.
// Wir merken uns alle Adressen, damit wir sie wieder freigeben können (spart Speicher).
const fotoAdressen = [];

function fotoAdresse(blob) {
  const adresse = URL.createObjectURL(blob);
  fotoAdressen.push(adresse);
  return adresse;
}

function fotoAdresseFreigeben(adresse) {
  const stelle = fotoAdressen.indexOf(adresse);
  if (stelle >= 0) fotoAdressen.splice(stelle, 1);
  URL.revokeObjectURL(adresse);
}

function fotoAdressenAlleFreigeben() {
  while (fotoAdressen.length > 0) URL.revokeObjectURL(fotoAdressen.pop());
}

// Kleines Bildfeld für Listen: das Foto oder ein Bonbon-Symbol.
function fotoBox(blob) {
  const box = elementBauen("div", "kartenbild");
  if (blob) {
    const bild = elementBauen("img");
    bild.src = fotoAdresse(blob);
    bild.alt = "";
    box.appendChild(bild);
  } else {
    box.textContent = "🍬";
    box.setAttribute("aria-hidden", "true");
  }
  return box;
}
