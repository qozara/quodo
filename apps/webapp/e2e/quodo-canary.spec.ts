import { test, expect } from '@playwright/test';

function toBase64Url(json: string): string {
  return Buffer.from(json, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test.describe('Quodo Canary PWA End-to-End Flows', () => {
  test('creates local tasks, switches views, and imports External AI Agent tasks via #qozara_cmd and auto-clipboard', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    await expect(page.getByTestId('canary-banner')).toBeVisible();
    // Paste button is hidden by default until user enables it in Settings
    await expect(page.getByTestId('agent-paste-btn')).toHaveCount(0);

    // Quick-add a task with inline tokens
    await page.getByTestId('quick-add-input').fill('Prepare Canary UAT checklist !high #Work');
    await page.getByTestId('quick-add-submit-btn').click();
    await expect(page.getByText('Prepare Canary UAT checklist')).toBeVisible();

    // Verify automatic clipboard ingestion on focus (after 400ms mount debounce) without any Paste button
    await page.waitForTimeout(450);
    const clipboardJson = JSON.stringify({
      v: 1,
      appId: 'quodo',
      cmdId: `pw-e2e-clip-${Date.now()}`,
      action: 'add_tasks',
      payload: {
        items: [{ title: 'Auto clipboard task', priority: 'medium', listName: 'Inbox' }],
      },
    });
    await page.evaluate(async (text) => {
      await navigator.clipboard.writeText(text);
      window.dispatchEvent(new Event('focus'));
    }, clipboardJson);
    await expect(page.getByTestId('batch-task-review-modal')).toBeVisible();
    await page.getByTestId('review-confirm-save-btn').click();
    await expect(page.getByText('Auto clipboard task')).toBeVisible();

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

    // Verify Sync Status Badge opens the interactive Sync Inspector Popover
    await page.getByTestId('header-sync-pill').click();
    await expect(page.getByTestId('header-sync-pill-inspector')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('header-sync-pill-inspector')).not.toBeVisible();

    // Open Settings, verify status-only UserIdentityCard (no ambiguous sign-in), collapsible accordions, and no flexbox clipping
    await page.getByTestId('btn-open-settings').click();
    await expect(page.getByTestId('qzs-user-identity-card-signin')).toHaveCount(0);

    for (const section of [
      'appearance-section',
      'storage-section',
      'ai-section',
      'agent-bridge-section',
      'about-section',
    ]) {
      await page.getByTestId(`${section}-toggle`).click();
    }

    const clippedCount = await page.locator('.qzs-section').evaluateAll((els) =>
      els.filter((el) => el.scrollHeight > el.clientHeight + 2).length,
    );
    expect(clippedCount).toBe(0);

    await page.getByTestId('appearance-section-theme-light').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    const settingsBg = await page
      .getByTestId('settings-modal')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(settingsBg).toBe('rgb(250, 250, 250)');

    await page.getByTestId('agent-wizard-diagnostics-toggle').click();
    await expect(page.getByTestId('agent-wizard-diagnostics-events')).toContainText('APP_ID_MISMATCH');

    // Toggle header Paste AI button ON inside AgentSetupWizard and confirm it appears
    await page.getByTestId('agent-paste-button-toggle').click();
    await expect(page.getByTestId('agent-paste-button-toggle')).toHaveAttribute('aria-checked', 'true');

    await page.getByTestId('settings-modal-close').click();
    await expect(page.getByTestId('agent-paste-btn')).toBeVisible();
    await page.getByTestId('btn-open-profile').click();
    const profileBg = await page
      .locator('[data-testid="profile-modal"] > div')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(profileBg).toBe('rgb(255, 255, 255)');
  });
});
