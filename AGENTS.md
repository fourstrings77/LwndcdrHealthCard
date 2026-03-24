# AGENTS.md — SwOpsHealthCard

> Dieses Dokument beschreibt Architektur, Konventionen und Entscheidungsregeln für KI-Agenten (Claude Code, Copilot o.ä.) sowie für das eigene zukünftige Ich.
> Lies dieses Dokument vollständig, bevor du Code schreibst oder änderst.

---

## Was dieses Plugin tut

SwOpsHealthCard ist ein Shopware 6 Plugin, das kritische System-Metriken (Message Queue, Scheduled Tasks) direkt auf der Admin-Startseite anzeigt – sichtbar beim täglichen Login, ohne dass jemand aktiv danach suchen muss.

**Abhängigkeit:** FroshTools muss installiert und aktiv sein. Das Plugin nutzt dessen API-Endpoints. Es gibt keinen Fallback und keinen eigenen PHP-Controller für die Datenerhebung.

**Zielgruppe:** Agentur-Mitarbeiter und Projektleiter, die beim Öffnen des Admins sofort sehen wollen: „Heute okay?" oder „Da ist etwas kaputt."

---

## Stack

| Komponente | Version / Bemerkung |
|---|---|
| Shopware | 6.6+ |
| PHP | 8.2+ |
| Vue.js | 2.x (Shopware 6.6 Admin) |
| FroshTools | Hard dependency – muss aktiv sein |
| Tests | Cypress (E2E) für Admin-UI, PHPUnit entfällt (kein eigenes PHP) |

---

## Architektur-Entscheidungen

### Kein eigener PHP-Controller
FroshTools stellt bereits getestete, stabile Endpoints bereit:

```
GET /api/_action/frosh-tools/queue
GET /api/_action/frosh-tools/scheduled-task
```

Diese werden direkt genutzt. Keinen eigenen Controller schreiben, keinen Proxy-Controller, keine eigenen Datenbankabfragen.

### Kein eigener Store / keine eigene Page
Das Plugin erweitert ausschließlich die bestehende `sw-dashboard-index`-Komponente via Shopware-Override-Mechanismus. Es gibt keine eigene Route, keine eigene Seite.

### Keine neuen Komponenten, wenn Shopware-Komponenten existieren
Vor dem Schreiben einer neuen Komponente immer prüfen:
👉 https://component-library.shopware.com

Konkrete Regeln:
- Lade-Zustand → `<sw-loader>`, nicht eigenes Spinner-CSS
- Buttons → `<sw-button>`, nicht `<button>`
- Benachrichtigungen → Mixin `notification` + `createNotificationError()`, nicht eigene Alert-Boxen
- Icons → `<sw-icon name="...">`, Icon-Namen unter component-library.shopware.com nachschlagen
- Datentabellen → `<sw-data-grid>` wenn tabellarische Darstellung nötig wird
- Tooltips → `v-tooltip` Directive (Shopware-intern vorhanden)

### Kein eigenes State-Management
Kein Vuex-Store, kein eigenes Service-Inject. Daten werden direkt in der Komponente per `data()` gehalten und bei jedem Aufruf frisch geladen. Der Auto-Refresh-Interval (60s) reicht für den Use Case.

---

## Komponenten-Übersicht

```
src/Resources/app/administration/src/
├── index.js                          ← Entry point, importiert Modul
└── module/sw-ops-health-card/
    ├── index.js                      ← Registriert Component-Override auf sw-dashboard-index
    ├── override/
    │   └── sw-dashboard-index.html.twig  ← Twig-Block-Extension für die Startseite
    └── components/sw-ops-health-card/
        ├── index.js                  ← Vue-Komponente (Datenlogik)
        ├── sw-ops-health-card.html.twig  ← Template
        └── sw-ops-health-card.scss   ← Styles (nur BEM, nur Shopware CSS-Variablen)
```

---

## Override-Mechanismus

Shopware 6 Admin-Overrides funktionieren über zwei Wege:

**Komponenten-Override** (Logik und Template ersetzen/erweitern):
```js
Shopware.Component.override('sw-dashboard-index', {
    // eigene computed, methods etc.
});
```

**Template-Override** (Twig-Blöcke erweitern):
Das Template der überschriebenen Komponente kann Blöcke aus dem Original via `{% parent() %}` einschließen. Immer `{% parent() %}` aufrufen, außer der Block soll vollständig ersetzt werden.

Block-Namen für das Dashboard unter Shopware-Quellcode prüfen:
```
vendor/shopware/administration/Resources/app/administration/src/module/sw-dashboard/
```

**Regel:** Nie den gesamten `sw-dashboard-index`-Template-Block ersetzen. Nur den kleinstmöglichen Block erweitern.

---

## Datenlogik

### Queue-Daten
Werden von `GET /api/_action/frosh-tools/queue/list` geladen (FroshTools `QueueController::list()`). Erwartete Struktur: ein **Array** (kein Wrapper-Objekt):
```json
[
  { "name": "async", "size": 42 },
  { "name": "failed", "size": 3 }
]
```

