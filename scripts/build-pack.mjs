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
const DRAFTS_DIR = path.join(ROOT, 'content', 'drafts');
// Must match AI_TAG in src/data/session.ts.
const AI_TAG = 'AI-written, not yet checked';
const INCOMING_DIR = path.join(ROOT, 'content', 'incoming');
// Raw source decks are gitignored; look in the repo root first, then new_fcs/.
const ANCIENT_MEDIEVAL_HTML = [
  path.join(ROOT, 'AncientMedieval_Flashcards.html'),
  path.join(ROOT, 'new_fcs', 'AncientMedieval_Flashcards.html'),
].find((p) => fs.existsSync(p));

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

/**
 * Ancient & Medieval India deck. The source HTML only carries slide numbers (`p`), so
 * chapters are assigned by slide range. Card IDs come from the source's own stable `id`.
 * Source fields: t (Q prelims PYQ, F fact, M mains, MAP map/picture), p slide, k topic,
 * f front, b back, cr critical flag, img embedded picture (not supported in-app).
 */
const AM_ROOT = 'f-anmed';
const AM_ERAS = [
  { id: 'f-anmed-ancient', name: 'Ancient India' },
  { id: 'f-anmed-medieval', name: 'Medieval India' },
];
// [chapter number, name, era, slide ranges]
const AM_CHAPTERS = [
  ['01', 'Sources & Historiography', 'ancient', [[1, 16]]],
  ['02', 'Prehistory, Chalcolithic & Megaliths', 'ancient', [[17, 34], [67, 69]]],
  ['03', 'Indus Valley Civilisation', 'ancient', [[35, 66]]],
  ['04', 'Vedic Age', 'ancient', [[70, 95]]],
  ['05', 'Buddhism', 'ancient', [[96, 122]]],
  ['06', 'Jainism & Other Sects', 'ancient', [[123, 141]]],
  ['07', 'Mahajanapadas, Persian & Greek Invasions', 'ancient', [[142, 161]]],
  ['08', 'Mauryan Empire', 'ancient', [[162, 193]]],
  ['09', 'Post-Mauryan: Shungas to Satavahanas', 'ancient', [[194, 224]]],
  ['10', 'Sangam Age & Keeladi', 'ancient', [[225, 242]]],
  ['11', 'Gupta Age', 'ancient', [[243, 277]]],
  ['12', 'Post-Gupta: Harsha, Chalukyas, Pallavas', 'ancient', [[278, 306]]],
  ['13', 'Tripartite Struggle: Pratiharas, Palas, Rashtrakutas', 'medieval', [[307, 321]]],
  ['14', 'Rajput & Regional Kingdoms', 'medieval', [[322, 347]]],
  ['15', 'Arab & Turkish Invasions', 'medieval', [[348, 360]]],
  ['16', 'Delhi Sultanate: Dynasties', 'medieval', [[361, 389]]],
  ['17', 'Delhi Sultanate: Administration & Culture', 'medieval', [[390, 402]]],
  ['18', 'Vijayanagara & Bahmani', 'medieval', [[403, 418]]],
  ['19', 'Provincial Kingdoms', 'medieval', [[419, 427]]],
  ['20', 'Babur, Humayun & Sher Shah', 'medieval', [[428, 441]]],
  ['21', 'Akbar', 'medieval', [[442, 459]]],
  ['22', 'Later Mughals: Jahangir to Aurangzeb & Decline', 'medieval', [[460, 481]]],
];
const AM_STAGE = { Q: 'Prelims PYQ', F: 'Fact', M: 'Mains', MAP: 'Map', A: 'Slide recall' };

