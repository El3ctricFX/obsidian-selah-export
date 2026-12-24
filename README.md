<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Selah Exporter</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; line-height: 1.55; max-width: 820px; margin: 2rem auto; padding: 0 1rem; color: #1f2328; }
  h1, h2, h3 { line-height: 1.25; }
  code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  code { background: #f2f4f7; padding: 0.12em 0.35em; border-radius: 4px; font-size: 0.92em; }
  pre { background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 6px; padding: 12px 14px; overflow-x: auto; }
  a { color: #0969da; text-decoration: none; }
  a:hover { text-decoration: underline; }
  ul { padding-left: 1.35rem; }
  hr { border: 0; border-top: 1px solid #d0d7de; margin: 2rem 0; }
  .note { background: #fff8c5; border: 1px solid #d4a72c; border-radius: 6px; padding: 10px 14px; }
</style>
</head>
<body>

<h1>Selah Exporter</h1>
<p>Export Obsidian notes, folders, or your whole vault as <code>.selahpack</code> files for <a href="https://github.com/El3ctricFX/Selah">Selah</a>.</p>

<h2>Features</h2>
<ul>
  <li>Export a single note, a folder, or the entire vault</li>
  <li>Right-click a note or folder → <strong>Export as Selah</strong></li>
  <li>Commands:
    <ul>
      <li><code>Selah Exporter: Export current note</code></li>
      <li><code>Selah Exporter: Export whole vault</code></li>
    </ul>
  </li>
  <li>Converts Obsidian formatting to Selah blocks:
    <ul>
      <li>Callouts (<code>&gt; [!note]</code>, <code>&gt; [!tip]</code>, etc.)</li>
      <li>Scripture callouts (<code>&gt; [!bible]</code>) → Selah scripture blocks</li>
      <li><code>image-grid</code> / <code>gallery</code> code blocks → Selah image galleries</li>
      <li>Local images, video, audio, PDFs, attachments</li>
      <li><code>==highlight==</code> → Selah highlight</li>
      <li>Wikilinks and Markdown links → Selah links</li>
    </ul>
  </li>
  <li>Checks for missing or outside-vault links before exporting</li>
  <li>Optional daily-note renaming (<code>2026-10-12</code> → <code>October 12, 2026</code>)</li>
  <li>Category folders (default: <code>Daily, Dreams</code>) exported as separate packs</li>
</ul>

<h2>Requirements</h2>
<div class="note"><strong>Desktop only.</strong> Uses Electron’s save dialog and Node <code>fs</code> to write <code>.selahpack</code> files outside the vault.</div>

<h2>Installation</h2>

<h3>Via BRAT (recommended)</h3>
<ol>
  <li>Install <strong>BRAT</strong> from Community Plugins.</li>
  <li>Open BRAT settings → <strong>Add Beta plugin</strong>.</li>
  <li>Paste the repo URL: <code>https://github.com/El3ctricFX/obsidian-selah-export</code></li>
  <li>Enable <strong>Selah Exporter</strong> in Community Plugins.</li>
</ol>

<h3>Manual</h3>
<p>Copy this folder to:</p>
<pre>&lt;vault&gt;/.obsidian/plugins/selah-exporter/</pre>
<p>Then enable it in <strong>Settings → Community Plugins</strong>.</p>

<h2>Usage</h2>
<ul>
  <li>Command palette → <code>Selah Exporter: Export current note</code> or <code>Export whole vault</code></li>
  <li>Or right-click a note or folder in the file explorer → <strong>Export as Selah</strong></li>
</ul>
<p>Exports open a save dialog and write <code>.selahpack</code> files wherever you choose. When exporting multiple category folders, one pack is written per category (<code>&lt;name&gt; - Daily.selahpack</code>, <code>&lt;name&gt; - Dreams.selahpack</code>, etc.).</p>

<h2>Settings</h2>
<ul>
  <li><strong>Category folders</strong> — comma-separated folder names; each gets its own pack</li>
  <li><strong>Rename daily notes</strong> — turns <code>YYYY-MM-DD</code> into <code>Month D, YYYY</code> for Selah’s journal</li>
</ul>

</body>
</html>
