// "Mehr": Liste der Bildschirme, die nicht in der unteren Menüleiste stehen.
bildschirmRegistrieren("mehr", {
  titel: "Mehr",
  bereich: "mehr",
  zeichnen: function (platz) {
    const punkte = [
      ["#lager", "📥", "Lager und Wareneingang"],
      ["#protokoll", "📋", "Besuchsprotokoll"],
      ["#auswertung", "📈", "Auswertungen"],
      ["#aenderungen", "📝", "Änderungsprotokoll"],
      ["#einstellungen", "⚙️", "Einstellungen"]
    ];
    const liste = elementBauen("div", "menueliste");
    punkte.forEach((eintrag) => {
      const link = elementBauen("a", "menuepunkt");
      link.href = eintrag[0];
      link.appendChild(elementBauen("span", "menue-symbol", eintrag[1]));
      link.appendChild(elementBauen("span", "", eintrag[2]));
      liste.appendChild(link);
    });
    platz.appendChild(liste);
  }
});