function parseAncientMedievalHtml(filePath) {
  if (!filePath) return { folders: [], cards: [] };
  const html = fs.readFileSync(filePath, 'utf8');
  const marker = 'const DATA=';
  const start = html.indexOf(marker);
  if (start === -1) return { folders: [], cards: [] };
  // DATA is a JSON array literal followed by `;`; slice to the first `;const ` after it.
  const end = html.indexOf(';const ', start);
  const raw = JSON.parse(html.slice(start + marker.length, end));
  if (!Array.isArray(raw) || raw.length === 0) return { folders: [], cards: [] };

  const folders = [
    { id: AM_ROOT, name: 'Ancient & Medieval India', parentId: null, subject: 'GS1' },
    { id: `${AM_ROOT}-00`, name: '00 · PYQ Bank (Critical)', parentId: AM_ROOT, subject: 'GS1' },
    ...AM_ERAS.map((e) => ({ ...e, parentId: AM_ROOT, subject: 'GS1' })),
  ];
  const chapterFor = new Map();
  for (const [num, name, era, ranges] of AM_CHAPTERS) {
    const id = `${AM_ROOT}-${num}`;
    folders.push({ id, name: `${num} · ${name}`, parentId: `${AM_ROOT}-${era}`, subject: 'GS1' });
    for (const [a, b] of ranges) for (let p = a; p <= b; p++) chapterFor.set(p, id);
  }

  const cards = [];
  for (const item of raw) {
    const slide = Number(item.p) || 0;
    const folderId = slide === 0 ? `${AM_ROOT}-00` : chapterFor.get(slide);
    if (!folderId) throw new Error(`Ancient/Medieval card ${item.id}: slide ${slide} has no chapter`);
    const topic = String(item.k || '').trim();
    const stage = AM_STAGE[item.t] || '';
    // Topics like "Prelims 1996" or "PYQ 2024 · Pahlavi" already say what they are.
    const base = /^(Prelims|PYQ|Mains|CDS)\b/.test(topic) ? topic : [stage, topic].filter(Boolean).join(' · ');
    const tag = item.cr ? `Critical · ${base}` : base;
    const notes = [];
    if (slide > 0) notes.push(`Slide ${slide}`);
    if (item.img) notes.push('Has a map/picture in the original HTML deck');
    cards.push({
      id: `c-anmed-${item.id}`,
      folderId,
      q: String(item.f || '').trim(),
      a: String(item.b || '').trim(),
      ...(notes.length ? { note: notes.join(' · ') } : {}),
      ...(tag ? { tag } : {}),
    });
  }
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

/**
 * Fills cards that have no answer from `content/drafts/*.txt` ("@card-id" line, then the answer)
 * and tags them as AI-written. A card with a real answer is never touched.
 */
function applyDraftAnswers(cardById) {
  if (!fs.existsSync(DRAFTS_DIR)) return 0;
  let filled = 0;
  for (const file of fs.readdirSync(DRAFTS_DIR).filter((f) => f.endsWith('.txt')).sort()) {
    const blocks = fs.readFileSync(path.join(DRAFTS_DIR, file), 'utf8').split(/^@/m).slice(1);
    for (const block of blocks) {
      const [id, ...lines] = block.split('\n');
      const card = cardById.get(id.trim());
      if (!card) throw new Error(`${file}: no card with id ${id.trim()}`);
      if (card.a.trim() && card.tag !== AI_TAG) continue;
      const { needsAnswer, ...rest } = card;
      cardById.set(card.id, { ...rest, a: lines.join('\n').trim(), tag: AI_TAG });
      filled++;
    }
  }
  return filled;
}

const STAGES = [
  { key: 'prelims', name: 'Prelims', test: /^(Critical · )?Prelims\b/i },
  { key: 'mains', name: 'Mains', test: /^(Critical · )?Mains\b/i },
];
const STAGE_FOLDER = /--(prelims|mains)$/;

function examStage(card) {
  const tag = (card.tag || '').trim();
  return STAGES.find((s) => s.test.test(tag)) || null;
}

/**
 * Moves every card tagged Prelims… or Mains… into a "Prelims" or "Mains" subfolder
 * of the folder it belongs to (ids `<folder>--prelims` / `<folder>--mains`).
 * Untagged cards stay in the parent folder. Idempotent: a card already in a stage
 * folder is first taken back to its parent, so rebuilding gives the same pack.
 */
function splitByExamStage(folderById, cardById) {
  for (const card of cardById.values()) {
    let home = card.folderId;
    if (STAGE_FOLDER.test(home)) home = folderById.get(home)?.parentId || home.replace(STAGE_FOLDER, '');
    const parent = folderById.get(home);
    const stage = examStage(card);
    if (!parent || !stage) {
      card.folderId = home;
      continue;
    }
    const stageId = `${home}--${stage.key}`;
    if (!folderById.has(stageId)) {
      folderById.set(stageId, { id: stageId, name: stage.name, parentId: home, subject: parent.subject });
    }
    card.folderId = stageId;
  }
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

  // Upsert Ancient & Medieval India HTML cards
  const anmed = parseAncientMedievalHtml(ANCIENT_MEDIEVAL_HTML);
  for (const f of anmed.folders) folderById.set(f.id, f);
  for (const c of anmed.cards) cardById.set(c.id, c);

  // Upsert any incoming JSON packs dropped into content/incoming/
  const incoming = loadIncomingDecks();
  for (const f of incoming.folders) folderById.set(f.id, f);
  for (const c of incoming.cards) cardById.set(c.id, c);

  const drafted = applyDraftAnswers(cardById);
  splitByExamStage(folderById, cardById);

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
  console.log(`AI-written answers: ${drafted}`);
  console.log(`Written to:\n  - ${CONTENT_PACK}\n  - ${SRC_PACK}`);
}

main();
