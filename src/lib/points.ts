export interface AnswerPoints {
  lead: string;
  points: string[];
}

const LINE_MARK = /^\s*(?:[•▪‣*-]|\(?\d{1,2}[.)])\s+/;

function balanced(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}

/** Splits on `;`, ignoring those inside brackets when the brackets are well formed. */
function splitSemicolons(text: string): string[] {
  const respectDepth = balanced(text);
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (respectDepth && (ch === '(' || ch === '[')) depth++;
    if (respectDepth && (ch === ')' || ch === ']')) depth--;
    if (ch === ';' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** "1) … 2) … 3) …" written inline; numbers must run 1, 2, 3 with no gaps. */
function splitNumbered(text: string): AnswerPoints | null {
  const marks: Array<{ at: number; end: number }> = [];
  const re = /(^|[\s:;.–—])\(?(\d{1,2})\)\s*/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (Number(m[2]) === marks.length + 1) marks.push({ at: m.index + m[1].length, end: re.lastIndex });
  }
  if (marks.length < 3) return null;
  return {
    lead: text.slice(0, marks[0].at),
    points: marks.map((mark, i) => text.slice(mark.end, marks[i + 1]?.at ?? text.length)),
  };
}

const tidy = (s: string) =>
  s
    .trim()
    .replace(/[;,]+$/, '')
    .trim();

/**
 * Breaks a model answer into the separate points an examiner would look for.
 * Returns no points when the answer is not a list of at least three.
 */
export function splitPoints(answer: string): AnswerPoints {
  const text = answer.trim();
  const none = { lead: text, points: [] };
  if (!text) return none;

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.filter((l) => LINE_MARK.test(l)).length >= 3) {
    const lead: string[] = [];
    const points: string[] = [];
    for (const line of lines) {
      if (LINE_MARK.test(line)) points.push(tidy(line.replace(LINE_MARK, '')));
      else if (points.length === 0) lead.push(line);
      else points.push(tidy(line));
    }
    return { lead: lead.join('\n'), points: points.filter(Boolean) };
  }

  const numbered = splitNumbered(text);
  if (numbered) {
    return { lead: numbered.lead.trim(), points: numbered.points.map(tidy).filter(Boolean) };
  }

  const parts = splitSemicolons(text).map(tidy).filter(Boolean);
  return parts.length >= 3 ? { lead: '', points: parts } : none;
}

/** Grade suggested by the share of points recalled. */
export function gradeForCoverage(covered: number, total: number): 0 | 1 | 2 | 3 {
  const share = total ? covered / total : 0;
  if (share < 0.4) return 0;
  if (share < 0.65) return 1;
  return share < 1 ? 2 : 3;
}
