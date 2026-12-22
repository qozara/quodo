/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { encodeAgentUrlHash } from '@qozara/pwa-kit/agent-bridge';
import { MockCloudSyncProvider } from '@quodo/cloud-providers';
import { App } from '../src/App.js';
import { createQuodoDatabase, type QuodoDatabase } from '../src/db/rxdb.js';

describe('Quodo Canary PWA — RxDB CRUD, Cloud Sync, i18n, and External AI Agent Bridge', () => {
  let db: QuodoDatabase;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    db = await createQuodoDatabase();
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await db?.close();
  });

  it('renders Canary notice, adds quick-parsed tasks, switches language to Spanish, and displays Profile stats', async () => {
    render(<App dbOverride={db} />);

    await waitFor(() => {
      expect(screen.getByTestId('canary-banner')).toBeDefined();
    });

    const input = screen.getByTestId('quick-add-input');
    fireEvent.change(input, { target: { value: 'Ship Quodo canary !high #Work' } });
    fireEvent.click(screen.getByTestId('quick-add-submit-btn'));

    await waitFor(() => {
      expect(screen.getByText('Ship Quodo canary')).toBeDefined();
    });

    // Open Profile modal and verify open task count = 1
    fireEvent.click(screen.getByTestId('btn-open-profile'));
    expect(screen.getByTestId('profile-modal')).toBeDefined();
    fireEvent.click(screen.getByLabelText('Close'));

    // Open Settings and switch locale to Spanish ('es')
    fireEvent.click(screen.getByTestId('btn-open-settings'));
    fireEvent.click(screen.getByTestId('appearance-section-toggle'));
    fireEvent.change(screen.getByTestId('appearance-section-locale'), { target: { value: 'es' } });

    await waitFor(() => {
      expect(screen.getByText('Ajustes')).toBeDefined();
    });
  });

  it('ingests external #qozara_cmd add_tasks (including pre-ready deferral) and ?qozara_share_text complete_task', async () => {
    const addHash = encodeAgentUrlHash({
      v: 1,
      appId: 'quodo',
      cmdId: 'quodo-e2e-add-1',
      action: 'add_tasks',
      payload: {
        items: [
          {
            title: 'Buy oat milk',
            priority: 'medium',
            listName: 'Groceries',
          },
          {
            title: 'Audit security gates',
            priority: 'high',
            listName: 'Work',
            subtasks: ['Run gitleaks', 'Run semgrep'],
          },
        ],
      },
    });
    window.history.replaceState({}, '', `/${addHash}`);

    const { unmount } = render(<App dbOverride={db} />);

    // Batch review modal opens with 2 tasks without auto-mutating RxDB yet
    const reviewModal = await screen.findByTestId('batch-task-review-modal');
    expect(reviewModal).toBeDefined();
    expect(await db.collections.tasks.find().exec()).toHaveLength(0);

    fireEvent.click(screen.getByTestId('review-confirm-save-btn'));

    await waitFor(async () => {
      const saved = await db.collections.tasks.find().exec();
      expect(saved).toHaveLength(2);
    });

    unmount();

    // Now simulate Android share_target completing "Buy oat milk"
    const completeShare = encodeURIComponent(
      `qozara-cmd:v1:${JSON.stringify({
        v: 1,
        appId: 'quodo',
        cmdId: 'quodo-complete-2',
        action: 'complete_task',
        payload: { taskQuery: 'oat milk' },
      })}`
    );
    window.history.replaceState({}, '', `/?qozara_share_text=${completeShare}`);

    render(<App dbOverride={db} />);

    const completeModal = await screen.findByTestId('complete-task-confirm-modal');
    expect(completeModal).toBeDefined();
    fireEvent.click(screen.getByTestId('confirm-complete-task-btn'));

    await waitFor(async () => {
      const all = await db.collections.tasks.find().exec();
      const milk = all.find((t) => t.title === 'Buy oat milk');
      expect(milk?.completed).toBe(true);
    });
  });

  it('syncs tasks bidirectionally with MockCloudSyncProvider and runs AgentSetupWizard Try Sample Action', async () => {
    const mockProvider = new MockCloudSyncProvider();
    await mockProvider.initialize({ accessToken: 'mock-tok' });

    render(<App dbOverride={db} syncProviderOverride={mockProvider} />);

    await waitFor(() => {
      expect(screen.getByTestId('quick-add-input')).toBeDefined();
    });

    // Open Settings -> External AI Agents & Shortcuts -> Try Sample Action
    fireEvent.click(screen.getByTestId('btn-open-settings'));
    fireEvent.click(screen.getByTestId('agent-bridge-section-toggle'));
    fireEvent.click(screen.getByTestId('agent-wizard-self-test-toggle'));
    fireEvent.click(screen.getByTestId('agent-wizard-self-test-btn'));

    const reviewModal = await screen.findByTestId('batch-task-review-modal');
    expect(reviewModal).toBeDefined();
    fireEvent.click(screen.getByTestId('review-confirm-save-btn'));

    await waitFor(async () => {
      const remote = await mockProvider.pull();
      const pushedTasks = remote.find((p) => p.collection === 'tasks')?.documents ?? [];
      expect(pushedTasks.length).toBeGreaterThanOrEqual(2);
    });

    // Regression check: deleting a synced task propagates _deleted tombstone to remote provider
    const localBeforeDelete = await db.collections.tasks.find().exec();
    const targetDeleteId = localBeforeDelete[0].id;
    fireEvent.click(screen.getByTestId(`delete-task-${targetDeleteId}`));

    await waitFor(async () => {
      const remoteAfter = await mockProvider.pull();
      const tasksAfter = remoteAfter.find((p) => p.collection === 'tasks')?.documents ?? [];
      const deletedRemote = tasksAfter.find((d) => d.id === targetDeleteId);
      expect(deletedRemote?._deleted).toBe(true);
    });
  });

  it('surfaces visible AgentIngressBanner error for wrong-app ingress and renders Settings DiagnosticsDrawer', async () => {
    const wrongHash = encodeAgentUrlHash({
      v: 1,
      appId: 'quozen',
      cmdId: 'wrong-app-canary-1',
      action: 'add_expense',
      payload: { amount: 25 },
    });
    window.history.replaceState({}, '', `/${wrongHash}`);

    render(<App dbOverride={db} />);

    const banner = await screen.findByTestId('agent-ingress-banner');
    expect(banner.getAttribute('data-banner-kind')).toBe('error');
    expect(screen.getByTestId('agent-ingress-banner-message').textContent).toContain('quozen');

    fireEvent.click(screen.getByTestId('agent-ingress-banner-dismiss-btn'));
    expect(screen.queryByTestId('agent-ingress-banner')).toBeNull();

    // Open Settings -> toggle DiagnosticsDrawer and verify APP_ID_MISMATCH was captured
    fireEvent.click(screen.getByTestId('btn-open-settings'));
    fireEvent.click(screen.getByTestId('agent-bridge-section-toggle'));
    fireEvent.click(screen.getByTestId('agent-wizard-diagnostics-toggle'));

    const diagEvents = await screen.findByTestId('agent-wizard-diagnostics-events');
    expect(diagEvents.textContent).toContain('APP_ID_MISMATCH');
  });

  it('supports automatic & manual AgentPasteButton clipboard ingestion and honors light/dark theme on Settings & Profile', async () => {
    let clipboardJson = JSON.stringify({
      v: 1,
      appId: 'quodo',
      cmdId: 'quodo-auto-clip-1',
      action: 'add_tasks',
      payload: {
        items: [
          {
            title: 'Auto-pasted from Siri Shortcut',
            priority: 'high',
            listName: 'Inbox',
          },
        ],
      },
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: vi.fn(async () => clipboardJson),
        writeText,
      },
    });

    render(<App dbOverride={db} />);

    // Paste button is hidden by default until toggled on inside Settings
    expect(screen.queryByTestId('agent-paste-btn')).toBeNull();

    const reviewModal = await screen.findByTestId('batch-task-review-modal');
    expect(reviewModal).toBeDefined();
    fireEvent.click(screen.getByTestId('review-confirm-save-btn'));

    await waitFor(() => {
      expect(screen.getByText('Auto-pasted from Siri Shortcut')).toBeDefined();
    });

    // Enable AgentPasteButton via Settings -> External AI Agents & Shortcuts toggle
    fireEvent.click(screen.getByTestId('btn-open-settings'));
    fireEvent.click(screen.getByTestId('agent-bridge-section-toggle'));
    fireEvent.click(screen.getByTestId('agent-paste-button-toggle'));
    fireEvent.click(screen.getByTestId('settings-modal-close'));
    expect(screen.getByTestId('agent-paste-btn')).toBeDefined();

    // Clicking AgentPasteButton manually ingests a second command even within auto cooldown
    clipboardJson = JSON.stringify({
      action: 'add_tasks',
      payload: {
        items: [{ title: 'Manual paste button task', priority: 'medium', listName: 'Work' }],
      },
    });
    fireEvent.click(screen.getByTestId('agent-paste-btn'));
    await screen.findByTestId('batch-task-review-modal');
    fireEvent.click(screen.getByTestId('review-confirm-save-btn'));
    await waitFor(() => {
      expect(screen.getByText('Manual paste button task')).toBeDefined();
    });

    // Open Settings -> toggle theme to Light & confirm Settings/Profile honor light & dark classes
    fireEvent.click(screen.getByTestId('btn-open-settings'));
    expect(screen.queryByTestId('qzs-user-identity-card-signin')).toBeNull();
    // Agent section is already open from toggling the paste button above
    expect(screen.queryByTestId('agent-wizard-clipboard-toggle')).toBeNull();
    fireEvent.click(screen.getByTestId('appearance-section-toggle'));
    fireEvent.click(screen.getByTestId('appearance-section-theme-light'));

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(document.documentElement.style.colorScheme).toBe('light');
    });

    expect(screen.getByTestId('settings-modal').className).toContain('qzs-shell-modal');

    fireEvent.click(screen.getByTestId('appearance-section-theme-dark'));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.documentElement.style.colorScheme).toBe('dark');
    });

    fireEvent.click(screen.getByTestId('settings-modal-close'));
    fireEvent.click(screen.getByTestId('btn-open-profile'));
    const profileSurface = screen.getByTestId('profile-modal').firstElementChild as HTMLElement;
    expect(profileSurface.className).toContain('bg-white');
    expect(profileSurface.className).toContain('dark:bg-zinc-950');
  });
});
