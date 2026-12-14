import { defineConfig } from '@playwright/test';
import { DEVICE_PROJECTS, basePlaywrightConfig } from '../../tools/playwright/playwright.base';
import { e2ePort } from '../../tools/playwright/free-port';

const E2E_PORT = e2ePort(4401);
const BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  ...basePlaywrightConfig,
  projects: (DEVICE_PROJECTS ?? []).filter((project) => project.name === 'mobile'),
  testDir: './e2e',
  use: {
    ...basePlaywrightConfig.use,
    baseURL: BASE_URL
  },
  webServer: {
    command: `npx nx run papikapi:serve-e2e --port=${E2E_PORT}`,
    cwd: '../..',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120 * 1000
  }
});
