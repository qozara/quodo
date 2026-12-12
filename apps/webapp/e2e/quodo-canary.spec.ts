import { test, expect } from '@playwright/test';

function toBase64Url(json: string): string {
  return Buffer.from(json, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test.describe('Quodo Canary PWA End-to-End Flows', () => {
  test('creates local tasks, switches views, and imports External AI Agent tasks via #qozara_cmd', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('canary-banner')).toBeVisible();

    // Quick-add a task with inline tokens
    await page.getByTestId('quick-add-input').fill('Prepare Canary UAT checklist !high #Work');
    await page.getByTestId('quick-add-submit-btn').click();
    await expect(page.getByText('Prepare Canary UAT checklist')).toBeVisible();

    // Trigger incoming #qozara_cmd deep link from an external AI agent
    const envelopeJson = JSON.stringify({
      v: 1,
      appId: 'quodo',
      cmdId: `pw-e2e-${Date.now()}`,
      action: 'add_tasks',
      payload: {
        items: [
          {
            title: 'Order espresso beans',
            priority: 'low',
            listName: 'Groceries',
          },
        ],
      },
    });
    await page.goto(`/#qozara_cmd=${toBase64Url(envelopeJson)}`);

    await expect(page.getByTestId('batch-task-review-modal')).toBeVisible();
    // Hash fragment is immediately scrubbed for privacy & replay hygiene
    expect(page.url()).not.toContain('qozara_cmd=');

    await page.getByTestId('review-confirm-save-btn').click();
    await expect(page.getByText('Order espresso beans')).toBeVisible();

    // Verify wrong-app #qozara_cmd displays visible AgentIngressBanner feedback
    const wrongAppJson = JSON.stringify({
      v: 1,
      appId: 'quozen',
      cmdId: `pw-e2e-wrong-${Date.now()}`,
      action: 'add_expense',
      payload: { amount: 15 },
    });
    await page.goto(`/#qozara_cmd=${toBase64Url(wrongAppJson)}`);
    await expect(page.getByTestId('agent-ingress-banner')).toBeVisible();
    await expect(page.getByTestId('agent-ingress-banner-message')).toContainText('quozen');

    // Open Settings and verify Diagnostics drawer works cleanly in Canary
    await page.getByTestId('btn-open-settings').click();
    await page.getByTestId('agent-wizard-diagnostics-toggle').click();
    await expect(page.getByTestId('agent-wizard-diagnostics-events')).toContainText('APP_ID_MISMATCH');
  });
});
