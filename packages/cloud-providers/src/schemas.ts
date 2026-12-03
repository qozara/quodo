import type { SchemaDefinition } from '@qozara/cloud-sync-google';

export const QuodoTasksSpreadsheetSchema: SchemaDefinition = {
  version: 1,
  identity: {
    appId: 'quodo',
    docType: 'tasks_workbook',
    legacyMetaSheetNames: ['_quodo_meta'],
    legacyPropertyMatchers: [{ key: 'quodo_doc_type', value: 'tasks_workbook' }],
    legacyRequiredTabs: ['tasks'],
  },
  tabs: [
    {
      name: 'tasks',
      columns: [
        { name: 'id', type: 'string', required: true },
        { name: 'listId', type: 'string', required: true },
        { name: 'title', type: 'string', required: true },
        { name: 'notes', type: 'string' },
        { name: 'priority', type: 'string', required: true },
        { name: 'dueDate', type: 'string' },
        { name: 'subtasks_json', type: 'string' },
        { name: 'completed', type: 'boolean', required: true },
        { name: 'completedAt', type: 'number' },
        { name: 'createdAt', type: 'number', required: true },
        { name: 'updatedAt', type: 'number', required: true },
        { name: '_deleted', type: 'boolean' },
      ],
    },
    {
      name: 'lists',
      columns: [
        { name: 'id', type: 'string', required: true },
        { name: 'name', type: 'string', required: true },
        { name: 'color', type: 'string', required: true },
        { name: 'icon', type: 'string', required: true },
        { name: 'sortOrder', type: 'number', required: true },
        { name: 'isDefault', type: 'boolean', required: true },
        { name: 'createdAt', type: 'number', required: true },
        { name: 'updatedAt', type: 'number', required: true },
        { name: '_deleted', type: 'boolean' },
      ],
    },
    {
      name: '_meta',
      columns: [
        { name: 'key', type: 'string', required: true },
        { name: 'value', type: 'string', required: true },
        { name: 'updatedAt', type: 'string', required: true },
      ],
    },
  ],
};
