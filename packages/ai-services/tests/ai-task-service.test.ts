import { describe, it, expect } from 'vitest';
import { createSeedTaskLists } from '@quodo/domain-core';
import { QuodoTaskAiService, mapRawItemsToTaskDrafts } from '@quodo/ai-services';

describe('@quodo/ai-services task resolution and draft mapping', () => {
  const lists = createSeedTaskLists(1_700_000_000_000);

  it('resolves deterministically when AI provider is disabled', async () => {
    const service = new QuodoTaskAiService({
      proxyUrl: 'https://ai.qozara.org',
      provider: 'disabled',
    });

    const res = await service.resolveTasks({
      prompt: 'Submit quarterly taxes !high #Work 2026-12-15',
      locale: 'en',
      todayIso: '2026-12-03',
      lists,
      defaultListId: 'list_inbox',
    });

    expect(res.source).toBe('deterministic');
    expect(res.drafts).toHaveLength(1);
    expect(res.drafts[0]).toMatchObject({
      title: 'Submit quarterly taxes',
      priority: 'high',
      listId: 'list_work',
      dueDate: '2026-12-15',
    });
  });

  it('maps raw extracted task items with fuzzy list names and subtasks cleanly', () => {
    const drafts = mapRawItemsToTaskDrafts(
      {
        items: [
          {
            title: 'Buy BBQ supplies',
            priority: 'medium',
            listName: 'Compras',
            subtasks: ['Charcoal', 'Veggies'],
          },
        ],
      },
      lists,
      'list_inbox'
    );

    expect(drafts).toHaveLength(1);
    expect(drafts[0].listId).toBe('list_groceries');
    expect(drafts[0].subtasks.map((s) => s.title)).toEqual(['Charcoal', 'Veggies']);
  });
});
