# Prompt für Claude Code: Idle-Stadtbauspiel Kronenerbe

## Auftrag und Arbeitsweise

Du baust mir ein entspanntes Idle-Stadtbauspiel mit Kämpfen und Dynastien als Web-App, die ich auf meinem Android-Handy spiele. Dieses Dokument ist die vollständige Vorgabe. Arbeitstitel des Spiels: Kronenerbe.

So gehst du vor:

1. Speichere dieses Dokument zuerst unverändert als `docs/DESIGN.md` im Repository. Lege eine kurze `CLAUDE.md` an, die auf `docs/DESIGN.md` verweist und die Arbeitsregeln aus diesem Abschnitt enthält.
2. Baue das Spiel in den Etappen aus dem Abschnitt „Etappen“, in dieser Reihenfolge. Beginne mit Etappe 1.
3. Jede Etappe endet spielbar: Tests laufen durch, der Build klappt, und das Spiel ist auf GitHub Pages veröffentlicht oder bereit dafür.
4. Nach jeder Etappe nennst du mir die Adresse des Spiels und drei bis fünf Dinge, die ich ausprobieren soll. Danach wartest du, bis ich „weiter“ sage.

Regeln für die Zusammenarbeit:

- Ich nutze Claude Code auf dem Handy und teste auf dem Handy. Schreib mir kurz und in einfachem Deutsch, ohne Fachbegriffe.
- Wenn ich auf GitHub etwas tun muss, damit deine Änderungen live gehen (zum Beispiel einen Pull Request zusammenführen oder GitHub Pages einschalten), erklär mir jeden Schritt so, dass ich ihn am Handy machen kann.
- Was dieses Dokument nicht festlegt, entscheidest du selbst. Trag jede solche Entscheidung in `docs/DESIGN.md` unter „Entscheidungen“ ein, mit einem Satz Begründung.
- Neue Funktionen oder größere Abweichungen nur nach Rückfrage. Ideen sammelst du als Liste in `docs/IDEEN.md`.
- Der Hauptzweig bleibt immer spielbar. Spielstände müssen jedes Update überleben.

## Die Spielidee in Kürze

Kronenerbe ist ein Stadtbauspiel im isometrischen Pixel-Look, das von allein weiterläuft, bei dem aktives Spielen aber deutlich mehr bringt. Es ist ein Spiel zum Abschalten: Ich schaue mehrmals am Tag kurz rein, sehe jedes Mal Fortschritt und kann mich bei Lust auch länger reinknien.

- **Kern:** Ich baue eine mittelalterliche Stadt mit etwas Fantasy auf einer schwebenden Insel, erweitere mein Land und wehre ab und zu Gegner ab, damit es spannend bleibt.
- **Nebenbei:** Gebäude produzieren weiter, auch wenn das Spiel geschlossen ist. Beim nächsten Öffnen wird nachgerechnet, was inzwischen passiert wäre.
- **Aktiv:** Ich plane die Stadt so, dass Gebäude sich gegenseitig stärken, greife mit Fähigkeiten in Kämpfe ein und treffe Entscheidungen bei Ereignissen.
- **Viele Spielweisen:** Vier Spielwege (Baumeister, Feldherr, Händler, Magier) lösen dieselben Aufgaben auf eigene Art.
- **Roguelike:** Ein Run ist eine Dynastie und dauert ein paar Tage. Fällt die Burg, endet die Dynastie. Ihr Ruhm schaltet dauerhafte Boni für die nächste frei.
- **Viele Upgrades:** Gebäudestufen, Forschung, Truppen, Helden, Segen und ein Vermächtnis über alle Runs hinweg.

## Ziele, Nicht-Ziele und Anti-Ziele

Das Spiel muss entspannt bleiben und trotzdem für Wochen genug zum Freischalten bieten.

**Ziele**

- Entspannt: kein Zeitdruck und keine Strafe für Abwesenheit.
- Aktives Spielen lohnt sich: Wer aktiv spielt, kommt etwa zwei- bis dreimal so schnell voran wie rein nebenbei.
- Viele Upgrades und echte Entscheidungen, auch nach Wochen gibt es Neues.
- Jeder Run spielt sich anders, durch Erben, Karte, Gegner, Segen und Spielweg.
- Läuft flüssig und akkuschonend auf einem Mittelklasse-Android-Handy und ist im Hochformat mit einer Hand bedienbar.

**Nicht-Ziele**

- Kein Mehrspieler und keine Ranglisten.
- Keine Konten, kein Server und kein Abgleich zwischen Geräten. Jedes Gerät hat seinen eigenen Spielstand, übertragbar per Sicherungscode.
- Keine Werbung, keine Käufe, keine Premiumwährung.
- Keine Push-Benachrichtigungen.

**Anti-Ziele** (daran wäre das Spiel gescheitert, auch wenn es technisch läuft)

- Ich verliere etwas, während ich weg bin. Es gibt keine Angriffe, keinen Verfall und kein Verderben, solange das Spiel zu ist.
- Wartezeiten, die nur bremsen, ohne dass ich etwas entscheiden kann.
- Überladene Bildschirme. Neue Systeme werden nach und nach freigeschaltet und beim ersten Mal kurz erklärt.
- Ein uneinheitlicher Grafikstil durch gemischte Grafikpakete.
- Ein Update löscht oder beschädigt meinen Spielstand.

## Technik und Plattform

Das Spiel ist eine installierbare Web-App (PWA) in TypeScript mit Vite, veröffentlicht über GitHub Pages, ohne Server und ohne Konten.

- **Darstellung:** Empfohlen ist PixiJS (WebGL) für Karte, Kampf und Animationen, mit pixelgenauer Skalierung ohne Weichzeichnen. Menüs und Texte liegen als HTML/CSS darüber.
- **Bildschirm und Bedienung:** Hochformat zuerst, Querformat und PC-Browser müssen auch funktionieren. Tippen wählt aus, Ziehen verschiebt die Karte, zwei Finger zoomen. Das gewählte Feld wird hervorgehoben, gebaut wird erst nach Bestätigen. Tippflächen sind mindestens 44 px groß.
- **Aufbau:** Die Spiellogik ist eine reine Simulation ohne Darstellung, mit festem Takt und Zufall aus einem Seed pro Run. Offline-Fortschritt, Tests und Balancing-Simulation nutzen genau diese Logik.
- **Inhalte als Daten:** Gebäude, Einheiten, Gegner, Helden, Segen, Ereignisse und Forschung stehen in Datendateien. Neue Inhalte kommen ohne Umbau dazu.
- **Speichern:** automatisch alle 30 Sekunden, beim Wechsel in den Hintergrund und nach wichtigen Aktionen, in IndexedDB. Der Spielstand hat eine Versionsnummer, ältere Stände werden per Migration übernommen.
- **Sicherungscode:** Export und Import des gesamten Spielstands als kopierbarer Text, mit Vermächtnis, Chronik und Sammlungen. Vor jedem Import wird der alte Stand automatisch gesichert.
- **Offline-Fortschritt:** Beim Öffnen wird die vergangene Zeit nachgerechnet, höchstens 24 Stunden (über das Vermächtnis ausbaubar). Die Berechnung läuft in großen Schritten statt Sekunde für Sekunde. Ein Fenster „Während du weg warst“ fasst zusammen. Zurückgestellte Uhren führen zu keinem Fehler.
- **Offline passiert nur Gutes:** Produktion und Ausbildung laufen weiter. Kämpfe, Verluste und Ereignisse mit Nachteilen gibt es offline nicht. Fehlen offline Rohstoffe, ruht nur die betroffene Produktion. Zufriedenheit und Einwohner sinken offline nie.
- **Akku:** Die Darstellung pausiert im Hintergrund. Ohne Eingabe läuft sie mit gedrosselter Bildrate.
- **PWA:** Manifest, ein Pixel-Icon und ein Service Worker, damit das Spiel offline startet und sich auf Android installieren lässt.
- **Veröffentlichen:** Ein GitHub-Actions-Workflow veröffentlicht bei jedem Push auf den Hauptzweig auf GitHub Pages, mit dem zum Repository passenden Basis-Pfad. Mit GitHub Free gibt es Pages nur für öffentliche Repositories ([GitHub Docs](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)). Pages muss einmal in den Einstellungen eingeschaltet werden: erkläre mir das Schritt für Schritt.
- **Sprache:** Alle Spieltexte auf Deutsch, gesammelt in einer Datei. Code und Bezeichner dürfen englisch sein.
- **Ton:** Soundeffekte und ruhige Hintergrundmusik, im Code mit WebAudio erzeugt, getrennt abschaltbar. Ton startet erst nach der ersten Berührung.
- **Schriften:** Nur Schriften mit freier Lizenz (zum Beispiel OFL), lokal eingebunden, damit alles offline funktioniert.
- **Tests:** Unit-Tests für Wirtschaft, Offline-Berechnung, Kämpfe, Speichern und Migration. Dazu ein Skript, das einen Run im Zeitraffer durchspielt und die wichtigsten Kurven ausgibt.

