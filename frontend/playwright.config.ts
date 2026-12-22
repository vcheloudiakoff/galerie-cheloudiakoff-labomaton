import { defineConfig } from '@playwright/test'

/** Parcourt le site qui tourne en local, avec le Chrome installé. Lecture seule. */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  outputDir: './test-results',
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:5173', channel: 'chrome' },
  projects: [
    { name: 'ordinateur', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
})
