# Selah Exporter

Export Obsidian notes, folders, or your whole vault as `.selahpack` files for [Selah](https://github.com/El3ctricFX/Selah).

## Features

- Export a single note, a folder, or the entire vault
- Right-click a note or folder → **Export as Selah**
- Commands:
  - `Selah Exporter: Export current note`
  - `Selah Exporter: Export whole vault`
- Converts Obsidian formatting to Selah blocks:
  - Callouts (`> [!note]`, `> [!tip]`, etc.)
  - Scripture callouts (`> [!bible]`) → Selah scripture blocks
  - `image-grid` / `gallery` code blocks → Selah image galleries
  - Local images, video, audio, PDFs, attachments
  - `==highlight==` → Selah highlight
  - Wikilinks and Markdown links → Selah links
- Checks for missing or outside-vault links before exporting
- Optional daily-note renaming (`2026-10-12` → `October 12, 2026`)
- Category folders (default: `Daily, Dreams`) exported as separate packs

## Requirements

Desktop only. Uses Electron's save dialog and Node `fs` to write `.selahpack` files outside the vault.

## Installation

### Via BRAT (recommended)

1. Install **BRAT** from Community Plugins.
2. Open BRAT settings → **Add Beta plugin**.
3. Paste the repo URL: `https://github.com/El3ctricFX/obsidian-selah-export`
4. Enable **Selah Exporter** in Community Plugins.

### Manual

Copy this folder to `<vault>/.obsidian/plugins/selah-exporter/`, then enable it in **Settings → Community Plugins**.

## Usage

- Command palette → `Selah Exporter: Export current note` or `Export whole vault`
- Or right-click a note or folder in the file explorer → **Export as Selah**

Exports open a save dialog and write `.selahpack` files wherever you choose. When exporting multiple category folders, one pack is written per category (`<name> - Daily.selahpack`, `<name> - Dreams.selahpack`, etc.).

## Settings

- **Category folders** — comma-separated folder names; each gets its own pack
- **Rename daily notes** — turns `YYYY-MM-DD` into `Month D, YYYY` for Selah's journal