## Grafikstil

Isometrische Pixel-Art, komplett im Code erzeugt, mit sehr viel Vegetation und kleinen Animationen: Die Welt soll lebendig wirken.

- **Perspektive:** isometrisch im Verhältnis 2:1, Grundkachel 32 × 16 Pixel, gezeigt mit ganzzahliger Vergrößerung und mehreren Zoomstufen.
- **Herstellung:** Alle Grafiken entstehen im Code als Pixel-Sprites aus Formen, Pixelrastern und Paletten und werden beim Start in Texturen gerechnet. Keine fremden Grafikpakete, keine KI-Bilder.
- **Farben und Licht:** eine feste Palette mit 32 bis 48 Farben. Jedes Objekt hat drei Helligkeitsstufen. Alle Objekte haben eine dunkle Umrandung von 1 Pixel (#2A1F17). Das Licht kommt von oben rechts, rechte Seiten sind heller als linke.
- **Welt:** Die Karte ist eine schwebende Insel mit sichtbaren Erdseiten aus Erde, Steinen und überhängendem Gras. Flüsse enden als Wasserfall an der Kante. Neues Land lässt die Insel wachsen.
- **Vegetation:** Laub-, Nadel-, Birken- und Herbstbäume, Büsche, Beerensträucher, Blumen in mehreren Farben, Grasbüschel, Schilf, Seerosen, Pilze und Steine. Alles ist natürlich gruppiert, mit Wäldchen und Lichtungen.
- **Landschaften:** Jede hat eigene Pflanzen. Wüste: Kakteen, Palmen, trockenes Gras, Dünen. Schnee: verschneite Tannen, Eis, Schneeverwehungen. Sumpf: knorrige Bäume, Schilf, Nebelschwaden.
- **Gebäude:** Fachwerkhäuser mit Satteldach aus Ziegelreihen, Fenstern, Türen und Schornsteinen. Die Burg aus Mauerwerk hat Zinnen, Tor, Banner und einen Turm mit Fahne. Jede Gebäudestufe sieht sichtbar anders aus.
- **Animationen:** Bäume wiegen sich, Wasser glitzert, der Wasserfall sprüht, Rauch steigt auf, Feuer flackert, Fahnen wehen, kleine Bürger laufen über die Wege, Felder wachsen sichtbar. Im Kampf laufen und schlagen Einheiten, Pfeile fliegen, Treffer blitzen kurz auf.
- **Tageszeit und Wetter:** Nachts ist die Welt bläulich getönt und Fenster leuchten. Regen, Nebel und Schnee kommen als Partikel und Farbschleier.
- **Menüs:** Rahmen im Pixel-Stil aus Holz und Pergament, Überschriften in Pixel-Schrift, Fließtext in gut lesbarer Schrift, Symbole im Pixel-Stil. Große Zahlen werden abgekürzt (1,2 Tsd., 3,4 Mio.).
- **Mindestmaß an Detail:** eine Insel aus 8 × 8 Feldern mit Burg samt Turm, drei Fachwerkhäusern mit Rauch, Brunnen, Weg, umzäuntem Weizenfeld, Fluss mit Seerosen und Wasserfall, gemischtem Wald mit Blumen sowie einem Gegnerlager mit gestreiften Zelten, Banner und Lagerfeuer. So sah meine Vorschau aus, und so reich soll das Spiel mindestens wirken.

## Stadt und Wirtschaft

Die Wirtschaft ist der ruhige Kern: Gebäude produzieren Rohstoffe, Produktionsketten machen daraus Wertvolleres, und zufriedene Bürger arbeiten besser.

- **Karte:** Jeder Run erzeugt eine neue Karte. Man startet mit 8 × 8 Feldern rund um die Burg. Bis zum Königreich wächst die Insel auf etwa 24 × 24 bis 32 × 32 Felder. Das Gelände (Wiese, Wald, Berg, Fluss, See, fruchtbarer Boden) bestimmt, was wo stehen kann, etwa der Holzfäller am Wald oder der Steinbruch am Berg.
- **Rohstoffe:** Holz, Stein, Weizen, Fisch, Mehl, Brot, Erz, Eisen, Waffen, Rüstungen und Gold. Dazu kommen Rohstoffe der Spielwege, zum Beispiel Mana für Magier.
- **Produktionsketten:** Weizen wird in der Mühle zu Mehl und in der Bäckerei zu Brot. Erz wird in der Schmelze zu Eisen und in der Schmiede zu Waffen und Rüstungen. Lager haben Obergrenzen und lassen sich ausbauen.
- **Nachbarschaftsboni:** Passende Gebäude stärken sich gegenseitig, etwa die Bäckerei neben der Mühle. Beim Platzieren zeigt eine Vorschau, welche Boni entstehen oder wegfallen.
- **Bürger:** Wohnhäuser begrenzen die Einwohnerzahl. Bürger wollen Nahrung, Wohnraum, Sicherheit und Unterhaltung. Ihre Zufriedenheit ändert die Produktion etwa zwischen 80 und 120 Prozent. Zufriedene Bürger steigen vom Bauern zum Handwerker und zum Adligen auf und schalten neue Gebäude frei.
- **Gebäudestufen:** Jedes Gebäude hat mehrere Stufen mit steigenden Kosten und sichtbar anderem Aussehen.
- **Siedlungsstufen:** Das Dorf wird zur Stadt und später zum Königreich. Jede Stufe hängt an Einwohnern und Burgstufe und schaltet neue Gebäude und Systeme frei.
- **Forschung:** ein Forschungsbaum mit den Zweigen Wirtschaft, Bauwesen, Militär, Handel und Magie. Forschung kostet Rohstoffe und Zeit und läuft auch offline weiter.
- **Land erweitern:** Angrenzende Gebiete werden in Blöcken freigeschaltet und bringen neues Gelände und Rohstoffe. Alle können Siedler schicken. Die Spielwege haben zusätzlich eigene, bessere Wege dafür (siehe „Die vier Spielwege“).
- **Berater:** Diese Helfer werden über Forschung und Vermächtnis freigeschaltet und übernehmen Routine: Gebäude nach einer Prioritätenliste aufwerten, Truppen nachbilden, Überschuss verkaufen, Aufträge annehmen. Jeder Berater ist einzeln schaltbar und arbeitet auch in der Offline-Nachrechnung.

## Kämpfe und Truppen

Kämpfe sind eine Mischung: Gegner sammeln sich an der Grenze und warten, bis ich Zeit habe. Der Kampf läuft von selbst, aber wer aktiv eingreift, gewinnt leichter und bekommt mehr Beute.

**Bedrohung**

- Gegnergruppen erscheinen in Abständen als Lager an der Grenze. Ihre Stärke wächst mit Größe und Fortschritt meines Reichs, nicht mit der Zeit.
- Solange eine Gruppe wartet, bremst sie die Produktion leicht, etwa um 10 Prozent pro Gruppe und höchstens um 30 Prozent. So kann ich sie nicht ewig ignorieren.
- Während einer Abwesenheit erscheint höchstens eine neue Gruppe, und die Bremse gilt in der Offline-Nachrechnung nicht.
- Ich starte den Kampf, wann ich will, durch Tippen auf das Lager. Angriffe ohne mein Zutun gibt es nie.
- Jeder Run hat eine Gegnerfraktion mit eigenen Einheiten und eigenem Endboss, zum Beispiel Banditen, Orks, Untote oder wilde Bestien.

**Ablauf eines Kampfs**

- Eine eigene Kampfansicht im selben Pixel-Stil zeigt ein kleines Schlachtfeld. Beide Armeen stehen in einer vorderen und einer hinteren Reihe und kämpfen nach festen Regeln von selbst.
- Ein Kampf dauert 30 bis 90 Sekunden. Es gibt doppelte Geschwindigkeit und “Sofort auflösen”.
- Aktiv greife ich mit drei bis vier Knöpfen ein: Heldenfähigkeiten und Zauber mit Abklingzeit, zum Beispiel Pfeilhagel, Schildwall, Sturmangriff oder Feuerball.
- Sieg: Beute (Rohstoffe, Gold, manchmal Artefakte oder Ausrüstung), Erfahrung für Truppen und Helden und die Wahl eines Segens.
- Niederlage: Die Gegner nehmen einen Teil der Rohstoffe mit, gefallene Truppen sind weg, und die Burg verliert ein Leben. Gebäude werden nie zerstört.
- Die Burg hat drei Leben. Sind alle weg, endet die Dynastie. Verlorene Leben kommen nur über bestimmte Segen, Wunder oder das Vermächtnis zurück.

**Truppen**

- Grundeinheiten: Schwertkämpfer, Speerträger, Bogenschützen, Reiter und Katapulte, dazu Spezialeinheiten der Spielwege.
- Stärken und Schwächen: Speerträger schlagen Reiter, Reiter schlagen Bogenschützen, Bogenschützen schlagen Fußtruppen, Schwertkämpfer schlagen Speerträger. Katapulte sind stark gegen große Gegner und Lager, aber schwach gegen Reiter. Jeder Gegnertyp hat eigene Schwächen.
- Normale Truppen werden als Gruppen verwaltet, zum Beispiel 40 Bogenschützen. Helden sind einzelne Figuren.
- Ausbildung: Kaserne, Schießstand, Stall und Werkstatt bilden von allein aus, auch offline, bis zur Kapazität. Das kostet Nahrung, Gold sowie Waffen und Rüstungen aus der Produktionskette.
- Aufwerten: Die Schmiede verbessert Waffen und Rüstungen in Stufen. Truppen sammeln Erfahrung und steigen vom Rekruten über den Veteranen zur Elite auf. Der Forschungszweig Militär bringt weitere Boni.
- Helden: einige Helden mit Namen und Klasse, Stufen, zwei Fähigkeiten (eine davon im Kampf aktiv auslösbar) und drei Ausrüstungsplätzen. Ausrüstung kommt aus Beute und Schmiede und hat zufällige Werte. Helden sterben nicht: Nach einer Niederlage sind sie eine Weile verletzt.
- Aufstellung: Ich lege fest, wer die Mauern verteidigt, wer auf Eroberung geht und wer vorne oder hinten steht. Aufstellungen lassen sich speichern.
- Kundschafter zeigen vor dem Kampf Art und Zahl der Gegner. Bessere Kundschafter zeigen auch Fähigkeiten und Boss-Eigenschaften. Bei Nebel sehen sie nichts.

## Die vier Spielwege und Herrscher

Vier Spielwege lösen dieselben Aufgaben – wachsen, Land erweitern, Gegner abwehren – jeweils auf eigene Art. Alle Wege stehen immer offen, aber wer sich auf einen konzentriert, kommt dort weiter.

| Weg | Schwerpunkt | Land erweitern | Gegner abwehren | Besondere Gebäude und Einheiten |
|---|---|---|---|---|
| Baumeister | Wirtschaft, Wunderbauten, zufriedene Bürger | Siedler gründen günstiger und schneller neue Dörfer | starke Mauern und Türme, die im Kampf mitschießen | Wunderbauten mit großen Dauereffekten, Ballisten, Mauerwachen |
| Feldherr | Armee und Helden | erobert Gebiete, indem er Banditenlager besiegt, mit Beute | große, gut ausgebildete Armee, Bosskämpfe um Beute | Elite-Ritter, Heldenhalle für mehr Helden, Kriegsschule |
| Händler | Handel und Gold | kauft Land mit Handelsgewinn | heuert Söldner an oder zahlt wartenden Gegnern Tribut, damit sie abziehen, dann ohne Beute und ohne Segen | Markt mit schwankenden Preisen, Handelsrouten mit Karawanen, Söldnerlager |
| Magier | Magie und Forschung | reinigt verfluchtes Land, das sonst niemand betreten kann und das seltene Rohstoffe hat | Zauber im Kampf wie Feuerball und Eiswand, beschworene Golems | Magierturm, Mana als Rohstoff, Zauber für die Wirtschaft wie Regen für die Ernte |

- **Meisterschaft:** Jeder Weg hat eine Meisterschaft von 0 bis 5. Sie steigt, wenn ich die Gebäude, Forschung und Methoden dieses Wegs nutze. Höhere Stufen schalten seine besonderen Gebäude und Einheiten frei. Weil Rohstoffe knapp sind, entsteht so von selbst ein Schwerpunkt.
- **Herrscher:** Zu Beginn jeder Dynastie wähle ich einen von drei Erben (siehe „Dynastien als Roguelike-Runs“). Jeder Erbe neigt zu einem Weg: Dessen Meisterschaft startet auf Stufe 1 und steigt 50 Prozent schneller.
- **Abwechslung:** Ziel ist, dass sich ein Händler-Run deutlich anders spielt als ein Feldherr-Run, nicht nur mit anderen Zahlen.

## Dynastien als Roguelike-Runs

Ein Run ist eine Dynastie und dauert bei entspanntem Spielen drei bis fünf Tage. Er endet, wenn die Burg ihr letztes Leben verliert, wenn ich den Endboss besiege oder wenn ich abdanke. Der Ruhm der Dynastie schaltet dauerhafte Boni für die nächste frei.

- **Erben:** Zu Beginn wähle ich einen von drei Erben. Jeder hat Namen, Pixel-Porträt, eine Neigung zu einem Spielweg und zwei zufällige Eigenschaften mit Vor- und Nachteil, zum Beispiel „Mutig: Truppen 15 % stärker, Mauern 20 % teurer“ oder „Gelehrt: Forschung 20 % schneller, Truppen 10 % schwächer“. Zum Start gibt es rund 30 Eigenschaften, weitere kommen über das Vermächtnis.
- **Zufall pro Run:** Karte, Landschaft (Wiese und Wald, Wüste, Schnee oder Sumpf), Gegnerfraktion, Endboss und Ereignisse. Jeder Run hat einen Seed, der in der Chronik steht.
- **Segen:** Nach jedem gewonnenen Kampf wähle ich einen von drei zufälligen Segen. Er gilt bis zum Ende der Dynastie. Segen haben Seltenheiten (gewöhnlich, selten, legendär) und sollen Kombinationen erlauben, zum Beispiel „Türme schießen doppelt“, „+30 % Ernte“ oder legendär „Die Burg erhält ein Leben zurück“. Zum Start rund 40 Segen.
- **Ereignisse mit Entscheidungen:** Zufällige Ereignisse mit zwei bis drei Optionen, jede mit Vor- und Nachteil. Beispiele: Ein Wanderzauberer bietet einen Trank für 200 Gold an. Flüchtlinge bitten um Aufnahme und bringen Einwohner, kosten aber Nahrung. Zum Start rund 25 Ereignisse. Ereignisse mit Nachteilen gibt es nur, während ich spiele.
- **Endboss:** Jede Fraktion hat einen Endboss, zum Beispiel einen Drachen, einen Lichkönig oder einen Orkhäuptling. Er erscheint, sobald das Reich Königreich geworden ist, wartet wie alle Gegner auf meinen Start und kämpft in mehreren Phasen mit eigenen Fähigkeiten. Ein Sieg beendet die Dynastie siegreich und bringt viel Ruhm.
- **Abdanken:** Ich kann jederzeit freiwillig abdanken und bekomme den Ruhm für den bisherigen Fortschritt. Niemand muss absichtlich verlieren, um neu anzufangen.
- **Ruhm:** Er ergibt sich aus Siedlungsstufe, gewonnenen Kämpfen, Wunderbauten, Meisterschaften und einem Bosssieg. Herausforderungen geben einen Aufschlag.
- **Vermächtnis:** Ein dauerhafter Baum, in dem ich Ruhm ausgebe: Startboni, ein zusätzliches Burg-Leben, neue Erben-Eigenschaften, neue Gebäude und Einheiten, einmal Segen neu würfeln, längere Offline-Zeit und Berater. Was freischaltbar ist, hängt davon ab, wie ich gespielt habe. Handelsboni gibt es zum Beispiel erst, wenn eine Dynastie Händler-Meisterschaft 3 erreicht hat.
- **Chronik:** Ein Buch mit allen Dynastien: Herrscher, Eigenschaften, Spielweg, Landschaft, Dauer, Höhepunkte, wie sie endete und wie viel Ruhm sie brachte. Jede bekommt ein kleines Pixel-Wappen.
- **Bestiarium:** Jeder bekämpfte Gegnertyp landet mit Werten, Stärken und Schwächen in einem Buch, das sich über alle Runs füllt.
- **Herausforderungen:** Freiwillige Erschwernisse beim Start eines Runs, zum Beispiel „Ewiger Winter“, „Gegner doppelt so stark“ oder „Kein Handel“. Jede bringt mehr Ruhm und wird nach und nach freigeschaltet.

**Was bleibt und was neu beginnt:** Vermächtnis, Chronik, Bestiarium, Artefakt-Sammlung, Erfolge und freigeschaltete Herausforderungen bleiben für immer. Stadt, Rohstoffe, Forschung, Truppen, Helden, Segen und Meisterschaften beginnen in jeder Dynastie neu.

## Welt und Extras

Diese Systeme sorgen für Abwechslung und Atmosphäre. Sie kommen nach dem Kern und werden einzeln freigeschaltet, damit der Bildschirm nie überlädt.

- **Jahreszeiten:** Eine Jahreszeit dauert etwa 12 Stunden echte Zeit, auch offline. Frühling beschleunigt Wachstum, Sommer bringt bessere Ernten, im Herbst kommen fahrende Händler, im Winter brauchen Bürger mehr Nahrung und Holz. Jede Jahreszeit hat eigene Ereignisse und Feste, zum Beispiel Erntedank oder Wintermarkt.
- **Tag und Nacht:** Ein Tag im Spiel dauert etwa 20 Minuten. Nachts leuchten Fenster, und manche Gegner sind stärker, Untote etwa um 20 Prozent. Weil ich Kämpfe selbst starte, kann ich den Tag abwarten.
- **Wetter:** kurze Wetterphasen. Regen hilft der Ernte, Nebel macht Kundschafter blind, Sturm verlangsamt Karawanen.
- **Landschaften:** Wiese und Wald sind ausgewogen. Die Wüste hat wenig Holz, aber viel Stein und Gold und Oasen. Im Schnee sind Winter länger und Erz häufiger. Im Sumpf gibt es oft Nebel und seltene Kräuter für Magier. Jede Landschaft hat eigene wilde Tiere als Nebengegner.
- **Expeditionen:** Ich schicke Kundschafter oder Helden in unerforschtes Land am Inselrand. Eine Expedition dauert 15 Minuten bis 8 Stunden, läuft offline weiter und bringt Rohstoffe, Ausrüstung, Artefakte, neue Gebiete auf der Karte oder ein Ereignis.
- **Aufträge:** Drei Aufträge gleichzeitig, zum Beispiel „Baue zwei Mühlen“ oder „Gewinne einen Kampf ohne Verluste“, alle paar Stunden neue. Dazu einige längere Reichsaufträge pro Run, die durch das Spiel führen.
- **Artefakte:** Seltene Fundstücke aus Beute und Expeditionen, die im laufenden Run wirken. Jedes gefundene Artefakt kommt dauerhaft in eine Sammlung, und vollständige Sätze geben kleine dauerhafte Boni.
- **Ritterturniere:** Alle paar Stunden kann ich ein kurzes Turnier starten, ein Timing-Minispiel wie Lanzenstechen. Es bringt meinen Helden Erfahrung und dem Reich etwas Ruhm. Turniere sind freiwillig.
- **Feste:** Ein Fest kostet Nahrung und Gold und steigert für einige Stunden Zufriedenheit und Produktion. Die Festarten hängen von der Jahreszeit ab.
- **Erfolge:** Run-übergreifende Erfolge mit kleinen Belohnungen wie Ruhm, Wappenteilen oder Titeln.
- **Einführung:** Jedes neue System erscheint mit einer kurzen Erklärung von höchstens zwei Sätzen. Die erste Dynastie führt sanft über Reichsaufträge durch das Spiel.

## Balancing-Leitplanken

Die Zahlen sind Richtwerte für einen typischen Spieler mit fünf kurzen Besuchen von je drei Minuten am Tag und einer längeren Sitzung von 30 Minuten. Das Zeitraffer-Skript prüft sie bei jeder Etappe.

| Kennzahl | Zielwert |
|---|---|
| Erste Minuten | In 10 Minuten stehen mindestens 5 Gebäude und die erste Produktionskette läuft |
| Erster Kampf | nach 10 bis 15 Minuten Spielzeit |
| Neue Gegnergruppe | etwa alle 1 bis 2 Stunden echte Zeit, während einer Abwesenheit höchstens eine |
| Dauer eines Kampfs | 30 bis 90 Sekunden |
| Siegchance | gut vorbereitet etwa 80 Prozent, aktives Eingreifen bringt 15 bis 20 Prozentpunkte mehr |
| Aktiv gegen nebenbei | eine Stunde aktives Spielen bringt etwa zwei- bis dreimal so viel wie eine Stunde offline |
| Offline-Produktion | volle Grundproduktion, höchstens 24 Stunden |
| Kosten pro Gebäudestufe | steigen um etwa Faktor 1,15, die Produktion um etwa Faktor 1,10 |
| Königreich und Endboss | nach etwa 3 Tagen erreichbar |
| Erste Dynastie | darf nach 1 bis 2 Tagen fallen und bringt genug Ruhm für 1 bis 2 spürbare Vermächtnis-Boni |
| Spätere Dynastien | starten durch das Vermächtnis spürbar stärker, etwa 10 bis 20 Prozent pro Dynastie |

Zahlen bleiben lesbar: Innerhalb eines Runs sollen Werte selten über einige Millionen steigen.

## Etappen

Das Spiel entsteht in sieben Etappen. Jede endet mit einer Version, die ich auf dem Handy spielen kann.

1. **Fundament und lebendige Insel**
   - Projekt mit Vite, TypeScript und Tests, PWA und automatisches Veröffentlichen auf GitHub Pages.
   - Isometrische Pixel-Darstellung mit Sprites aus Code: eine Insel aus 8 × 8 Feldern mit Gelände, viel Vegetation, Fluss und Wasserfall. Wasser, Bäume und Rauch bewegen sich schon.
   - Karte verschieben und zoomen, Feld wählen und bestätigen.
   - Fünf bis sechs Grundgebäude mit Stufen, Rohstoffe und Produktion.
   - Speichern, Offline-Fortschritt mit Zusammenfassung, Sicherungscode.
   - Spielbar heißt: Ich baue eine kleine Stadt, die nebenbei wächst.
2. **Wirtschaft und Wachstum**
   - Produktionsketten, Lager, Nachbarschaftsboni mit Vorschau.
   - Bürger mit Bedürfnissen, Zufriedenheit und Aufstieg, Siedlungsstufen vom Dorf bis zum Königreich.
   - Erste Forschungszweige, Land erweitern mit Siedlern, Aufträge und Reichsaufträge, erste Berater.
   - Spielbar heißt: ein Wirtschaftsspiel mit Zielen.
3. **Kämpfe und Truppen**
   - Gegnerlager an der Grenze mit Produktionsbremse, Kampfansicht, automatischer Kampf mit Reihen und Kontern, drei bis vier aktive Fähigkeiten, doppelte Geschwindigkeit und Sofort auflösen.
   - Truppen ausbilden, Schmiede, Ränge, zwei bis drei Helden mit Ausrüstung, Aufstellung, Kundschafter, Beute, Burg-Leben und Bestiarium.
   - Eine Gegnerfraktion: Banditen.
   - Spielbar heißt: Wirtschaft und Kämpfe greifen ineinander.
4. **Dynastien**
   - Ende einer Dynastie durch Fall der Burg oder Abdanken, Ruhm und Vermächtnis-Baum.
   - Erben mit Eigenschaften, zufällige Karten mit Seed, Segen nach Siegen, Ereignisse mit Entscheidungen, Endboss der Banditen, Chronik.
   - Spielbar heißt: Ein ganzer Run vom Erben bis zum Vermächtnis funktioniert.
5. **Die vier Spielwege**
   - Meisterschaften, besondere Gebäude und Einheiten, eigene Wege zum Land erweitern und Abwehren, Neigung der Herrscher, wegabhängige Vermächtnis-Boni.
   - Wunderbauten, Markt und Handelsrouten, Magierturm und Mana, Heldenhalle.
   - Spielbar heißt: Vier Runs mit vier Wegen spielen sich deutlich unterschiedlich.
6. **Welt und Atmosphäre**
   - Wüste, Schnee und Sumpf mit eigener Vegetation, weitere Gegnerfraktionen und Endbosse.
   - Jahreszeiten, Tag und Nacht, Wetter, laufende Bürger.
   - Expeditionen, Artefakte mit Sammlung, Turniere und Feste, Herausforderungen, Erfolge, Ton und Musik.
   - Spielbar heißt: Die Welt wirkt lebendig, und jeder Run sieht anders aus.
7. **Feinschliff**
   - Balancing mit dem Zeitraffer-Skript, Einführung für neue Spieler, Leistung auf Android, Lesbarkeit, Fehlerbehebung.
   - Spielbar heißt: Ich spiele eine ganze Dynastie ohne Fehler und ohne Frust.

## Erwogene Ansätze

Diese Entscheidungen sind gefallen. Die verworfenen Wege stehen hier, damit du sie nicht erneut vorschlägst.

| Frage | Gewählt | Verworfen und warum |
|---|---|---|
| Plattform | Web-App (PWA), läuft auf Handy und PC, ohne App-Store | Native Android-App: viel mehr Aufwand und nur aufs Handy beschränkt. Godot: vieles passiert im grafischen Editor, schlecht für die Arbeit mit Claude Code. |
| Grafik | Isometrische Pixel-Art, komplett aus Code | Fertige Grafikpakete: uneinheitlich, und Motive wie Golems oder Drachen fehlen. Comic-Stil und Brettspiel-Karte: gefielen mir weniger. |
| Kämpfe | Mischung: Gegner warten, Kampf läuft von selbst, aktive Fähigkeiten | Rein automatisch: zu wenig Erlebnis. Tower Defense: verlangt zu viel Aufmerksamkeit für ein Nebenbei-Spiel. |
| Länge eines Runs | drei bis fünf Tage | Ein bis zwei Stunden: kein Platz für Nebenbei-Fortschritt. Mehrere Wochen: Eine Niederlage würde zu sehr frustrieren. |
| Spielstand | lokal pro Gerät, mit Sicherungscode | Online-Speicher mit Anmeldung: braucht Server und Konten und macht das Projekt deutlich aufwendiger. |

## Was du selbst entscheidest

Alles, was hier nicht festgelegt ist, entscheidest du und hältst es in `docs/DESIGN.md` unter „Entscheidungen“ fest. Dazu gehören:

- die genauen Zahlen innerhalb der Balancing-Leitplanken,
- Namen und Werte weiterer Gebäude, Einheiten, Gegner und Helden,
- die konkreten Listen der Eigenschaften, Segen, Ereignisse, Forschungen und Artefakte,
- die Fähigkeiten und Phasen der Endbosse,
- die Aufteilung der Bildschirme und Menüs,
- die Bibliothek für die Darstellung (PixiJS ist empfohlen, Canvas 2D ist in Ordnung, wenn es auf dem Handy genauso flüssig läuft),
- wie Musik und Geräusche im Code entstehen.

Fest bleiben: isometrische Pixel-Art aus Code, die Anti-Ziele, die Kampf-Mischung, Dynastien von drei bis fünf Tagen und die Reihenfolge der Etappen.

**So spreche ich dich in späteren Sitzungen an**

- „Lies `CLAUDE.md` und `docs/DESIGN.md`. Etappe 1 ist getestet, mach mit Etappe 2 weiter.“
- „Mir ist Folgendes aufgefallen: … Bitte beheben, ohne neue Funktionen einzubauen.“
- „Ich hätte gern zusätzlich: … Prüf erst, ob das zum Design passt, und trag es dann in `docs/DESIGN.md` ein.“

## Entscheidungen

Was die Vorgabe offenlässt, entscheide ich hier, jeweils mit einem Satz Begründung.

### Etappe 1

- **Darstellung mit Canvas 2D statt PixiJS:** Die Insel ist klein und alle Sprites werden einmal vorgerechnet; Canvas 2D läuft damit flüssig, braucht kein zusätzliches Paket, und ein Wechsel zu PixiJS bleibt möglich, falls es später eng wird.
- **Zoom in ganzen Stufen (1- bis 10-fach in Gerätepixeln):** So bleiben die Pixel immer scharf und gleich groß.
- **Palette mit 42 Farben** (`src/render/palette.ts`): Jedes Material hat drei oder mehr Helligkeitsstufen, das hält den Stil einheitlich.
- **Kleine Bodendetails ohne Umrandung:** Blumen, Grasbüschel, Schilf und Seerosen sind nur 2–4 Pixel groß und würden mit Umrandung zu dunklen Klecksen; alle größeren Objekte haben die Umrandung.
- **Startkarte:** Die Burg steht immer bei Feld (3, 3), daneben ein Brunnen als fester Schmuck; der Fluss endet immer an der vorderen linken Kante, damit der Wasserfall sichtbar ist. Jede Karte hat Wald, Berg und Wasser, damit alle Grundgebäude Platz finden.
- **Grundgebäude:** Burg, Fachwerkhaus, Holzfäller (neben Wald), Steinbruch (neben Berg), Weizenfeld (auf fruchtbarem Boden +50 %) und Fischerhütte (am Wasser); das sind die sechs Gebäude aus der Vorgabe mit den einfachsten Rohstoffen.
- **Rohstoffe in Etappe 1:** Holz, Stein, Weizen, Fisch und Gold; die übrigen kommen mit den Produktionsketten in Etappe 2.
- **Arbeiter:** Jeder Betrieb braucht 2 Bürger; fehlen Bürger, arbeiten alle Betriebe anteilig langsamer, damit Häuser eine echte Aufgabe haben.
- **Gold:** Jeder Bürger zahlt 0,012 Gold pro Sekunde Steuern, die Burg bringt 0,05 Gold pro Sekunde; so ist Gold an die Größe der Stadt gebunden.
- **Stufen:** Jedes Gebäude hat in Etappe 1 fünf Stufen und darf höchstens so hoch sein wie die Burg; jede Stufe sieht anders aus.
- **Kosten:** Pro Stufe ×1,15, Produktion pro Stufe ×1,10 (Leitplanke); jedes weitere Gebäude derselben Art kostet ×1,45, sonst wäre die Insel in wenigen Minuten voll.
- **Burg und Lager:** Das Lager fasst 500 je Rohstoff und verdoppelt sich mit jeder Burgstufe, der Burgausbau kostet je Stufe das Doppelte; damit passt jeder Ausbau immer ins Lager (ein Test prüft das).
- **Takt:** Die Simulation rechnet im Spiel in Schritten von 0,25 Sekunden und offline in Schritten von 60 Sekunden; beides nutzt dieselbe Funktion.
- **Im Hintergrund:** Die Darstellung stoppt ganz, und beim Zurückkehren wird wie beim Öffnen nachgerechnet; ohne Eingabe zeichnet das Spiel nur 12 Bilder pro Sekunde, das schont den Akku.
- **Speichern:** IndexedDB, bei Fehlern als Rückfall localStorage; ein Stand, der sich nicht laden lässt, wird aufgehoben und nie überschrieben.
- **Sicherungscode:** `KRONENERBE1-` + Spielstand als Base64 + Prüfsumme; die Prüfsumme erkennt unvollständig kopierte Codes. Vor jedem Laden wird der alte Stand gesichert und lässt sich im Menü zurückholen.
- **Schriften:** Pixelify Sans für Überschriften und Atkinson Hyperlegible für Text, beide mit OFL-Lizenz und lokal eingebunden.
- **Kein Gegnerlager, keine laufenden Bürger, kein Ton in Etappe 1:** Sie gehören laut Etappenplan zu Etappe 3 und 6.
- **Umfang von Etappe 1:** Laut Zeitraffer ist die kleine Insel nach etwa einem Tag ausgebaut; mehr Tiefe kommt mit Etappe 2 (Land erweitern, Ketten, Ziele). Der Vergleich „aktiv gegen nebenbei“ wird ab Etappe 2 und 3 geprüft, wenn es Boni, Kämpfe und Ereignisse gibt.

### Etappe 2

- **Größere Welt:** Die Welt ist 32 × 32 Felder groß und in Gebiete zu 4 × 4 Feldern geteilt; man startet mit den 4 mittleren Gebieten (der alten Insel) und holt weitere mit Siedlern dazu, damit die Stadt Schritt für Schritt wächst.
- **Land erweitern:** Siedler kosten Holz, Fisch und Gold, brauchen ab 3 Minuten und werden mit jedem Gebiet etwas teurer; ein Dorf darf 9 Gebiete haben, eine Stadt 20, ein Königreich 36, damit die Siedlungsstufe spürbar mehr Platz bringt.
- **Alte Spielstände:** Die Insel aus Etappe 1 wird mitten in die neue Welt gesetzt, alle Gebäude und Rohstoffe bleiben erhalten (Migration mit Test).
- **Produktionsketten:** Weizen → Mühle → Mehl → Bäckerei → Brot sowie Erz (Mine am Berg) → Schmelze → Eisen → Schmiede → Waffen und Rüstungen; Waffen und Rüstungen werden in Etappe 3 für Truppen gebraucht.
- **Nahrung:** Bauern essen Fisch (sonst Brot), Handwerker und Adlige brauchen Brot; so lohnt sich die Brotkette, sobald Bürger aufsteigen.
- **Offline essen die Bürger nichts vom Vorrat:** So verliert man während der Abwesenheit nichts, wie es die Vorgabe will.
- **Bedürfnisse:** Nahrung und Wasser von Anfang an, Sicherheit ab 30 Bürgern, Unterhaltung ab der Stadt; ein neues Bedürfnis kommt erst, wenn man es erfüllen kann.
- **Versorgung über Reichweite:** Brunnen (3 Felder), Wachhaus (4 Felder) und Wirtshaus (4 Felder) versorgen die Häuser in ihrer Nähe; die Reichweite wird beim Platzieren angezeigt, das macht die Stadtplanung zur aktiven Aufgabe.
- **Zufriedenheit:** Der Schnitt der Bedürfnisse ergibt 80 bis 120 % auf Produktion und Steuern (Vorgabe); im Spiel ändert sie sich langsam, offline sinkt sie nie.
- **Aufstieg:** Häuser auf Stufe 1–2 sind Bauern, 3–4 Handwerker, 5 Adlige; für Stufe 3 braucht das Haus Nahrung, Wasser und Sicherheit, für Stufe 5 zusätzlich Unterhaltung.
- **Siedlungsstufen:** Stadt bei 80 Bürgern, Burg 3 und 20 Handwerkern; Königreich bei 250 Bürgern, Burg 5, 60 Handwerkern und 30 Adligen; damit ist das Königreich laut Zeitraffer nach etwa 3 Tagen erreicht.
- **Nachbarschaftsboni:** Je Nachbarfeld (auch schräg) gibt es feste Boni, etwa Mühle +10 % je Feld daneben und Bäckerei +20 % neben einer Mühle; laute Betriebe senken die Steuern angrenzender Häuser; vor dem Bauen zeigt eine Vorschau alle Boni, auch die Wirkung auf die Nachbarn.
- **Lager:** Lagerhäuser erhöhen das Lager um 25 % je Stufe; der Ausbau der Burg ist als feste Tabelle hinterlegt, die immer ins Lager passt (Test).
- **Forschung:** Zwei Zweige (Wirtschaft und Bauwesen) mit je 7 Forschungen, freigeschaltet ab Burgstufe 2; immer nur eine Forschung auf einmal, damit die Wahl zählt. Militär, Handel und Magie folgen in späteren Etappen.
- **Aufträge:** Drei Aufträge gleichzeitig ab dem dritten Reichsauftrag; ein erledigter Platz füllt sich nach 30 Minuten neu. Dazu eine feste Reihe von 17 Reichsaufträgen als roter Faden.
- **Erste Berater:** Baumeister (baut nach Prioritätenliste aus und lässt immer ein Fünftel im Lager) und Schreiber (holt erledigte Aufträge ab), beide per Forschung freigeschaltet, einzeln schaltbar und auch offline aktiv.
- **Kostenanstieg je Gebäude:** Häuser ×1,2 und Versorgungsgebäude ×1,3 statt ×1,45, weil man von ihnen viele braucht; sonst wäre das Königreich nicht erreichbar.
- **Die Burg liefert etwas Holz (2,4 pro Minute):** So kann man sich nie festfahren, wenn man alles Holz ohne Holzfäller verbaut hat.
- **Startvorrat Fisch:** Neue Spiele beginnen mit 40 Fisch, damit die ersten Bürger versorgt sind, bis die Fischerhütte steht.
- **Aktiv gegen nebenbei:** Der Zeitraffer vergleicht eine Stunde aktiv (bauen, ausbauen, Aufträge) mit einer Stunde offline ab demselben Stand nach einem Tag; Ergebnis etwa Faktor 2,7.
- **Neue Systeme nach und nach:** Aufträge, Forschung und Berater erscheinen erst, wenn sie freigeschaltet sind, und werden einmal in höchstens zwei Sätzen erklärt.

### Etappe 3

- **Erstes Banditenlager nach 10 Minuten:** Es ist fest klein (5 Raufbolde, 2 Schützen); Konrad und zwei Speerträger reichen, damit der erste Kampf nach 10–15 Minuten kommt.
- **Lager in Abständen von 1–2 Stunden:** Höchstens eines je Abwesenheit, und nach der Rückkehr frühestens eine Stunde später das nächste, damit beim Zurückkommen nicht gleich zwei warten; höchstens drei Lager gleichzeitig.
- **Bremse nur im Spiel:** Jedes Lager bremst die Arbeit um 10 % (höchstens 30 %), offline nie, die Burg nie.
- **Stärke der Lager:** Sie richtet sich nach Bürgern, Burgstufe, Land und gewonnenen Kämpfen, nicht nach der Zeit; „gut vorbereitet“ heißt etwa 5 % mehr Kampfkraft als das Lager, damit gewinnt man ohne Eingreifen etwa 80 %, mit Fähigkeiten rund 15 Punkte öfter.
- **Glück im Kampf:** Jede Seite hat eine Tagesform (Moral) und jede Gruppe etwas Glück; gleicher Stand und gleiche Eingriffe ergeben immer denselben Kampf.
- **Zeitlimit 90 Sekunden:** Danach gewinnt, wer anteilig mehr Truppen übrig hat.
- **Die Burg behält in Etappe 3 mindestens ein Leben:** Das Ende einer Dynastie kommt erst mit Etappe 4 (Dynastien).
- **Das Bestiarium liegt vorerst im Spielstand:** In Etappe 4 wandert es in den dauerhaften Teil, der Dynastien überlebt.
- **Kämpfe werden nicht gespeichert:** Wer die App mitten im Kampf schließt, hat nicht gekämpft; das Lager wartet weiter.
- **Beute passt ins Lager:** Was nicht mehr hineinpasst, verfällt, wie bei der Produktion.
- **Nach einer Niederlage bleibt das Lager geschwächt:** Es behält nur seine Überlebenden, mindestens die Hälfte; so wird der zweite Versuch leichter.
- **Keine Mauerverteidigung:** Da Banditen nie von selbst angreifen, gibt es nur Angriffe auf Lager.
- **Fähigkeiten hängen an Helden:** Konrad Schildwall, Mira Pfeilhagel, Alma Ansturm; dazu Ansporn, das immer da ist.
- **Späher in drei Stufen:** Ohne Späherturm sieht man nur die grobe Größe, ab Stufe 1 die Gegner, ab Stufe 2 auch ihre Besonderheit.
- **Truppen nach Siedlungsstufe:** Speerträger und Bogenschützen kosten Fisch und Holz und gibt es von Anfang an; Schwertkämpfer, Reiter und Katapulte brauchen Waffen oder Rüstung und kommen mit der Stadt.
- **Ausbildung läuft auch offline:** Kasernen bilden aus, bis ihre Plätze oder das Ziel erreicht sind, und warten, wenn Rohstoffe fehlen.
- **Zwei neue Reichsaufträge:** „Kaserne bauen“ und „Ein Lager besiegen“ stehen nach dem Steinbruch; alte Spielstände werden passend verschoben.

### Etappe 4

- **Alte Spielstände werden zur 1. Dynastie:** Sie bekommen einen Gründer ohne Eigenschaften, damit sich am laufenden Spiel nichts ändert.
- **Neigung der Erben nur als Anzeige:** Die Spielwege kommen erst mit Etappe 5; vorher hätte die Neigung keine Wirkung.
- **Keine Zeit ohne Herrscher:** Während der Erbenwahl und nach dem Ende einer Dynastie läuft nichts weiter, auch offline nicht, damit man nichts verpasst.
- **Ereignisse nur beim Spielen:** Das erste nach 20 Minuten Spielzeit, dann alle 15–30 Minuten; immer nur eines wartet, und es verfällt nicht, damit Abwesenheit nie bestraft wird.
- **Ereignisse wachsen mit der Burg:** Kosten und Gewinne verdoppeln sich je Burgstufe, Truppen etwas weniger, damit sie später nicht bedeutungslos werden.
- **Segen nach jedem gewonnenen Kampf:** Drei zur Wahl (gewöhnlich 64 %, selten 28 %, legendär 8 %); Segen gelten bis zum Ende der Dynastie und wiederholen sich nicht.
- **Endboss ab Königreich:** Das Lager des Räuberkönigs erscheint einmal und wartet; der Kampf darf bis zu 180 Sekunden dauern und hat drei Phasen (Verstärkung unter 60 %, Raserei und Rauch unter 30 %).
- **Burg-Leben:** Drei, mehr über das Vermächtnis „Alte Mauern“; jede Niederlage kostet eines, beim letzten fällt die Burg und die Dynastie endet.
- **Ruhm-Formel:** Siedlungsstufe (Stadt 25, Königreich 60), 4 je Burgstufe über 1, 1 je 20 Bürger, 1 je gewonnenem Kampf, 1 je Forschung, 120 für den Sieg über den Räuberkönig. Abdanken nach einem Tag bringt etwa 30–50 Ruhm, nach zwei Tagen 50–80.
- **Vermächtnis nur zwischen Dynastien:** Einkaufen geht nur nach dem Ende oder vor der Erbenwahl, damit die Entscheidung bewusst fällt.
- **Vorsprung der nächsten Dynastie:** „Fleißiges Volk“ gibt +15 % je Stufe; mit dem Ruhm aus zwei Tagen (Fleißiges Volk und Volle Truhen) produziert die nächste Dynastie am ersten Tag im Schnitt etwa 10 % mehr (Zeitraffer über 6 Karten).
- **Bestiarium und Chronik sind dauerhaft:** Sie überleben jede Dynastie, ebenso Einstellungen und gesehene Hinweise.
- **Landschaft vorerst immer „Wiese und Wald“:** Weitere Landschaften kommen mit Etappe 6; die Karte ist trotzdem bei jeder Dynastie neu. (Seit Etappe 6 überholt, siehe dort.)
- **Ruhm vom Gesandten sofort:** Das Ereignis „Gesandter“ schreibt Ruhm direkt gut, nicht erst am Ende, damit er nicht verloren geht.
- **Kampf läuft in Echtzeit mit Restzeit:** Kurze Bilder (60 pro Sekunde) werden gesammelt, bis ein Kampfschritt voll ist; vorher blieb der Kampf auf manchen Geräten stehen.

### Etappe 5

- **Meisterschaft in Punkten:** Jeder Weg hat Stufe 0–5 bei 100, 300, 700, 1400 und 2500 Punkten; der Weg der Neigung startet auf Stufe 1 und sammelt 50 % schneller, damit der Erbe den Run spürbar prägt.
- **Punkte kommen vom Tun:** Baumeister durch Bauen, Ausbauen, Siedler und Wirtschaftsforschung; Feldherr durch Kämpfe, Ausbildung und Militärgebäude; Händler durch Handel, Karawanen und Tribut; Magier durch Mana und Zauber. So entsteht der Schwerpunkt von selbst aus der Spielweise.
- **Freischaltungen je Stufe:** Baumeister – Siedlerzüge, Wachtürme, Wunderbauten, Ballisten, Meisterwerk. Feldherr – Eroberung, Heldenhalle mit Gerold, Kriegsschule mit Rittern, Kriegsbeute, Ruhm der Waffen. Händler – Tribut, Karawanen, Landkauf, Söldner, Gilde. Magier – Feuerball, Wirtschaftszauber, Reinigen und Eiswand, Golems, Erzmagier.
- **Weg-Gebäude erst nach Freischaltung im Baumenü:** Was man noch nicht bauen kann, steht dort nicht, damit das Menü nicht überläuft; der Spielwege-Teil im Reich-Fenster zeigt alles Kommende.
- **Vier Wege, vier Arten zu wachsen und sich zu wehren:** Baumeister baut Land billiger und Türme, die in jedem Kampf mitschießen und nicht fallen; Feldherr erobert das Gebiet eines besiegten Lagers; Händler zahlt Tribut statt zu kämpfen und kauft Land mit Gold; Magier reinigt verfluchtes Land (mit Schatz) und hat Kampfzauber.
- **Verfluchtes Land:** Vier Gebiete je Karte, nie direkt am Start; niemand kann sie besiedeln oder erobern, nur Magier ab Stufe 3 reinigen. Magiertürme darauf sammeln 50 % mehr Mana.
- **Markt mit schwankenden Preisen:** Preise pendeln langsam (Zeiträume von 2–5 Stunden) um ±25 %; Kaufen kostet 20 % mehr als Verkaufen, die Händler-Forschung verkleinert den Abstand. Wer viel auf einmal verkauft, drückt den Preis, der sich in etwa einer Stunde erholt. Gehandelt wird je 5 % des Lagers.
- **Karawanen laufen auch offline:** Drei Routen (1 Std. ×1,3, 3 Std. ×1,6, 8 Std. ×2,1 des Marktwerts), eine Karawane je Markt, ab Händler 5 eine mehr; das Gold kommt auch an, wenn man nicht da ist.
- **Wunderbauten mit drei Abschnitten:** Garten, Kathedrale und Sternwarte; jeder Abschnitt braucht eine höhere Burg (Abschnitt = Burgstufe − 2), damit die Kosten immer ins Lager passen. Die fertige Kathedrale gibt der Burg ein Leben zurück.
- **Mana als eigener Rohstoff:** Nur der Magierturm sammelt es; in der oberen Leiste ersetzt Mana das Lager-Feld, sobald ein Magierturm steht (Tippen öffnet trotzdem das Lager).
- **Kampfzauber kosten Mana aus dem Lager:** Feuerball trifft die stärkste Gruppe, Eiswand halbiert kurz den Schaden der Gegner; verbraucht wird erst am Ende des Kampfes, damit „Sofort“ und Zuschauen gleich abrechnen.
- **Neue Forschungszweige an Gebäude gebunden:** Handel erst mit Markt, Magie erst mit Magierturm.
- **Vermächtnis der Zünfte:** Vier neue Vermächtnisse heben einen Weg zum Start um eine Stufe; sie werden erst angeboten, wenn eine frühere Dynastie diesen Weg gemeistert hat (Stufe 3, für die zweite Stufe 5).
- **Ruhm für Wege:** 4 Ruhm je Meisterschaftsstufe aller Wege und 10 je Wunder-Abschnitt; die Chronik merkt sich die Stufen.
- **Gerold als vierter Held:** Er kommt mit der Heldenhalle und kann mit dem Spaltschlag die ganze vordere Reihe treffen.
- **Ruhm steigt durch die Wege:** Mit Meisterschaft und Wundern bringt Abdanken nach einem Tag etwa 70 Ruhm, nach zwei Tagen etwa 100; das reicht weiter für 1–2 Vermächtnis-Boni.
- **Vier Runs im Zeitraffer:** `npm run zeitraffer -- wege` spielt je einen Run mit Schwerpunkt; der eigene Weg steht am 1. Tag auf Stufe 2–3 und nach 2–3 Tagen auf Stufe 5, die anderen Wege bleiben bei 0–3. Der Händler wächst über Landkauf am weitesten, der Magier hortet Mana, der Baumeister hat alle Wunder, der Feldherr die meisten Kämpfe.

### Etappe 6

- **Erste Dynastie immer Wiese gegen Banditen:** Danach würfelt jede neue Dynastie Landschaft (Wiese/Wald, Wüste, Schnee, Sumpf) und Gegnervolk (Banditen, Orks, Untote, Bestien) aus dem Seed, damit der Einstieg vertraut bleibt und spätere Runs anders aussehen.
- **Landschaften ändern Karte und Betriebe:** Wüste: wenig Wald (−30 % Holz, −15 % Acker), aber +25 % Stein und +15 % Steuern, Oasen bleiben grün. Schnee: +30 % Erz, −15 % Acker, doppelt langer Winter. Sumpf: viel Wasser, +15 % Fisch, +30 % Mana, −15 % Stein. So spielt sich jede Landschaft etwas anders, ohne dass ein Run unspielbar wird.
- **Vier Gegnervölker mit je eigenem Endboss:** Räuberkönig (Verstärkung, Raserei, Rauch), Orkhäuptling (Trommeln, Stampfen, Blutrausch), Lichkönig (erweckt 40 % der Gefallenen, Frost auf die hintere Reihe, raubt Leben) und Drache (Feueratem auf alle, fliegt zuletzt immer wieder auf – dann machen Nahkämpfer nur 60 % Schaden). Der Drache zählt im Kampf als Fußtruppe, damit er im Zeitraffer etwa so schwer ist wie der Räuberkönig. Ein Viertel der Lager sind Tierbauten der Landschaft (schwächer, Beute vor allem Nahrung).
- **Jahreszeiten zu je 12 Stunden, auch offline:** Frühling +5 % auf alles und schnellere Siedler, Sommer Acker +25 %, Herbst Acker +10 % und Handel +15 %, Winter Acker −25 % und Fischer −10 %. Im Winter essen Bürger 25 % mehr und heizen mit Holz – aber nur, wenn man spielt; offline passiert weiter nur Gutes.
- **Tag und Nacht:** Ein Tag dauert 20 Minuten; nachts wird die Insel dunkel, Fenster leuchten, und Untote sind im Kampf um 20 % stärker (der Kampf zeigt das an).
- **Wetter in 40-Minuten-Abschnitten aus dem Seed:** Regen (Acker +15 %), Nebel (Kundschafter sehen keine Lagerstärke), Sturm (Fischer −30 %, Karawanen brauchen länger), Schnee nur zur Stimmung. Je Landschaft andere Häufigkeiten, damit es im Sumpf oft neblig und in der Wüste selten nass ist.
- **Anzeige unter der oberen Leiste:** Jahreszeit mit Restzeit, Tag/Nacht und Wetter; Antippen erklärt alle Wirkungen.
- **Laufende Bürger nur auf Wegen:** Bis zu 14 kleine Figuren gehen von Wegfeld zu Wegfeld; nachts und bei Regen sind es weniger. Sie sind reine Grafik.
- **Jahreszeiten-Ereignisse:** Im Herbst kommt in fast der Hälfte der Ereignisse ein fahrender Händler (seltene Ausrüstung oder Holz gegen Gold) oder ein Gewürzhändler; dazu Frost im Winter und Blütezeit im Frühling.
- **Expeditionen mit Kundschaftern oder Helden:** Vier Ziele von 15 Minuten bis 8 Stunden; Kundschafter brauchen einen Kundschafterposten (ein Trupp, ab Stufe 3 zwei), Helden bringen das 1,5-Fache mit und Erfahrung, fehlen aber solange im Kampf. Beute wird beim Losschicken ausgewürfelt und kommt auch offline an.
- **„Neue Gebiete“ als Karte:** Statt eines geschenkten Gebiets bringt eine Expedition manchmal eine Karte; das nächste Gebiet kostet dann nichts. So bleibt die Wahl, wo man siedelt.
- **Zwölf Artefakte in vier Sätzen:** Königsschatz, Kriegsrelikte, Gaben der Natur, Arkane Funde. Ein Artefakt wirkt nur im laufenden Run (5–20 %), kommt aber für immer in die Sammlung; ein vollständiger Satz gibt dauerhaft einen kleinen Bonus (3–8 %). Fundorte: Expeditionen, 6 % nach gewonnenen Kämpfen, immer beim Endboss.
- **Feste je Jahreszeit:** Maifest, Sonnwendfeier, Erntedank, Wintermarkt; Kosten 60 Fisch und 60 Gold (wächst mit der Burg), Wirkung 3 Stunden (+10 Zufriedenheit und ein Bonus passend zur Jahreszeit), danach 8 Stunden Pause.
- **Lanzenstechen:** Alle 4 Stunden; drei Anritte, ein Zeiger pendelt immer schneller, genau in der Mitte gibt 2 Punkte, nah dran 1. Ab 4 von 6 Punkten ist das Turnier gewonnen. Erfahrung und Gold gibt es immer, 1 Ruhm je Sieg, höchstens 10 je Dynastie, damit Turniere nett, aber nicht nötig sind.
- **Herausforderungen nach und nach:** Kein Handel (+20 % Ruhm, nach 1 Dynastie), Ewiger Winter (+25 %, nach 2), Gegner doppelt so stark (+40 %, nach 3), Zerbrechliche Burg mit nur einem Leben (+30 %, nach 4). Wählbar nur bei der Erbenwahl, sie lassen sich kombinieren.
- **Dreizehn Erfolge über alle Dynastien:** Sie bringen 2–10 Ruhm sofort; sechs davon verleihen einen Titel, der im Haus-Fenster steht. Wappenteile als Belohnung haben wir weggelassen, weil das Wappen aus dem Seed entsteht.
- **Ton und Musik aus dem Code:** Kurze Geräusche aus Rechteck-, Dreieck- und Rauschklängen (Klick, Bauen, Münzen, Kampf, Sieg, Lanze); die Musik spielt weiche Akkorde (D – h – G – A) mit einer langsamen, zufälligen Melodie aus der D-Dur-Pentatonik. Beides startet nach der ersten Berührung, ist im Menü getrennt abschaltbar und pausiert, wenn das Spiel im Hintergrund ist.
- **Zeitraffer für alle Landschaften:** `BIOME=… FACTION=…` prüft jede Landschaft mit ihrem Gegner; alle Leitplanken halten. Aktiv bringt jetzt etwa 3,6-mal so viel wie offline, weil Jahreszeiten-Boni beim aktiven Spielen voll genutzt werden, offline aber das Lager früher voll ist; die Grenze liegt deshalb bei 3,8. Der Endboss zählt nicht bei den „knappen Kämpfen“, er darf bis 180 Sekunden dauern.
- **Spielstand Version 6:** Laufende Dynastien aus Etappe 5 bleiben auf Wiese gegen Banditen; Sammlung und Erfolge starten leer.
