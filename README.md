# Stechzeit – Arbeitszeit-Erfassung (PWA)

Minimalistische, moderne Mobile-First Progressive Web App zur Erfassung von Stechzeiten in **Industriezeit** (Dezimalstunden) – 100 % lokal im Browser, offline-fähig und ohne externes Tracking.

## Features

- **Dark Mode & Glassmorphism:** Tiefes Anthrazit (`#0f0f11`), feine Glas-Karten, kräftiges Orange (`#ff4000`), `Inter`-Typografie mit `tabular-nums` und saubere Micro-Animationen.
- **Smart-Button mit manuellem Umschalter (`KOMMEN` / `GEHEN`):** Manuelle Wahl zwischen Kommen und Gehen per Segmented-Switch direkt über dem Button, inkl. Live-Sekundenuhr, Netto-Industriezeit, Fortschrittsring und **Feierabend-Prognose** inkl. fester Pause.
- **Industriezeit-Logik:**
  - Standard-Soll: `7,00 Std.` pro Tag
  - Feste Pause: `1,00 Std.` täglich (automatisch ab `6,00 Std.` Brutto – per Toggle/Checkbox direkt im Tageseintrag anpassbar)
  - Reguläre Uhrzeiten (`HH:MM`) bleiben immer zusätzlich sichtbar.
- **Übersicht & Historie:** KPI-Karten (Heute, Woche, Monat, Gleitzeit-Saldo), 7-Tage-Balkendiagramm sowie Historie mit Filtern, manueller Nachbearbeitung, Nachtragen und Löschen.
- **Excel-freundlicher CSV-Export:** UTF-8-BOM, Semikolon (`;`), deutsches Komma-Format (`7,00`) und exakte Spalten:
  `Datum;Kommen;Gehen;Pause (Std);Netto (Industriezeit);Saldo (Industriezeit)`
- **Local-First Backup & Restore:** JSON- & CSV-Import/Export sowie dezente Erinnerung, falls ein Backup älter als 7 Tage ist.
- **PWA-ready (GitHub Pages):** `manifest.json`, `service-worker.js`, `icon.svg`, `icon-maskable.svg` sowie PNG-Fallbacks für iOS/Android.

## Deployment auf GitHub Pages

1. Alle Dateien in ein GitHub-Repository pushen.
2. In den Repository-Einstellungen unter **Pages** als Quelle `main` (Ordner `/`) auswählen.
3. Die URL auf dem Smartphone öffnen:
   - **iOS (Safari):** *Teilen → Zum Home-Bildschirm*
   - **Android (Chrome):** *Menü → App installieren / Zum Startbildschirm hinzufügen*

## Hinweis zu Schriftart & Datenschutz

Alle Arbeitszeiten und Einstellungen werden ausschließlich lokal in `localStorage` gespeichert. Es gibt keine Tracker, Cookies oder Server. Lediglich die Schriftart *Inter* wird beim ersten Online-Aufruf von Google Fonts geladen und im Service Worker für die Offline-Nutzung zwischengespeichert (mit System-Font-Fallback).
