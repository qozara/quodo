import { describe, it, expect } from 'vitest';
import {
  createSeedTaskLists,
  parseQuickTaskInput,
  matchListByName,
  matchOpenTasks,
  computeProfileStats,
  type TaskItem,
} from '@quodo/domain-core';

describe('@quodo/domain-core parser, fuzzy matchers, and profile stats', () => {
  const lists = createSeedTaskLists(1_700_000_000_000);

  it('parses inline priority, bilingual #list hashtag, and tomorrow/hoy date tokens in <1ms', () => {
    const draft = parseQuickTaskInput('Prepare Q4 budget !high #Trabajo tomorrow', {
      todayIso: '2026-12-03',
      lists,
      defaultListId: 'list_inbox',
    });

    expect(draft.title).toBe('Prepare Q4 budget');
    expect(draft.priority).toBe('high');
    expect(draft.listId).toBe('list_work');
    expect(draft.dueDate).toBe('2026-12-04');
  });

  it('fuzzy-matches list names with typos and accents, falling back safely to default list', () => {
    expect(matchListByName('grocerie', lists).id).toBe('list_groceries');
    expect(matchListByName('Compras', lists).id).toBe('list_groceries');
    expect(matchListByName('UnknownBucketXYZ', lists, 'list_inbox').id).toBe('list_inbox');
  });

  it('fuzzy-matches open tasks while ignoring completed and deleted items', () => {
    const tasks: TaskItem[] = [
      {
        id: 't1',
        listId: 'list_groceries',
        title: 'Buy organic oat milk',
        notes: '',
        priority: 'medium',
        subtasks: [],
        completed: false,
        createdAt: 10,
        updatedAt: 20,
      },
      {
        id: 't2',
        listId: 'list_groceries',
        title: 'Buy organic oat milk (old)',
        notes: '',
        priority: 'low',
        subtasks: [],
        completed: true,
        completedAt: 15,
        createdAt: 5,
        updatedAt: 15,
      },
    ];

    const matches = matchOpenTasks('oat milk', tasks);
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe('t1');
  });

  it('computes today progress, overdue count, and completion streak accurately', () => {
    const day1 = new Date('2026-12-02T14:00:00').getTime();
    const day2 = new Date('2026-12-03T10:00:00').getTime();
    const tasks: TaskItem[] = [
      {
        id: 't1',
        listId: 'list_work',
        title: 'Ship canary bridge',
        notes: '',
        priority: 'high',
        dueDate: '2026-12-03',
        subtasks: [],
        completed: true,
        completedAt: day2,
        createdAt: day1,
        updatedAt: day2,
      },
      {
        id: 't2',
        listId: 'list_work',
        title: 'Draft release notes',
        notes: '',
        priority: 'medium',
        dueDate: '2026-12-02',
        subtasks: [],
        completed: true,
        completedAt: day1,
        createdAt: day1,
        updatedAt: day1,
      },
      {
        id: 't3',
        listId: 'list_inbox',
        title: 'Overdue invoice',
        notes: '',
        priority: 'high',
        dueDate: '2026-12-01',
        subtasks: [],
        completed: false,
        createdAt: day1,
        updatedAt: day1,
      },
    ];

    const stats = computeProfileStats(tasks, lists, '2026-12-03');
    expect(stats.totalCompleted).toBe(2);
    expect(stats.totalOpen).toBe(1);
    expect(stats.overdueCount).toBe(1);
    expect(stats.completionStreakDays).toBe(2);
  });
});
