import { defineConfig } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: join(tmpdir(), 'el-flaco-test-results'),
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  expect: { timeout: 10000 },
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm run start -w @el-flaco/api',
      url: 'http://127.0.0.1:3101/api/v1/health',
      env: { PORT: '3101', NODE_ENV: 'test' },
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'npm run preview -w @el-flaco/web',
      url: 'http://127.0.0.1:4173',
      env: { API_PROXY_TARGET: 'http://127.0.0.1:3101' },
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
});
