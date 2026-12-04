import {
  createFieldGetter,
  escapeFormulaInjection,
  parseBool,
  parseNumber,
  sanitizeString,
  type CollectionSerializer,
  type TabularRow,
} from '@qozara/cloud-sync';
import type { SubtaskItem } from '@quodo/domain-core';

function mapFieldsToHeaders(
  doc: Record<string, unknown>,
  fields: Record<string, unknown>,
  defaultHeaders: string[],
  headers?: string[]
): TabularRow {
  const targetHeaders = headers && headers.length > 0 ? headers : defaultHeaders;
  const normalized = new Map<string, unknown>();
  for (const [key, value] of Object.entries(fields)) {
    normalized.set(key.trim().toLowerCase(), value);
  }
  const values = targetHeaders.map((header) => {
    const key = String(header ?? '').trim().toLowerCase();
    return normalized.has(key) ? normalized.get(key) : undefined;
  });
  return {
    id: String(doc.id ?? ''),
    updatedAt: typeof doc.updatedAt === 'number' ? doc.updatedAt : Date.now(),
    _deleted: Boolean(doc._deleted),
    values,
  };
}

function parseSubtasksJson(raw: unknown): SubtaskItem[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const trimmed = raw.trim();
    const unescaped = trimmed.startsWith("'") ? trimmed.slice(1) : trimmed;
    const parsed: unknown = JSON.parse(unescaped);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && sanitizeString(item.id)
            ? sanitizeString(item.id)
            : `sub-${idx}`,
        title: typeof item.title === 'string' ? sanitizeString(item.title).trim() : '',
        completed: Boolean(item.completed),
      }))
      .filter((s) => s.title.length > 0);
  } catch {
    return [];
  }
}

export const tasksSerializer: CollectionSerializer = {
  headers: [
    'id',
    'listId',
    'title',
    'notes',
    'priority',
    'dueDate',
    'subtasks_json',
    'completed',
    'completedAt',
    'createdAt',
    'updatedAt',
    '_deleted',
  ],
  docToRow(doc: Record<string, unknown>, headers?: string[]): TabularRow {
    const subtasks = Array.isArray(doc.subtasks) ? doc.subtasks : [];
    return mapFieldsToHeaders(
      doc,
      {
        id: escapeFormulaInjection(String(doc.id ?? '')),
        listId: escapeFormulaInjection(String(doc.listId ?? 'list_inbox')),
        title: escapeFormulaInjection(String(doc.title ?? '')),
        notes: escapeFormulaInjection(String(doc.notes ?? '')),
        priority: escapeFormulaInjection(String(doc.priority ?? 'medium')),
        dueDate: doc.dueDate ? escapeFormulaInjection(String(doc.dueDate)) : '',
        subtasks_json: escapeFormulaInjection(JSON.stringify(subtasks)),
        completed: Boolean(doc.completed),
        completedAt: typeof doc.completedAt === 'number' ? doc.completedAt : '',
        createdAt: parseNumber(doc.createdAt, Date.now()),
        updatedAt: parseNumber(doc.updatedAt, Date.now()),
        _deleted: Boolean(doc._deleted),
      },
      this.headers,
      headers
    );
  },
  rowToDoc(row: TabularRow): Record<string, unknown> {
    const getField = createFieldGetter(row);
    const id = sanitizeString(String(getField('id', 0) || row.id));
    const listId = sanitizeString(String(getField('listId', 1) || 'list_inbox'));
    const title = sanitizeString(String(getField('title', 2) || ''));
    const notes = sanitizeString(String(getField('notes', 3) || ''));
    const rawPriority = String(getField('priority', 4) || 'medium');
    const priority =
      rawPriority === 'low' || rawPriority === 'high' ? rawPriority : 'medium';
    const rawDue = sanitizeString(String(getField('dueDate', 5) || '')).trim();
    const subtasks = parseSubtasksJson(getField('subtasks_json', 6));
    const completed = parseBool(getField('completed', 7));
    const rawCompletedAt = getField('completedAt', 8);
    const completedAt =
      rawCompletedAt !== undefined && rawCompletedAt !== ''
        ? parseNumber(rawCompletedAt, 0)
        : undefined;
    const createdAt = parseNumber(getField('createdAt', 9), Date.now());
    const updatedAt = parseNumber(
      getField('updatedAt', 10),
      Number(row.updatedAt ?? Date.now()) || Date.now()
    );
    const deleted = parseBool(getField('_deleted', 11) ?? row._deleted);

    return {
      id,
      listId,
      title,
      notes,
      priority,
      ...(rawDue ? { dueDate: rawDue } : {}),
      subtasks,
      completed,
      ...(completedAt ? { completedAt } : {}),
      createdAt,
      updatedAt,
      _deleted: deleted,
    };
  },
};

export const listsSerializer: CollectionSerializer = {
  headers: [
    'id',
    'name',
    'color',
    'icon',
    'sortOrder',
    'isDefault',
    'createdAt',
    'updatedAt',
    '_deleted',
  ],
  docToRow(doc: Record<string, unknown>, headers?: string[]): TabularRow {
    return mapFieldsToHeaders(
      doc,
      {
        id: escapeFormulaInjection(String(doc.id ?? '')),
        name: escapeFormulaInjection(String(doc.name ?? '')),
        color: escapeFormulaInjection(String(doc.color ?? '#f59e0b')),
        icon: escapeFormulaInjection(String(doc.icon ?? 'inbox')),
        sortOrder: parseNumber(doc.sortOrder, 0),
        isDefault: Boolean(doc.isDefault),
        createdAt: parseNumber(doc.createdAt, Date.now()),
        updatedAt: parseNumber(doc.updatedAt, Date.now()),
        _deleted: Boolean(doc._deleted),
      },
      this.headers,
      headers
    );
  },
  rowToDoc(row: TabularRow): Record<string, unknown> {
    const getField = createFieldGetter(row);
    return {
      id: sanitizeString(String(getField('id', 0) || row.id)),
      name: sanitizeString(String(getField('name', 1) || 'List')),
      color: sanitizeString(String(getField('color', 2) || '#f59e0b')),
      icon: sanitizeString(String(getField('icon', 3) || 'folder')),
      sortOrder: parseNumber(getField('sortOrder', 4), 0),
      isDefault: parseBool(getField('isDefault', 5)),
      createdAt: parseNumber(getField('createdAt', 6), Date.now()),
      updatedAt: parseNumber(
        getField('updatedAt', 7),
        Number(row.updatedAt ?? Date.now()) || Date.now()
      ),
      _deleted: parseBool(getField('_deleted', 8) ?? row._deleted),
    };
  },
};

export const quodoCollectionSerializers: Record<string, CollectionSerializer> = {
  tasks: tasksSerializer,
  lists: listsSerializer,
};
