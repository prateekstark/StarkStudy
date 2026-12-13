export interface ParsedPair {
  q: string;
  a: string;
}

export interface ParseResult {
  items: ParsedPair[];
  errors: string[];
}

const Q_LABEL = /^(?:q(?:uestion)?)\s*[:.)\-]\s*/i;
const A_LABEL = /^(?:a(?:ns(?:wer)?)?|ans)\s*[:.)\-]\s*/i;

function clean(line: string): string {
  return line.replace(/^\s*[-*•]\s+/, '').trim();
}

/**
 * Bulk paste reader. Accepts two shapes, mixed freely:
 *   Q: question line (continuation lines fold into the question)
 *   A: answer line
 * and one-pair-per-line with "|" or tab between question and answer.
 */
export function parseBulk(input: string): ParseResult {
  const items: ParsedPair[] = [];
  const errors: string[] = [];
  const text = input.replace(/\r\n?/g, '\n').trim();
  if (!text) return { items, errors };

  const blocks = text.split(/\n\s*\n+/);
  blocks.forEach((raw, index) => {
    const lines = raw.split('\n').map(clean).filter((l) => l.length > 0);
    if (lines.length === 0) return;
    const label = `Block ${index + 1}`;

    let q = '';
    let a = '';
    let mode: 'q' | 'a' | null = null;
    let labelled = false;
    for (const line of lines) {
      if (Q_LABEL.test(line)) {
        labelled = true;
        mode = 'q';
        q += (q ? ' ' : '') + line.replace(Q_LABEL, '');
        continue;
      }
      if (A_LABEL.test(line)) {
        labelled = true;
        mode = 'a';
        a += (a ? ' ' : '') + line.replace(A_LABEL, '');
        continue;
      }
      if (mode === 'q') q += ' ' + line;
      else if (mode === 'a') a += ' ' + line;
      else if (lines.length === 1) q = line;
      else errors.push(`${label}: line "${line.slice(0, 40)}" is outside a Q:/A: pair.`);
    }

    if (!labelled && lines.length > 1) {
      // multi-line block without labels: fold into a single question is not useful
      errors.push(`${label}: use "Q:" and "A:" lines, or "question | answer" on one line.`);
      return;
    }

    if (!labelled && lines.length === 1) {
      const split = lines[0].split(/\s*[|\t]\s*/);
      if (split.length >= 2) {
        const [lq, ...rest] = split;
        q = lq;
        a = rest.join(' | ');
      } else {
        errors.push(`${label}: no answer found — add "| answer" or an "A:" line.`);
        return;
      }
    }

    q = q.trim();
    a = a.trim();
    if (!q) {
      errors.push(`${label}: question is empty.`);
      return;
    }
    if (!a) {
      errors.push(`${label}: answer is empty for "${q.slice(0, 40)}".`);
      return;
    }
    items.push({ q, a });
  });

  return { items, errors };
}
