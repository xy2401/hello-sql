import fs from 'node:fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const useSystemChrome = Boolean(process.env.PLAYWRIGHT_CHROME_CHANNEL)
  || (!fs.existsSync(chromium.executablePath()) && fs.existsSync('/opt/google/chrome/chrome'));
const chromeChannel = process.env.PLAYWRIGHT_CHROME_CHANNEL || (useSystemChrome ? 'chrome' : undefined);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node node_modules/vitepress/bin/vitepress.js dev docs --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...(chromeChannel ? { channel: chromeChannel } : {}) } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