Wenn die Struktur sich ändert (FroshTools-Update), muss `fetchQueue()` angepasst werden. Defensiv zugreifen: `Array.isArray(response.data) ? response.data : []`.

**Achtung:** `DELETE /api/_action/frosh-tools/queue` existiert ebenfalls, löscht aber die Queue — nicht für Lesezugriffe verwenden.

### Scheduled-Task-Daten
FroshTools hat **keinen List-Endpoint** für Scheduled Tasks. Stattdessen wird die Shopware DAL über `repositoryFactory` genutzt:
```js
const repository = Shopware.Service('repositoryFactory').create('scheduled_task');
const criteria = new Shopware.Data.Criteria();
const result = await repository.search(criteria, Shopware.Context.api);
```
Felder pro Task: `id`, `name`, `status`, `lastExecutionTime`, `runInterval`.

### „Stuck"-Erkennung
Ein Task gilt als stuck, wenn:
- Status ist `queued` oder `running`
- `lastExecutionTime` liegt weiter zurück als `runInterval * 2` Sekunden

Diese Schwelle ist bewusst großzügig (2x Intervall), um False Positives bei kurzen Verzögerungen zu vermeiden.

### Status-Logik
```
failed-Queue nicht leer  →  CRITICAL  (rot)
stuck Tasks vorhanden    →  CRITICAL  (rot)
Queue > 500 Messages     →  WARNING   (orange)
sonst                    →  OK        (grün)
```

Schwellenwerte nur an einer Stelle definieren – in den `computed`-Properties der Komponente. Nicht in Template-Conditions duplizieren.

---

## Styling-Regeln

- Ausschließlich Shopware CSS-Variablen verwenden: `var(--color-gray-300)`, `var(--font-size-small)` etc.
- Keine hardcodierten Hex-Werte außer für die Ampelfarben (Grün/Orange/Rot) – diese sind semantisch und absichtlich nicht im Shopware Design System.
- BEM-Nomenklatur: `sw-ops-health-card__element--modifier`
- Kein globales CSS. Alle Styles im Scope der Komponente (SCSS-Datei der Komponente).
- Kein `!important`.

---

## Was nicht in dieses Plugin gehört

- Eigene Datenbankabfragen oder Entities
- Eigener PHP-Code außer der Plugin-Basisklasse
- Eigene Routen oder Menüeinträge
- Worker-Management oder Steuerung von Prozessen
- Alerting via Mail/Slack – das ist Aufgabe des Queue-Routing-Plugins (`sw-ops/queue-routing`)
- Vollständiges Monitoring aller Systemparameter – dafür ist FroshTools zuständig

---

## Pitfalls

**FroshTools-Endpoints sind nicht dokumentiert und können sich ändern.**
Nach FroshTools-Updates immer prüfen ob die Response-Struktur noch stimmt. Die Endpoints sind de-facto-Standard in der Shopware-Community, aber kein stabiles API-Versprechen.

**`Shopware.Service('syncService')` ist der richtige Weg für HTTP-Calls im Admin.**
Nicht `axios` direkt importieren, nicht `fetch` verwenden. Shopware's `syncService` handelt Authentication-Header korrekt.

**Dashboard-Block-Namen können sich zwischen Shopware-Minor-Versionen ändern.**
Bei Shopware-Updates immer den Block-Namen in `sw-dashboard-index` verifizieren. Das Template ist im Shopware-Quellcode unter `vendor/shopware/administration` einsehbar.

**Auto-Refresh mit `setInterval` muss in `beforeDestroy` gecleant werden.**
Sonst Memory Leak wenn die Dashboard-Page verlassen und wieder betreten wird. Das ist bereits implementiert – nicht entfernen.

**Vue 2 vs Vue 3:**
Shopware 6.6 verwendet Vue 2. Keine Vue 3 Composition API (`setup()`, `ref()`, `computed()` aus `vue`) verwenden. Options API ist der korrekte Weg. Ab Shopware 6.7 wird Vue 3 eingeführt – Migration ist dann ein eigener Task.

---

## Erweiterungsideen (V2)

Diese Features sind bewusst noch nicht implementiert. Erst umsetzen wenn V1 stabil läuft:

- Konfigurierbare Schwellenwerte (Queue-Größe, Stuck-Multiplikator) per Plugin-Einstellung
- Anzeige des Shopware-Update-Status (verfügbar via Shopware Update-API)
- Anzeige Pending-Indexing-Jobs
- Integration mit `sw-ops/queue-routing` für Transport-spezifische Queue-Größen

---

## Lokale Entwicklung

```bash
# Plugin in laufende Shopware-Instanz einbinden
bin/console plugin:refresh
bin/console plugin:install --activate SwOpsHealthCard

# Administration neu bauen (nach JS-Änderungen)
bin/build-administration.sh

# Admin-Watcher starten (empfohlen für lokale Entwicklung)
ddev admin-watcher LwndcdrHealthCard

# shopware-cli ist im Container verfügbar, z.B. für Extension-Builds:
ddev exec shopware-cli extension build .
```

FroshTools muss in der Instanz installiert und aktiv sein. Ohne FroshTools schlägt der API-Call fehl und die Komponente zeigt eine Notification-Error.
