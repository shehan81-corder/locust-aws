#!/usr/bin/env node
/**
 * Playwright driver for Locust web UI.
 * Starts both servers if needed, drives the UI, takes screenshots.
 *
 * Usage:
 *   node .claude/skills/run-locust/driver.mjs [action]
 *
 * Actions:
 *   start       - Start backend + Vite dev server (default)
 *   screenshot  - Take a screenshot of the current UI state
 *   snapshot    - Print accessibility tree of current page
 *   stop        - Stop both servers
 */

import { chromium } from 'playwright';
import { execSync, spawn } from 'child_process';
import { existsSync } from 'fs';

const BACKEND_PORT = 8089;
const VITE_PORT = 4000;
const VITE_URL = `http://localhost:${VITE_PORT}`;
const BACKEND_URL = `http://localhost:${BACKEND_PORT}/locust/`;
const LOCUSTFILE = 'examples/basic.py';
const SCREENSHOT_DIR = '/tmp/locust-screenshots';

function isPortUp(port) {
  try {
    execSync(`curl -sf -o /dev/null -w '' http://localhost:${port}/ 2>/dev/null || curl -sf -o /dev/null -w '' -L http://localhost:${port}/ 2>/dev/null`);
    return true;
  } catch { return false; }
}

function killPort(port) {
  try { execSync(`fuser -k ${port}/tcp 2>/dev/null || lsof -ti :${port} | xargs kill -9 2>/dev/null`); } catch {}
  try { execSync('sleep 1'); } catch {}
}

function waitForPort(port, timeoutSec = 15) {
  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    if (isPortUp(port)) return true;
    execSync('sleep 0.5');
  }
  throw new Error(`Port ${port} not ready after ${timeoutSec}s`);
}

async function startServers() {
  // Backend
  if (!isPortUp(BACKEND_PORT)) {
    killPort(BACKEND_PORT);
    const locustBin = `${process.cwd()}/.venv/bin/locust`;
    spawn(locustBin, ['-f', LOCUSTFILE, '--web-port', String(BACKEND_PORT)], {
      detached: true, stdio: 'ignore', cwd: process.cwd(),
      env: { ...process.env, PATH: `${process.cwd()}/.venv/bin:${process.env.PATH}` }
    }).unref();
    console.log(`Starting Locust backend on port ${BACKEND_PORT}...`);
    waitForPort(BACKEND_PORT, 20);
    console.log('Backend ready.');
  } else {
    console.log(`Backend already running on port ${BACKEND_PORT}.`);
  }

  // Vite dev server
  if (!isPortUp(VITE_PORT)) {
    killPort(VITE_PORT);
    spawn('yarn', ['dev'], {
      detached: true, stdio: 'ignore', cwd: 'locust/webui'
    }).unref();
    console.log(`Starting Vite dev server on port ${VITE_PORT}...`);
    waitForPort(VITE_PORT);
    console.log('Vite ready.');
  } else {
    console.log(`Vite dev server already running on port ${VITE_PORT}.`);
  }

  console.log(`\nFrontend (hot-reload): ${VITE_URL}`);
  console.log(`Backend API:           ${BACKEND_URL}`);
}

async function takeScreenshot(name = 'screenshot') {
  execSync(`mkdir -p ${SCREENSHOT_DIR}`);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(VITE_URL);
  await page.waitForLoadState('networkidle');
  const path = `${SCREENSHOT_DIR}/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  console.log(`Screenshot saved: ${path}`);
  await browser.close();
  return path;
}

async function takeSnapshot() {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(VITE_URL);
  await page.waitForLoadState('networkidle');
  const snapshot = await page.locator('body').ariaSnapshot();
  console.log(snapshot);
  await browser.close();
}

function stopServers() {
  killPort(BACKEND_PORT);
  killPort(VITE_PORT);
  console.log('Stopped all Locust servers.');
}

const action = process.argv[2] || 'start';
switch (action) {
  case 'start':
    await startServers();
    break;
  case 'screenshot':
    await takeScreenshot(process.argv[3]);
    break;
  case 'snapshot':
    await takeSnapshot();
    break;
  case 'stop':
    stopServers();
    break;
  default:
    console.error(`Unknown action: ${action}`);
    process.exit(1);
}
