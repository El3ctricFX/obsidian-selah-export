const { Plugin, PluginSettingTab, Setting, Notice, TFile, TFolder,
  parseYaml, getFrontMatterInfo, Modal } = require("obsidian");

const DEFAULTS = { renameDaily: true, categories: "Daily, Dreams" };
const IMAGE = /^(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
const VIDEO = /^(mp4|webm|mov|mkv|m4v)$/i;
const AUDIO = /^(mp3|wav|ogg|m4a|flac|aac)$/i;
const CALLOUTS = {
  note: ["📝", "blue"], info: ["ℹ️", "blue"], tip: ["💡", "green"], success: ["✅", "green"],
  question: ["❓", "yellow"], warning: ["⚠️", "orange"], danger: ["⛔", "red"],
  failure: ["❌", "red"], bug: ["🐛", "red"], example: ["📋", "purple"], quote: ["💬", "gray"],
};

const escAttr = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/\n/g, "&#10;");
const encSeg = (s) => encodeURIComponent(s).replace(/\(/g, "%28").replace(/\)/g, "%29");
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// Mirrors serializeNoteFile() in Selah's src/noteFormat.ts
function frontmatterBlock(fm) {
  const lines = [];
  for (let [key, v] of Object.entries(fm)) {
    if (!/^[\w-]+$/.test(key) || v === undefined || v === null || v === "") continue;
    if (v instanceof Date) v = v.toISOString();
    if (Array.isArray(v)) {
      if (!v.length) continue;
      const simple = v.every((x) => typeof x === "string" && !/[\n\r,]/.test(x));
      lines.push(simple ? `${key}: [${v.join(", ")}]` : `${key}: json:${JSON.stringify(v)}`);
    } else if (typeof v === "object") {
      lines.push(`${key}: json:${JSON.stringify(v)}`);
    } else if (typeof v === "string") {
      const risky = /[\r\n]/.test(v) || (!["created", "modified", "icon", "color"].includes(key) &&
        (/[:#]/.test(v) || /^[-\[{>]/.test(v) || /^(true|false|-?\d+(\.\d+)?)$/.test(v)));
      lines.push(`${key}: ${risky ? JSON.stringify(v) : v}`);
    } else lines.push(`${key}: ${v}`);
  }
  return lines.length ? `---\n${lines.join("\n")}\n---\n\n` : "";
}

// > [!bible] [Matthew 6:9-13 - NLT](url)  becomes a Selah scripture block
function scripture(title, body) {
  const label = title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim();
  const [ref, version] = label.split(/\s+[-–—]\s+/);
  const reference = (ref || "Scripture") + (version && !/^kjv$/i.test(version) ? ` (${version})` : "");
  const text = body.flatMap((line) => {
    const verse = /^(\d+)\.?\s+(.*)$/.exec(line.trim());
    if (!verse) return line.split(/<br\s*\/?>/i);
    return [`${verse[1]} ${verse[2].replace(/<br\s*\/?>/gi, " ")}`]; // one verse per line
  }).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  return `::: scripture reference="${escAttr(reference)}" text="${escAttr(text)}" collapsed="false"`;
}

// Selah callouts hold a single paragraph, so complex ones stay as blockquotes.
function convertCallouts(text) {
  return text.replace(/^> ?\[!([\w-]+)\][+-]?[ \t]*(.*)((?:\n>.*)*)/gm, (_m, type, title, rest) => {
    const body = rest.split("\n").slice(1).map((l) => l.replace(/^> ?/, ""));
    if (type.toLowerCase() === "bible") return scripture(title, body);
    const [icon, color] = CALLOUTS[type.toLowerCase()] || ["💡", "gray"];
    const complex = body.some((l) => !l.trim() || /^\s*([-*+]\s|\d+\.\s|>|\||#|!\[|```|\u0000)/.test(l));
    if (complex) {
      const head = `> ${icon} **${title || type}**`;
      return [head, ">", ...body.map((l) => `> ${l}`)].join("\n");
    }
    const inner = [title && `**${title}**`, ...body].filter(Boolean).join(" ") || type;
    return `::: callout icon="${icon}" color="${color}"\n${inner}\n:::`;
  });
}

// resolve(linkPath) returns { name, extension } for a vault attachment, or null.
function convertBody(body, noteName, resolve, linkName) {
  const code = [];
  // image-grid / gallery code blocks become Selah galleries
  const gallery = (block, content) => {
    const cells = [];
    for (const m of content.matchAll(/!\[\[([^\]\n]+)\]\]|!\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
      const file = resolve(safeDecode((m[1] || m[2]).split("|")[0].trim()));
      if (file) cells.push({ src: `assets/${encSeg(noteName)}/${encSeg(file.name)}`, caption: "", fit: "cover" });
    }
    if (!cells.length) return block;
    const cols = Math.min(Math.max(parseInt(/columns:\s*(\d+)/i.exec(content)?.[1], 10) || 3, 1), 6, cells.length);
    const rows = [];
    for (let i = 0; i < cells.length; i += cols) {
      const row = cells.slice(i, i + cols);
      while (row.length < cols) row.push({ src: "", caption: "" });
      rows.push(row);
    }
    const attr = (v) => escAttr(JSON.stringify(v));
    const out = `::: imagegallery grid="${attr(rows)}" gap="8" colWidths="${attr(Array(cols).fill(1))}" rowHeights="${attr(rows.map(() => 220))}"`;
    return `\n\n\u0000${code.push(out) - 1}\u0000\n\n`;
  };

  let text = body.replace(/\r\n/g, "\n")
    .replace(/^[ \t]*```[ \t]*(?:image-grid|gallery)[ \t]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gim, gallery)
    .replace(
    /(^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\2[ \t]*$)|(`[^`\n]+`)/gm,
    (m) => `\u0000${code.push(m) - 1}\u0000`);

  const asset = (target, width, label) => {
    const file = resolve(target);
    if (!file) return null;
    const rel = `assets/${noteName}/${file.name}`;
    if (IMAGE.test(file.extension)) {
      const url = `assets/${encSeg(noteName)}/${encSeg(file.name)}`;
      return `\n\n![image](${url}${width ? `?w=${width}` : ""})\n\n`;
    }
    const kind = VIDEO.test(file.extension) ? "video" : AUDIO.test(file.extension) ? "audio" : "attachment";
    return `\n\n::: ${kind} src="${escAttr(rel)}" caption="${escAttr(label)}" fileName="${escAttr(file.name)}"\n\n`;
  };

  text = text.replace(/%%[\s\S]*?%%/g, "");
  // ![alt](local/file.png) and [label](local/file.pdf)
  text = text.replace(/(!?)\[([^\]\n]*)\]\((<[^>\n]+>|(?:[^()\n]|\([^)\n]*\))+)\)/g, (m, bang, label, raw) => {
    const target = safeDecode(raw.replace(/^<|>$/g, ""));
    if (/^[a-z][\w+.-]*:|^#|\.md(#|$)/i.test(target)) return m;
    return asset(target, null, bang ? "" : label) ?? m;
  });
  // ![[file.png|300]] and ![[Other note]]
  text = text.replace(/!\[\[([^\]\n]+)\]\]/g, (_m, inner) => {
    const [target, size] = inner.split("|");
    const width = /^\d+/.exec(size || "")?.[0];
    return asset(target.split("#")[0].trim(), width, "") ?? `[[${target.split("#")[0].trim()}]]`;
  });
  // [[Note#Heading|Text]] -> [[Note|Text]]
  text = text.replace(/\[\[([^\]\n|]+)(\|[^\]\n]*)?\]\]/g, (m, target, label) => {
    const name = target.split("#")[0].split("/").pop().trim();
    const exported = linkName?.(target.split("#")[0].trim());
    return name ? `[[${exported || name}${label || ""}]]` : m;
  });
  text = text.replace(/==([^=\n]+)==/g, "{{b=yellow}}$1{{/}}");
  text = convertCallouts(text);

  text = text.replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
  return text.replace(/\u0000(\d+)\u0000/g, (_m, i) => code[i]) + "\n";
}

function dailyName(name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(name);
  if (!m) return name;
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return months[+m[2] - 1] ? `${months[+m[2] - 1]} ${+m[3]}, ${m[1]}` : name;
}

// Minimal ZIP writer (stored, UTF-8 names), so no build step or library is needed.
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function zip(entries) {
  const parts = [], central = [];
  let offset = 0;
  if (entries.length > 65535) throw new Error("Too many files for one pack. Export a smaller folder.");
  for (const [path, data] of entries) {
    const name = Buffer.from(path, "utf8");
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = CRC[(crc ^ data[i]) & 255] ^ (crc >>> 8);
    crc = (crc ^ 0xffffffff) >>> 0;
    // fields shared by the local and central headers
    const meta = Buffer.alloc(26);
    meta.writeUInt16LE(20, 0);
    meta.writeUInt16LE(0x0800, 2);
    meta.writeUInt16LE(0x21, 8); // date: 1980-01-01
    meta.writeUInt32LE(crc, 10);
    meta.writeUInt32LE(data.length, 14);
    meta.writeUInt32LE(data.length, 18);
    meta.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from([80, 75, 3, 4]), meta, name]);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    meta.copy(head, 6);
    head.writeUInt32LE(offset, 42);
    central.push(head, name);
    parts.push(local, data);
    offset += local.length + data.length;
    if (offset > 0xf0000000) throw new Error("Pack would be too large. Export a smaller folder.");
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

async function chooseDestination(defaultName) {
  const { remote } = require("electron");
  const result = await remote.dialog.showSaveDialog({
    title: "Save Selah pack",
    defaultPath: `${defaultName}.selahpack`,
    filters: [{ name: "Selah note pack", extensions: ["selahpack"] }],
  });
  return result.canceled ? null : result.filePath;
}

// Selah files journal entries by the "date" property (else "created"),
// so daily notes need the date from their title. Noon avoids timezone shifts.
function journalDate(name) {
  const m = /^([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(name);
  if (!m) return null;
  const month = ["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(m[1]) + 1;
  return month ? `${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}T12:00:00` : null;
}

class LinkWarning extends Modal {
  constructor(app, outside, broken, done) {
    super(app);
    Object.assign(this, { outside, broken, done, choice: "cancel" });
  }

  onOpen() {
    const el = this.contentEl;
    const list = (title, items) => {
      if (!items.length) return;
      el.createEl("p", { text: title });
      const ul = el.createEl("ul");
      items.forEach((text) => ul.createEl("li", { text }));
    };
    el.createEl("h3", { text: "Check your links" });
    list("Linked notes not in this export. Their links work once those notes are in Selah:",
      this.outside.map((f) => f.path));
    list("Links to notes that don't exist in this vault:", this.broken);
    const buttons = new Setting(el);
    const add = (text, choice) => buttons.addButton((b) => b.setButtonText(text)
      .onClick(() => { this.choice = choice; this.close(); }));
    if (this.outside.length) add("Include linked notes", "include");
    add("Export anyway", "anyway");
    add("Cancel", "cancel");
  }

  onClose() {
    this.contentEl.empty();
    this.done(this.choice);
  }
}

class SelahExporter extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    this.addCommand({
      id: "export-current", name: "Export current note",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (file?.extension !== "md") return false;
        if (!checking) this.exportFiles([file]);
        return true;
      },
    });
    this.addCommand({
      id: "export-vault", name: "Export whole vault",
      callback: () => this.exportFiles(this.app.vault.getMarkdownFiles()),
    });
    this.registerEvent(this.app.workspace.on("file-menu", (menu, item) => {
      let files = [];
      if (item instanceof TFile && item.extension === "md") files = [item];
      else if (item instanceof TFolder) {
        files = this.app.vault.getMarkdownFiles().filter((f) => item.isRoot() || f.path.startsWith(item.path + "/"));
      }
      const packName = item instanceof TFolder && !item.isRoot() ? item.name : undefined;
      if (files.length) menu.addItem((i) => i.setTitle("Export as Selah").setIcon("download")
        .onClick(() => this.exportFiles(files, packName)));
    }));
    this.addSettingTab(new SelahSettings(this.app, this));
  }

  categoryOf(file) {
    const categories = String(this.settings.categories ?? DEFAULTS.categories)
      .split(",").map((c) => c.trim()).filter(Boolean);
    const folders = file.path.toLowerCase().split("/").slice(0, -1);
    return categories.find((c) => folders.includes(c.toLowerCase())) || "Other";
  }

  // Keep the original name only if renaming would clash with another note
  // in the SAME category. Different categories go into separate Selah packs
  // and separate destination folders, so a Daily "September 4, 2026" and a
  // Dreams "September 4, 2026" don't clash.
  exportName(file) {
    const renamed = this.settings.renameDaily ? dailyName(file.basename) : file.basename;
    if (renamed === file.basename) return renamed;
    const category = this.categoryOf(file);
    const clash = this.app.vault.getMarkdownFiles().some(
      (f) => f.basename === renamed && this.categoryOf(f) === category
    );
    return clash ? file.basename : renamed;
  }

  // A note belongs to the first category folder found in its path.
  groupFiles(files) {
    const categories = String(this.settings.categories ?? DEFAULTS.categories).split(",").map((c) => c.trim()).filter(Boolean);
    const groups = new Map();
    for (const file of files) {
      const folders = file.path.toLowerCase().split("/").slice(0, -1);
      const category = categories.find((c) => folders.includes(c.toLowerCase())) || "Other";
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(file);
    }
    return groups;
  }

  // Selah finds links by note name, so warn about targets left out of the pack.
  async checkLinks(files) {
    const { metadataCache } = this.app;
    const picked = new Set(files.map((f) => f.path));
    const outside = new Map(), broken = new Set();
    for (const file of files) {
      const cache = metadataCache.getFileCache(file) || {};
      for (const { link } of cache.links || []) {
        const target = link.split("#")[0];
        if (!target || /^[a-z][\w+.-]*:/i.test(target)) continue;
        const found = metadataCache.getFirstLinkpathDest(target, file.path);
        if (!found) broken.add(target);
        else if (found.extension === "md" && !picked.has(found.path)) outside.set(found.path, found);
      }
    }
    if (!outside.size && !broken.size) return files;
    const choice = await new Promise((done) => new LinkWarning(this.app, [...outside.values()], [...broken], done).open());
    if (choice === "include") return [...files, ...outside.values()];
    return choice === "anyway" ? files : null;
  }

  async exportFiles(files, packName) {
    if (!files.length) return;
    try {
      const name = packName || (files.length === 1 ? files[0].basename : this.app.vault.getName());
      files = await this.checkLinks(files);
      if (!files) return;
      const dest = await chooseDestination(name);
      if (!dest) return;
      new Notice("Selah: building pack…");
      const groups = this.groupFiles(files);
      const fs = require("fs");
      for (const [category, group] of groups) {
        let path = dest;
        if (groups.size > 1) {
          // one pack per category, never overwriting a file you didn't pick
          const stem = `${dest.replace(/\.selahpack$/i, "")} - ${category}`;
          path = `${stem}.selahpack`;
          for (let n = 2; fs.existsSync(path); n++) path = `${stem} (${n}).selahpack`;
        }
        const entries = [], notes = [];
        let missing = 0;
        for (let i = 0; i < group.length; i++) missing += await this.addNote(group[i], i, entries, notes);
        const manifest = { format: "selah-pack", version: 1, exportedAt: new Date().toISOString(), notes, pluginBlocks: [] };
        entries.push(["selah-pack.json", Buffer.from(JSON.stringify(manifest, null, 2))]);
        await fs.promises.writeFile(path, zip(entries));
        new Notice(`Selah: saved ${notes.length} note(s) to ${path}` +
          (missing ? ` (${missing} linked file(s) not found)` : ""), 12000);
      }
    } catch (e) {
      console.error("Selah export failed", e);
      new Notice(`Selah export failed: ${e.message}`, 10000);
    }
  }

  async addNote(file, index, entries, notes) {
    const { vault, metadataCache } = this.app;
    const raw = await vault.read(file);
    const info = getFrontMatterInfo(raw);
    const fm = info.exists ? parseYaml(info.frontmatter) || {} : {};
    const name = this.exportName(file);

    const assets = new Map(); // source path -> { file, name, extension }
    const names = new Set();
    let missing = 0;
    const resolve = (linkPath) => {
      const found = metadataCache.getFirstLinkpathDest(linkPath, file.path);
      if (!found || found.extension === "md") {
        if (!found && /\.(png|jpe?g|gif|webp|pdf|mp3|m4a|wav|mp4|mov)$/i.test(linkPath)) missing++;
        return null;
      }
      if (!assets.has(found.path)) {
        let n = found.name;
        for (let i = 2; names.has(n.toLowerCase()); i++) n = `${found.basename}-${i}.${found.extension}`;
        names.add(n.toLowerCase());
        assets.set(found.path, { file: found, name: n, extension: found.extension });
      }
      return assets.get(found.path);
    };

    const body = convertBody(raw.slice(info.exists ? info.contentStart : 0), name, resolve, (target) => {
      const found = target && metadataCache.getFirstLinkpathDest(target, file.path);
      return found && found.extension === "md" ? this.exportName(found) : null;
    });
    const own = /^\d{4}-\d{2}-\d{2}/.exec(String(fm["journal-date"] || ""))?.[0];
    const day = own ? `${own}T12:00:00` : journalDate(dailyName(file.basename));
    const header = frontmatterBlock({
      ...fm,
      ...(day && { date: day }),
      created: day || fm.created || new Date(file.stat.ctime).toISOString(),
      modified: new Date(file.stat.mtime).toISOString(),
    });

    entries.push([`notes/${index}/${name}.selah`, Buffer.from(header + body, "utf8")]);
    for (const a of assets.values()) {
      entries.push([`notes/${index}/assets/${name}/${a.name}`, Buffer.from(await vault.readBinary(a.file))]);
    }
    notes.push({ dir: String(index), file: `${name}.selah`, title: String(fm.title || name) });
    return missing;
  }
}

class SelahSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    this.containerEl.empty();
    const save = () => this.plugin.saveData(this.plugin.settings);
    new Setting(this.containerEl).setName("Category folders")
      .setDesc("Folder names, separated by commas. Each gets its own pack.")
      .addText((t) => t.setValue(this.plugin.settings.categories)
        .onChange(async (v) => { this.plugin.settings.categories = v; await save(); }));
    new Setting(this.containerEl).setName("Rename daily notes")
      .setDesc("2026-10-12 becomes October 12, 2026, as in Selah's journal.")
      .addToggle((t) => t.setValue(this.plugin.settings.renameDaily)
        .onChange(async (v) => { this.plugin.settings.renameDaily = v; await save(); }));
  }
}

module.exports = SelahExporter;
module.exports.test = { journalDate, zip, convertBody, frontmatterBlock, dailyName };
