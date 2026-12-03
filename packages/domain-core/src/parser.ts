import { matchListByName } from './matchers.js';
import type { TaskDraft, TaskList, TaskPriority } from './models.js';

export function formatLocalDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidIsoDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface ParseQuickTaskOptions {
  todayIso?: string;
  lists: readonly TaskList[];
  defaultListId?: string;
}

/**
 * Deterministic <1ms inline parser supporting:
 * - Priority tokens: `!high`, `!alta`, `p1`, `!medium`, `!med`, `!media`, `p2`, `!low`, `!baja`, `p3`
 * - List hashtags: `#Work`, `#Groceries`, `#Trabajo`, `#Compras`
 * - Date tokens: `today`, `hoy`, `tomorrow`, `mañana`, `manana`, or explicit `YYYY-MM-DD`
 */
export function parseQuickTaskInput(
  rawInput: string,
  options: ParseQuickTaskOptions
): TaskDraft {
  const todayIso = options.todayIso ?? formatLocalDate();
  let working = rawInput.trim();
  let priority: TaskPriority = 'medium';
  let dueDate: string | undefined;
  let explicitListToken: string | undefined;

  // 1. Priority markers
  const priorityPatterns: Array<{ regex: RegExp; level: TaskPriority }> = [
    { regex: /(?:^|\s)(?:!high|!alta|!urgent|p1)(?=\s|$)/i, level: 'high' },
    { regex: /(?:^|\s)(?:!medium|!med|!media|p2)(?=\s|$)/i, level: 'medium' },
    { regex: /(?:^|\s)(?:!low|!baja|p3)(?=\s|$)/i, level: 'low' },
  ];
  for (const { regex, level } of priorityPatterns) {
    if (regex.test(working)) {
      priority = level;
      working = working.replace(regex, ' ').trim();
      break;
    }
  }

  // 2. List hashtag (#Work, #Compras)
  const listMatch = working.match(/(?:^|\s)#([\p{L}\p{N}_-]+)(?=\s|$)/u);
  if (listMatch?.[1]) {
    explicitListToken = listMatch[1];
    working = working.replace(listMatch[0], ' ').trim();
  }

  // 3. Explicit ISO date YYYY-MM-DD
  const isoMatch = working.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/);
  if (isoMatch?.[1] && isValidIsoDate(isoMatch[1])) {
    dueDate = isoMatch[1];
    working = working.replace(isoMatch[0], ' ').trim();
  } else {
    const tomorrowRegex = /(?:^|\s)(?:tomorrow|mañana|manana)(?=\s|$)/i;
    const todayRegex = /(?:^|\s)(?:today|hoy)(?=\s|$)/i;
    if (tomorrowRegex.test(working)) {
      dueDate = addDaysIso(todayIso, 1);
      working = working.replace(tomorrowRegex, ' ').trim();
    } else if (todayRegex.test(working)) {
      dueDate = todayIso;
      working = working.replace(todayRegex, ' ').trim();
    }
  }

  const cleanTitle = working.replace(/\s+/g, ' ').trim() || rawInput.trim();
  const matchedList = matchListByName(
    explicitListToken,
    options.lists,
    options.defaultListId
  );

  return {
    title: cleanTitle,
    notes: '',
    priority,
    ...(dueDate ? { dueDate } : {}),
    listId: matchedList?.id ?? options.defaultListId ?? 'list_inbox',
    listName: matchedList?.name,
    subtasks: [],
  };
}
