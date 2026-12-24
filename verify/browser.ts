// Finds a Chromium for the browser checks: CHROMIUM=/path if set, then a copy Playwright already downloaded, then the installed Google Chrome.
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
const cached = () => { try { const p = chromium.executablePath(); return existsSync(p) ? p : undefined; } catch { return undefined; } };
export const launch = () => { const executablePath = process.env.CHROMIUM ?? cached(); return chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' }); };
