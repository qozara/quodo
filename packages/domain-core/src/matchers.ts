import type { TaskItem, TaskList } from './models.js';

export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeComparable(value: string): string {
  return stripAccents(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

export function levenshteinDistance(a: string, b: string): number {
  const an = a.length;
  const bn = b.length;
  if (an === 0) return bn;
  if (bn === 0) return an;

  const matrix: number[][] = Array.from({ length: bn + 1 }, () =>
    new Array<number>(an + 1).fill(0)
  );
  for (let i = 0; i <= an; i += 1) matrix[0][i] = i;
  for (let j = 0; j <= bn; j += 1) matrix[j][0] = j;

  for (let j = 1; j <= bn; j += 1) {
    for (let i = 1; i <= an; i += 1) {
      if (b.charAt(j - 1) === a.charAt(i - 1)) {
        matrix[j][i] = matrix[j - 1][i - 1];
      } else {
        matrix[j][i] = Math.min(
          matrix[j - 1][i - 1] + 1,
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1
        );
      }
    }
  }
  return matrix[bn][an];
}

const BILINGUAL_LIST_ALIASES: Record<string, string> = {
  bandeja: 'list_inbox',
  entrada: 'list_inbox',
  trabajo: 'list_work',
  laboral: 'list_work',
  compras: 'list_groceries',
  supermercado: 'list_groceries',
  mercado: 'list_groceries',
};

export function matchListByName(
  query: string | undefined,
  lists: readonly TaskList[],
  fallbackListId?: string
): TaskList {
  const activeLists = lists.filter((l) => !l._deleted);
  const fallback =
    activeLists.find((l) => l.id === fallbackListId) ??
    activeLists.find((l) => l.isDefault) ??
    activeLists[0];

  if (!query || !query.trim() || activeLists.length === 0) {
    return fallback;
  }

  const normQuery = normalizeComparable(query);

  // 1. Exact ID or name match
  const exact = activeLists.find(
    (l) => normalizeComparable(l.name) === normQuery || l.id.toLowerCase() === normQuery
  );
  if (exact) return exact;

  // 2. Built-in bilingual alias match (e.g. "Trabajo" -> Work, "Compras" -> Groceries)
  const aliasTargetId = BILINGUAL_LIST_ALIASES[normQuery];
  if (aliasTargetId) {
    const byAlias = activeLists.find((l) => l.id === aliasTargetId);
    if (byAlias) return byAlias;
  }

  // 3. Prefix / substring match
  const substringMatch = activeLists.find((l) => {
    const normName = normalizeComparable(l.name);
    return normName.includes(normQuery) || normQuery.includes(normName);
  });
  if (substringMatch) return substringMatch;

  // 4. Levenshtein fuzzy match (distance <= 2)
  let bestList: TaskList | null = null;
  let bestDist = Infinity;
  for (const list of activeLists) {
    const dist = levenshteinDistance(normQuery, normalizeComparable(list.name));
    if (dist <= 2 && dist < bestDist) {
      bestDist = dist;
      bestList = list;
    }
  }

  return bestList ?? fallback;
}

export function matchOpenTasks(
  query: string,
  tasks: readonly TaskItem[],
  listFilterId?: string
): TaskItem[] {
  const normQuery = normalizeComparable(query);
  if (!normQuery) return [];

  const queryTokens = normQuery.split(' ').filter((w) => w.length >= 2);
  const candidates = tasks.filter(
    (t) => !t.completed && !t._deleted && (!listFilterId || t.listId === listFilterId)
  );

  const scored: Array<{ task: TaskItem; score: number }> = [];
  for (const task of candidates) {
    const normTitle = normalizeComparable(task.title);
    if (!normTitle) continue;

    if (normTitle === normQuery) {
      scored.push({ task, score: 100 });
      continue;
    }
    if (normTitle.includes(normQuery) || normQuery.includes(normTitle)) {
      scored.push({ task, score: 85 });
      continue;
    }

    if (queryTokens.length > 0) {
      const matchedWords = queryTokens.filter((qt) => normTitle.includes(qt)).length;
      const ratio = matchedWords / queryTokens.length;
      if (ratio >= 0.5) {
        scored.push({ task, score: 50 + Math.round(ratio * 30) });
        continue;
      }
    }

    const dist = levenshteinDistance(normQuery, normTitle);
    if (dist <= 3) {
      scored.push({ task, score: 45 - dist * 5 });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.task.updatedAt - a.task.updatedAt);
  return scored.map((s) => s.task);
}
