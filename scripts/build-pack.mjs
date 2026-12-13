#!/usr/bin/env node
/**
 * Builds the canonical StarkStudy deck pack (`content/pack.json` and `src/content/pack.json`).
 *
 * Usage:
 *   node scripts/build-pack.mjs            # merges known sources; bumps version if content changed
 *   node scripts/build-pack.mjs --bump     # forces a version bump
 *   node scripts/build-pack.mjs --summary "Added Economics deck"
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT_PACK = path.join(ROOT, 'content', 'pack.json');
const SRC_PACK = path.join(ROOT, 'src', 'content', 'pack.json');
const POLITY_HTML = path.join(ROOT, 'Polity flashcards (offline).html');
const INCOMING_DIR = path.join(ROOT, 'content', 'incoming');

const args = process.argv.slice(2);
const forceBump = args.includes('--bump');
const summaryIdx = args.indexOf('--summary');
const customSummary = summaryIdx >= 0 ? args[summaryIdx + 1] : null;

function slug(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function stableHash(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 12);
}

function loadBasePack() {
  if (fs.existsSync(CONTENT_PACK)) {
    return JSON.parse(fs.readFileSync(CONTENT_PACK, 'utf8'));
  }
  if (fs.existsSync(SRC_PACK)) {
    return JSON.parse(fs.readFileSync(SRC_PACK, 'utf8'));
  }
  return {
    version: 1,
    subjects: ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'],
    folders: [],
    cards: [],
  };
}

function parsePolityHtml(filePath) {
  if (!fs.existsSync(filePath)) return { folders: [], cards: [] };
  const html = fs.readFileSync(filePath, 'utf8');
  const start = html.indexOf('window.CARDS=');
  if (start === -1) return { folders: [], cards: [] };
  const end = html.indexOf('</script>', start);
  const code = html.slice(start, end);
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  const raw = Array.isArray(ctx.window.CARDS) ? ctx.window.CARDS : [];
  if (raw.length === 0) return { folders: [], cards: [] };

  const folders = [
    {
      id: 'f-polity',
      name: 'Indian Polity & Constitution',
      parentId: null,
      subject: 'GS2',
    },
  ];
  const chapterFolderId = new Map();
  const cards = [];

  for (const item of raw) {
    const chRaw = String(item.c || '00 General').trim();
    if (!chapterFolderId.has(chRaw)) {
      const numMatch = chRaw.match(/^(\d+)\s+(.+)$/);
      const fid = numMatch ? `f-pol-${numMatch[1]}` : `f-pol-${slug(chRaw)}`;
      const prettyName = numMatch
        ? `${numMatch[1]} · ${numMatch[2].charAt(0).toUpperCase()}${numMatch[2].slice(1)}`
        : chRaw;
      chapterFolderId.set(chRaw, fid);
      folders.push({
        id: fid,
        name: prettyName,
        parentId: 'f-polity',
        subject: 'GS2',
      });
    }

    const stage = item.k === 'P' ? 'Prelims' : item.k === 'M' ? 'Mains' : '';
    const topic = String(item.t || '').trim();
    const tag = [stage, topic].filter(Boolean).join(' · ') || undefined;
    const note = item.p ? `Ref. p.${item.p}` : undefined;

    cards.push({
      id: `c-pol-${item.id}`,
      folderId: chapterFolderId.get(chRaw),
      q: String(item.q || '').trim(),
      a: String(item.a || '').trim(),
      ...(note ? { note } : {}),
      ...(tag ? { tag } : {}),
    });
  }

  return { folders, cards };
}

function loadGs2Supplement() {
  const gs2Path = path.join(ROOT, 'src', 'content', 'gs2.ts');
  if (!fs.existsSync(gs2Path)) return { folders: [], cards: [] };
  const src = fs.readFileSync(gs2Path, 'utf8');

  // Extract GS2_FOLDERS and CARDS cleanly via small sandboxed eval after stripping TS types
  const fMatch = src.match(/const GS2_FOLDERS[^=]*=\s*(\[[\s\S]*?\n\]);/);
  const cMatch = src.match(/const CARDS[^=]*=\s*(\[[\s\S]*?\n\]);/);
  if (!fMatch || !cMatch) return { folders: [], cards: [] };

  const ctx = {};
  vm.runInNewContext(`folders = ${fMatch[1]}; cards = ${cMatch[1]};`, ctx);

  // Skip the old placeholder 'pol' root since Polity now has 844 full cards,
  // and nest the quick polity subtopics under 'f-polity' as reference decks.
  const folderMap = new Map();
  const folders = [];
  for (const [key, name, parentKey] of ctx.folders) {
    if (key === 'pol') {
      folderMap.set('pol', 'f-polity');
      continue;
    }
    const id = `gs2f-${key}`;
    folderMap.set(key, id);
    const isPolityQuick = parentKey === 'pol';
    folders.push({
      id,
      name: isPolityQuick ? `19 · Quick Ref: ${name}` : name,
      parentId: parentKey ? folderMap.get(parentKey) : null,
      subject: 'GS2',
    });
  }

  const cards = ctx.cards.map((c, idx) => ({
    id: `gs2c-${idx + 1}`,
    folderId: folderMap.get(c.f),
    q: c.q,
    a: c.a,
    ...(c.tag ? { tag: c.tag } : {}),
  }));

  return { folders, cards };
}

function loadIncomingDecks() {
  if (!fs.existsSync(INCOMING_DIR)) return { folders: [], cards: [] };
  const folders = [];
  const cards = [];
  const files = fs.readdirSync(INCOMING_DIR).filter((f) => f.endsWith('.json')).sort();
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(INCOMING_DIR, file), 'utf8'));
    if (Array.isArray(raw.folders)) folders.push(...raw.folders);
    if (Array.isArray(raw.cards)) cards.push(...raw.cards);
  }
  return { folders, cards };
}

function main() {
  const base = loadBasePack();
  const prevHash = stableHash({ folders: base.folders, cards: base.cards });

  const folderById = new Map();
  const cardById = new Map();

  for (const f of base.folders || []) folderById.set(f.id, f);
  for (const c of base.cards || []) cardById.set(c.id, c);

  // Upsert Polity HTML cards
  const polity = parsePolityHtml(POLITY_HTML);
  for (const f of polity.folders) folderById.set(f.id, f);
  for (const c of polity.cards) cardById.set(c.id, c);

  // Upsert GS2 supplement (Governance, Social Justice, IR, Quick Ref)
  const gs2 = loadGs2Supplement();
  for (const f of gs2.folders) folderById.set(f.id, f);
  for (const c of gs2.cards) cardById.set(c.id, c);

  // Upsert any incoming JSON packs dropped into content/incoming/
  const incoming = loadIncomingDecks();
  for (const f of incoming.folders) folderById.set(f.id, f);
  for (const c of incoming.cards) cardById.set(c.id, c);

  const folders = Array.from(folderById.values());
  const cards = Array.from(cardById.values());
  const nextHash = stableHash({ folders, cards });

  const changed = nextHash !== prevHash;
  const prevVersion = Number(base.version) || 1;
  const nextVersion = changed || forceBump ? prevVersion + 1 : prevVersion;

  const out = {
    version: nextVersion,
    updatedAt: changed || forceBump || !base.updatedAt ? new Date().toISOString() : base.updatedAt,
    summary:
      customSummary ||
      (changed
        ? `Deck pack v${nextVersion} · ${cards.length} cards across ${folders.length} folders`
        : base.summary || `Deck pack v${nextVersion} · ${cards.length} cards across ${folders.length} folders`),
    subjects: ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'],
    folders,
    cards,
  };

  fs.mkdirSync(path.dirname(CONTENT_PACK), { recursive: true });
  const json = JSON.stringify(out);
  fs.writeFileSync(CONTENT_PACK, json, 'utf8');
  fs.writeFileSync(SRC_PACK, json, 'utf8');

  const bySubj = {};
  for (const c of cards) {
    const s = folderById.get(c.folderId)?.subject || 'unknown';
    bySubj[s] = (bySubj[s] || 0) + 1;
  }

  console.log(`Built StarkStudy pack v${nextVersion} (${changed ? 'updated' : 'unchanged'})`);
  console.log(`Folders: ${folders.length} | Cards: ${cards.length}`);
  console.log('By subject:', bySubj);
  console.log(`Written to:\n  - ${CONTENT_PACK}\n  - ${SRC_PACK}`);
}

main();
