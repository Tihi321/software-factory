import { readText } from './discover.js';

function s(v) { return v == null || v === '' ? null : String(v); }

const count = (text, re) => (text === null ? null : text.split('\n').filter((l) => re.test(l)).length);

/** Lines of the `## <name>` section, up to the next `## ` heading. */
function section(text, name) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^##\\s+${name}\\b`, 'i').test(l));
  if (start === -1) return [];
  const end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/** Proposed lessons still waiting: `- P-nnn` lines before a `## Rejected` heading. */
export function countProposed(text) {
  if (text === null) return null;
  const cut = text.search(/^##\s+Rejected\b/im);
  return count(cut === -1 ? text : text.slice(0, cut), /^\s*-\s+P-\d+/);
}

/** Header of factory/mutations-report.md (written by the factory skill's mutate.mjs). */
export function parseMutations(text) {
  if (text === null) return null;
  const num = (k) => {
    const m = new RegExp(`^${k}:\\s*(\\d+)`, 'im').exec(text);
    return m ? Number(m[1]) : null;
  };
  const escapedIds = section(text, 'Escaped').map((l) => /^\s*-\s+(\S+)/.exec(l)?.[1]).filter(Boolean);
  return { at: /^at:\s*(\S+)/im.exec(text)?.[1] ?? null,
    caught: num('caught'), escaped: num('escaped'), notInjected: num('not-injected'), escapedIds };
}

export async function scanFactory(repo) {
  const file = `${repo.path}/factory/board.json`;
  const text = await readText(file);
  if (text === null) return { factory: [], errors: [] };
  let board;
  try { board = JSON.parse(text); } catch (e) { return { factory: [], errors: [{ file, message: `invalid JSON: ${e.message}` }] }; }
  const list = Array.isArray(board) ? board : Array.isArray(board?.jobs) ? board.jobs : [];
  const jobs = list.filter((j) => j && typeof j === 'object').map((j) => ({
    id: s(j.id), title: s(j.title), branch: s(j.branch), stage: s(j.stage),
    round: typeof j.round === 'number' ? j.round : null,
    gate: s(j.gate), holdout: s(j.holdout),
    decision: s(j.decision), note: s(j.note), updated: s(j.updated),
  }));
  const [lessons, proposed, mutations] = await Promise.all([
    readText(`${repo.path}/factory/lessons.md`),
    readText(`${repo.path}/factory/lessons-proposed.md`),
    readText(`${repo.path}/factory/mutations-report.md`),
  ]);
  return {
    factory: [{ repo: repo.repo, file, jobs,
      lessons: count(lessons, /^\s*-\s+L-\d+/), proposed: countProposed(proposed), mutations: parseMutations(mutations) }],
    errors: [],
  };
}
