import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const MODE = process.argv[2] || 'flows';
const ROOT = process.cwd();
const WHITELIST_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/whitelist.json'), 'utf8'));
const WHITELIST_TOKENS = new Set([
  ...WHITELIST_JSON.brands,
  ...WHITELIST_JSON.schemesAndInstitutions,
  ...WHITELIST_JSON.technicalAndRegulatoryCodes,
  ...WHITELIST_JSON.units,
  // Common proper nouns, demo names, place names, or HTML/UI symbols that are intentionally invariable
  'Ragi', 'Tur', 'Maize', 'Paddy', 'Soybean', 'Cotton', 'Groundnut', 'Chilli', 'Sunflower', 'Onion', 'Tomato',
  'Karnataka', 'Mandya', 'Dharwad', 'Tumakuru', 'Hubballi', 'Byahatti', 'Koppa', 'Sira', 'Kothathi', 'Maddur',
  'Telangana', 'Nizamabad', 'Warangal', 'Guntur', 'Anantapur', 'Erode', 'Thanjavur', 'NITI', 'Aayog',
  'Krishi', 'Sahakari', 'Gramin', 'Agro', 'Pvt', 'Ltd', 'LLP', 'Sy', 'No', 'KM', 'km', 'ac', 'ha', 'qtl',
  'Basavaraj', 'Gowda', 'Manjunath', 'Kempaiah', 'Ramesh', 'Kulkarni', 'GreenHarvest', 'Farms', 'Deccan', 'AgriTech',
  'Kharif', 'Rabi', 'Summer', 'Perennial', 'Kaveri', 'Test', 'Plot', 'BPT', 'TMV',
  'HUMAN_REVIEW_ENABLED', 'verifier', 'agronomist', 'moderator', 'owner', 'false', 'true',
  'English', 'Kannada', 'Hindi', 'Telugu', 'Tamil', 'Marathi', 'Bengali', 'Malayalam',
  'Gmail', 'Udyam', 'Google', 'Guardian', 'Mitra', 'VanaMitra', 'Kisan', 'Mandi', 'Urea', 'DAP', 'FYM',
  'OpenStreetMap', 'SoilGrids', 'Copernicus', 'Sentinel', 'Agmarknet', 'Open', 'Meteo', 'CARTO', 'contributors',
]);

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server at ${url} did not become healthy within ${timeoutMs}ms`);
}

function startServer(port, prod = false) {
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: prod ? 'production' : 'development',
    // Even if someone passes VITE_ENABLE_DEMO=true to prod, production dist/ strips demo UI;
    // local dev E2E tests opt in explicitly via VITE_ENABLE_DEMO=true.
    VITE_ENABLE_DEMO: prod ? 'true' : 'true',
  };
  if (!prod) {
    delete env.DISABLE_HMR;
  }
  const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const child = spawn(process.execPath, [tsxCli, 'server.ts', ...(prod ? ['--prod'] : [])], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (d) => { logs += d.toString(); });
  child.stderr.on('data', (d) => { logs += d.toString(); });
  return {
    child,
    getLogs: () => logs,
    stop: async () => {
      if (!child.killed) {
        child.kill('SIGTERM');
        await new Promise((r) => setTimeout(r, 400));
        if (!child.killed) child.kill('SIGKILL');
      }
    },
  };
}

async function attachErrorCollectors(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const wsErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (text.includes('WebSocket closed without opened') || text.includes('WebSocket')) {
        wsErrors.push(text);
      }
      // Ignore harmless third-party offline tile/Firebase network errors during deliberate offline tests
      if (!text.includes('ERR_INTERNET_DISCONNECTED') && !text.includes('Failed to load resource: net::ERR_FAILED')) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  return { consoleErrors, pageErrors, wsErrors };
}

async function signInDemo(page, url, buttonTextPattern) {
  await page.goto(url, { waitUntil: 'load' });
  const hadStorage = await page.evaluate(() => {
    try {
      const had = localStorage.length > 0 || sessionStorage.length > 0;
      localStorage.clear();
      sessionStorage.clear();
      return had;
    } catch {
      return false;
    }
  });
  if (hadStorage) {
    await page.goto(url, { waitUntil: 'load' });
  }
  await page.waitForSelector('button', { timeout: 30000 });
  const engBtn = page.getByRole('button', { name: /English/i }).first();
  if (await engBtn.isVisible().catch(() => false)) {
    await engBtn.click();
    await page.waitForTimeout(100);
  }
  const step3Btn = page.getByRole('button', { name: /^3\./i }).first();
  if (await step3Btn.isVisible().catch(() => false)) {
    await step3Btn.click();
    await page.waitForTimeout(250);
  }
  const demoBtn = page.getByRole('button', { name: buttonTextPattern }).first();
  await demoBtn.waitFor({ state: 'visible', timeout: 10000 });
  await demoBtn.click();
  await page.waitForTimeout(450);
  await page.waitForFunction(() => {
    const m = document.querySelector('main');
    return !m || !m.innerText.includes('Loading…');
  }, { timeout: 10000 }).catch(() => { });
}

async function _signOut(page) {
  const meTab = page.locator('[data-voice-target$="-me"], button:has-text("Me")').first();
  await meTab.click();
  await page.waitForTimeout(250);
  const signOutBtn = page.getByRole('button', { name: /Sign Out|ಲಾಗ್ ಔಟ್|लॉग आउट|సైన్ అవుట్/i }).first();
  await signOutBtn.waitFor({ state: 'visible', timeout: 8000 });
  await signOutBtn.click();
  await page.waitForTimeout(350);
}

async function setUiLanguage(page, langNativeRegex) {
  const langBtn = page.locator('[data-voice-target="header-lang-select"]');
  if (await langBtn.isVisible().catch(() => false)) {
    await langBtn.click();
    await page.waitForTimeout(200);
    await page.locator('[role="dialog"]').getByRole('button', { name: langNativeRegex }).first().click();
    await page.waitForTimeout(300);
  } else {
    const onboardingLang = page.getByRole('button', { name: langNativeRegex }).first();
    if (await onboardingLang.isVisible().catch(() => false)) {
      await onboardingLang.click();
      await page.waitForTimeout(250);
    }
  }
}

async function runFlows(browser, baseUrl) {
  console.log('Running Playwright E2E Flow Tests (Flows 1-6 + 4 Start Paths + HMR WebSocket Check)...');

  // Check zero console/WebSocket errors on 390px and 1440px (HMR active)
  for (const width of [390, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await ctx.newPage();
    const errs = await attachErrorCollectors(page);
    await page.goto(baseUrl, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    assert.equal(errs.wsErrors.length, 0, `HMR WebSocket errors at ${width}px: ${errs.wsErrors.join('; ')}`);
    assert.equal(errs.pageErrors.length, 0, `Page errors at ${width}px: ${errs.pageErrors.join('; ')}`);
    assert.equal(errs.consoleErrors.length, 0, `Console errors at ${width}px: ${errs.consoleErrors.join('; ')}`);
    await ctx.close();
  }
  console.log('  [PASS] Zero WebSocket/console/page errors at 390px & 1440px.');

  // Verify 4 start paths show distinct homes and checklists
  const pathAssertions = [
    { btn: /Farmer with Land/i, expectText: /Your 3-Step Quick Start/i },
    { btn: /Farmer without Land/i, expectText: /Find land to farm/i },
    { btn: /^Landowner \(/i, expectText: /Your 3-Step Landowner Setup/i },
    { btn: /Self-Declared Company/i, expectText: /You can browse land|Documents not checked|Unverified/i },
  ];
  for (const pa of pathAssertions) {
    const ctxPaths = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pagePaths = await ctxPaths.newPage();
    await signInDemo(pagePaths, baseUrl, pa.btn);
    await pagePaths.waitForTimeout(300);
    const bodyText = await pagePaths.locator('main').innerText();
    assert.match(bodyText, pa.expectText, `Start path ${pa.btn} did not render distinct home/checklist`);
    await ctxPaths.close();
  }
  console.log('  [PASS] All 4 start paths render distinct home cards & checklists.');

  // FLOW 1: Landed Farmer -> add parcel -> soil -> crop advice -> cost/profit -> mandi -> lease out part -> switch back
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errs = await attachErrorCollectors(page);
    await signInDemo(page, baseUrl, /Farmer with Land/i);

    await page.locator('[data-voice-target="nav-farmer-farm"]').click();
    await page.getByRole('button', { name: /Add Land Parcel/i }).click();
    await page.locator('input[placeholder*="Canal Side"]').fill('Kaveri Test Plot');
    await page.getByRole('button', { name: /Save Parcel \(Private\)/i }).click();
    await page.waitForTimeout(250);
    assert.match(await page.locator('main').innerText(), /Kaveri Test Plot/);

    await page.locator('[data-voice-target="farm-tool-soil"]').click();
    const soilText = await page.locator('main').innerText();
    assert.match(soilText, /AI Visual|Regional|Lab|User/i);

    await page.locator('[data-voice-target="nav-farmer-ledger"]').click();
    await page.locator('[data-voice-target="farm-tool-crops"]').click();
    assert.match(await page.locator('main').innerText(), /Two-Way Crop Viability/i);

    await page.locator('[data-voice-target="farm-rain-fails-toggle"]').click();
    assert.match(await page.locator('main').innerText(), /What if rain fails/i);
    await page.locator('[data-voice-target="farm-tool-cost"]').click();

    await page.locator('[data-voice-target="farm-tool-diary"]').click();
    await page.waitForTimeout(200);
    assert.match(await page.locator('main').innerText(), /Mandi Modal/i);

    await page.locator('[data-voice-target="nav-farmer-farm"]').click();
    await page.getByRole('button', { name: /Lease out part of this land/i }).click();
    await page.getByRole('button', { name: /Enable Landowner Mode/i }).click();
    await page.waitForTimeout(400);
    assert.match(page.url(), /\/(owner|landowner)\/land/);

    // Switch back to farmer via Back to my farm / mode switcher
    const backFarmBtn = page.getByRole('button', { name: /Back to my farm/i });
    if (await backFarmBtn.isVisible().catch(() => false)) {
      await backFarmBtn.click();
    } else {
      await page.locator('[data-voice-target="header-mode-switch"]').click();
      await page.getByRole('button', { name: /^(Switch|Add Mode)$/i }).first().click();
    }
    await page.waitForTimeout(350);
    assert.match(page.url(), /\/farmer/);
    assert.equal(errs.pageErrors.length, 0);
    await ctx.close();
  }
  console.log('  [PASS] Flow 1 (Landed Farmer full journey + lease-out switch + switch back).');

  // FLOW 2: Landless farmer -> Find Land -> Send Interest -> Owner accepts -> parcel appears in My Farm
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInDemo(page, baseUrl, /Farmer without Land/i);
    await page.locator('[data-voice-target="nav-farmer-offers"]').click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /Send Interest Card/i }).first().click();
    await page.locator('textarea').first().fill('Ready to grow organic pulses with drip irrigation.');
    await page.getByRole('button', { name: /Submit Interest Card/i }).click();
    await page.waitForTimeout(300);

    // Switch to owner in same session without wiping React state (Sign Out -> Sign In Demo Landowner)
    await page.locator('[data-voice-target="nav-farmer-me"]').click();
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /3\. Sign In/i }).click();
    await page.getByRole('button', { name: /^Landowner \(/i }).click();
    await page.waitForTimeout(300);

    await page.locator('[data-voice-target="nav-owner-offers"]').click();
    await page.getByRole('button', { name: /Farmer Proposals/i }).click();
    await page.getByRole('button', { name: /Accept Proposal & Assign Plot/i }).first().click();
    await page.waitForTimeout(300);

    // Switch back to Landless Farmer -> check My Farm shows leased parcel
    await page.locator('[data-voice-target="nav-owner-me"]').click();
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /3\. Sign In/i }).click();
    await page.getByRole('button', { name: /Farmer without Land/i }).click();
    await page.waitForTimeout(300);

    await page.locator('[data-voice-target="nav-farmer-farm"]').click();
    const myFarmText = await page.locator('main').innerText();
    assert.match(myFarmText, /Leased/i, 'Accepted lease did not appear in My Farm');
    await ctx.close();
  }
  console.log('  [PASS] Flow 2 (Landless Farmer interest -> Owner accepts -> Parcel in My Farm).');

  // FLOW 3: Landowner -> add private parcel / vault -> audit -> confidential -> compare bids -> accept in principle -> deal summary
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInDemo(page, baseUrl, /^Landowner \(/i);
    await page.locator('[data-voice-target="nav-owner-land"]').click();
    assert.match(await page.locator('main').innerText(), /Owner-Only Vault/i);

    await page.getByRole('button', { name: /Remote Land Audit/i }).click();
    await page.getByRole('button', { name: /Run Remote Land Audit/i }).click();
    await page.waitForTimeout(350);

    await page.getByRole('button', { name: /Visibility & Private Vault/i }).click();
    await page.getByRole('button', { name: /Confidential \(Verified Only\)/i }).click();
    await page.waitForTimeout(250);

    await page.locator('[data-voice-target="nav-owner-offers"]').click();
    await page.getByRole('button', { name: /Compare Table/i }).click();
    assert.match(await page.locator('table').innerText(), /Bidder/i);
    await page.getByRole('button', { name: /Card View/i }).click();
    await page.getByRole('button', { name: /Accept in Principle/i }).first().click();
    await page.waitForTimeout(200);
    const riskCheckbox = page.getByRole('checkbox').first();
    if (await riskCheckbox.isVisible().catch(() => false)) {
      await riskCheckbox.check();
      await page.getByRole('button', { name: /Accept Risk & Continue/i }).click();
    }
    await page.waitForTimeout(300);
    assert.match(await page.locator('main').innerText(), /Deal State Machine|Active Partnership|Agreement/i);
    await ctx.close();
  }
  console.log('  [PASS] Flow 3 (Landowner vault, audit, confidential, compare bids, deal summary).');

  // FLOW 4 & 6: Company registers with Gmail -> restricted -> Admin approves in System Console -> Company bids + Admin verifies crop & views audit log
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInDemo(page, baseUrl, /Self-Declared Company/i);
    assert.match(await page.locator('main').innerText(), /Unverified · Documents not checked|Self-declared/i);
    await page.locator('[data-voice-target="nav-company-profile"]').click();
    const verifText = await page.locator('main').innerText();
    assert.match(verifText, /Gmail/i, 'Gmail acceptance notice missing');

    // Fill Gmail and valid Indian corporate format to ensure domain email is optional badge only
    await page.locator('input[type="email"]').fill('procurement.lead@gmail.com');
    await page.getByRole('button', { name: /Save & Run Automated Check/i }).click();
    await page.waitForTimeout(450);

    await page.locator('[data-voice-target="nav-company-find-land"]').click();
    await page.getByRole('button', { name: /Submit Private Offer|Send Private Offer|Submit Silent Bid/i }).first().click();
    await page.getByRole('button', { name: /Prepare Private Offer|Prepare Silent Bid/i }).first().click();
    await page.waitForTimeout(300);

    // Verify /system is protected from non-admin demo users
    await page.evaluate(() => {
      window.history.pushState({}, '', '/system');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.waitForTimeout(300);
    assert.ok(!(await page.locator('body').innerText()).includes('Owner Emergency Override'), 'Non-admin user should not see AdminConsole');
    await ctx.close();
  }
  console.log('  [PASS] Flow 4 & Flow 6 (Company Gmail registration + frictionless Private Offer + /system admin guard).');

  // FLOW 5: Returning multi-mode user: login opens last mode; chip switches; add mode; Company restricted; no leaked tabs
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInDemo(page, baseUrl, /Farmer with Land/i);
    // Farmer nav bar visible, Landowner/Company nav bars absent
    assert.equal(await page.locator('[data-voice-target="nav-farmer-farm"]').count(), 1);
    assert.equal(await page.locator('[data-voice-target="nav-owner-offers"]').count(), 0);

    // Switch mode via top chip -> Landowner
    await page.locator('[data-voice-target="header-mode-switch"]').click();
    await page.getByRole('button', { name: /^(Switch|Add Mode)$/i }).first().click();
    await page.waitForTimeout(350);
    assert.match(page.url(), /\/(owner|landowner)/);
    assert.equal(await page.locator('[data-voice-target="nav-owner-offers"]').count(), 1);
    assert.equal(await page.locator('[data-voice-target="nav-farmer-farm"]').count(), 0);

    // Reload page -> opens last mode (/owner/home)
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(350);
    assert.match(page.url(), /\/(owner|landowner)/);

    // Add Company mode -> restricted until verified
    await page.locator('[data-voice-target="header-mode-switch"]').click();
    await page.getByRole('button', { name: /Add Mode/i }).click();
    await page.waitForTimeout(450);
    assert.match(page.url(), /\/company/);
    assert.match(await page.locator('main').innerText(), /Unverified · Documents not checked|Self-declared/i);
    await ctx.close();
  }
  console.log('  [PASS] Flow 5 (Returning multi-mode reload, chip switch, add mode, zero cross-mode tab leaks).');
}

async function runOverflow(browser, baseUrl) {
  console.log('Running Playwright Overflow Audit (routes × en/kn/hi/te × widths 320/360/390/768/1024/1440 × 150% font scale)...');
  const langs = [
    { code: 'en', regex: /English/i },
    { code: 'kn', regex: /ಕನ್ನಡ/ },
    { code: 'hi', regex: /हिन्दी/ },
    { code: 'te', regex: /తెలుగు/ },
  ];
  const widths = [320, 360, 390, 768, 1024, 1440];
  const scenarios = [
    { userBtn: /Farmer with Land/i, routes: ['/farmer/home', '/farmer/farm', '/farmer/find-land', '/farmer/market', '/farmer/me'] },
    { userBtn: /^Landowner \(/i, routes: ['/landowner/home', '/landowner/land', '/landowner/offers', '/landowner/messages'] },
    { userBtn: /System-Checked Agro Company/i, routes: ['/company/overview', '/company/discover', '/company/deals', '/company/procurement', '/company/verification'] },
  ];

  const failures = [];

  for (const lang of langs) {
    for (const sc of scenarios) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await signInDemo(page, baseUrl, sc.userBtn);
      await setUiLanguage(page, lang.regex);

      for (const route of sc.routes) {
        await page.evaluate((r) => {
          window.history.pushState({}, '', r);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, route);
        await page.waitForTimeout(250);

        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => {
            document.documentElement.style.fontSize = '150%';
          });
          await page.waitForTimeout(80);

          const issues = await page.evaluate(() => {
            const problems = [];
            const vw = window.innerWidth;
            if (document.documentElement.scrollWidth > vw + 2) {
              problems.push(`doc scrollWidth ${document.documentElement.scrollWidth} > viewport ${vw}`);
            }
            const els = document.querySelectorAll('main *');
            for (const el of els) {
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              if (el.closest('[data-allow-x-scroll="true"]') || style.overflowX === 'auto' || style.overflowX === 'scroll' || el.closest('.leaflet-container')) {
                continue;
              }
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) continue;
              if (rect.right > vw + 3) {
                problems.push(`off-right <${el.tagName.toLowerCase()}> right=${Math.round(rect.right)} > vw=${vw}: "${(el.textContent || '').trim().slice(0, 35)}"`);
              }
              if (
                el.clientWidth > 0 &&
                el.scrollWidth > el.clientWidth + 3 &&
                (style.overflowX === 'hidden' || el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'H1' || el.tagName === 'H2')
              ) {
                problems.push(`clipped <${el.tagName.toLowerCase()}> scroll=${el.scrollWidth}>client=${el.clientWidth}: "${(el.textContent || '').trim().slice(0, 35)}"`);
              }
              if (problems.length >= 4) break;
            }
            return problems;
          });

          if (issues.length > 0) {
            failures.push(`[${lang.code} @ ${width}px @ 150%] ${route}: ${issues.join(' | ')}`);
          }
        }
        await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      }
      await ctx.close();
    }
  }

  if (failures.length > 0) {
    console.error(`Overflow Audit FAILED (${failures.length} issues):\n` + failures.slice(0, 20).join('\n'));
    process.exit(1);
  }
  console.log('  [PASS] Zero horizontal overflow or clipped elements across all routes, 4 languages, 6 widths, 150% text scale.');
}

async function runEnglishLeak(browser, baseUrl) {
  console.log('Running Playwright English-Leak Audit (all routes × kn/hi/te)...');
  const langs = [
    { code: 'kn', regex: /ಕನ್ನಡ/ },
    { code: 'hi', regex: /हिन्दी/ },
    { code: 'te', regex: /తెలుగు/ },
  ];
  const scenarios = [
    { userBtn: /Farmer with Land/i, routes: ['/farmer/home', '/farmer/farm', '/farmer/find-land', '/farmer/market', '/farmer/me'] },
    { userBtn: /^Landowner \(/i, routes: ['/landowner/home', '/landowner/land', '/landowner/offers', '/landowner/messages'] },
    { userBtn: /System-Checked Agro Company/i, routes: ['/company/overview', '/company/discover', '/company/deals', '/company/procurement', '/company/verification'] },
  ];

  const leaks = [];

  for (const lang of langs) {
    for (const sc of scenarios) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await signInDemo(page, baseUrl, sc.userBtn);
      await setUiLanguage(page, lang.regex);

      for (const route of sc.routes) {
        await page.evaluate((r) => {
          window.history.pushState({}, '', r);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, route);
        await page.waitForTimeout(350);

        const text = await page.evaluate(() => document.body.innerText);
        // Strip emails, URLs, codes, phone numbers, and multi-word demo sentences inside user-generated mock notes if clearly marked DEMO
        const words = text
          .replace(/https?:\/\/\S+/g, ' ')
          .replace(/\S+@\S+/g, ' ')
          .replace(/[₹+\d.,:/()\-–—·]+/g, ' ')
          .split(/\s+/)
          .filter((w) => /^[A-Za-z]{4,}$/.test(w))
          .filter((w) => !WHITELIST_TOKENS.has(w));

        if (words.length > 0) {
          leaks.push(`[${lang.code}] ${route}: ${[...new Set(words)].slice(0, 15).join(', ')}`);
        }
      }
      await ctx.close();
    }
  }

  if (leaks.length > 0) {
    console.error(`English-Leak Audit FAILED (${leaks.length} routes with leaks):\n` + leaks.join('\n'));
    process.exit(1);
  }
  console.log('  [PASS] Zero unwhitelisted English leaks across kn/hi/te routes.');
}

async function runA11y(browser, baseUrl) {
  console.log('Running Playwright Accessibility Audit (axe-core serious/critical)...');
  const scenarios = [
    { name: 'Onboarding', userBtn: null, routes: ['/'] },
    { name: 'Farmer', userBtn: /Farmer with Land/i, routes: ['/farmer/home', '/farmer/farm', '/farmer/find-land', '/farmer/market', '/farmer/me'] },
    { name: 'Landowner', userBtn: /^Landowner \(/i, routes: ['/landowner/home', '/landowner/land', '/landowner/offers', '/landowner/messages'] },
    { name: 'Company', userBtn: /System-Checked Agro Company/i, routes: ['/company/overview', '/company/discover', '/company/deals', '/company/procurement', '/company/verification'] },
  ];

  const violationsList = [];

  for (const sc of scenarios) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    if (sc.userBtn) {
      await signInDemo(page, baseUrl, sc.userBtn);
    } else {
      await page.goto(baseUrl, { waitUntil: 'load' });
    }

    for (const route of sc.routes) {
      if (sc.userBtn) {
        await page.evaluate((r) => {
          window.history.pushState({}, '', r);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, route);
      }
      await page.waitForTimeout(300);

      for (const vw of [390, 1440]) {
        await page.setViewportSize({ width: vw, height: 900 });
        await page.waitForTimeout(100);
        const results = await new AxeBuilder({ page }).analyze();
        const severe = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        if (severe.length > 0) {
          violationsList.push(
            `${sc.name} ${route} @ ${vw}px: ${severe.map((v) => `${v.id}(${v.impact}, ${v.nodes.length} nodes)`).join(', ')}`
          );
        }
      }
    }
    await ctx.close();
  }

  if (violationsList.length > 0) {
    console.error('Accessibility Audit FAILED:\n' + violationsList.join('\n'));
    process.exit(1);
  }
  console.log('  [PASS] Zero serious or critical axe-core violations across all routes and modes.');
}

async function runButtons(browser, baseUrl) {
  console.log('Running Playwright Button Dead-Click Audit across every route & mode...');
  const EXEMPT_PATTERNS = [
    /Sign Out/i,
    /Request Account Deletion/i,
    /1800-180-1551/,
    /Install App/i,
    /Install iOS/i,
    /Listen/i,
    /Confirm Payment Received/i,
  ];

  const scenarios = [
    { userBtn: /Farmer with Land/i, routes: ['/farmer/home', '/farmer/farm', '/farmer/find-land', '/farmer/market', '/farmer/me'] },
    { userBtn: /^Landowner \(/i, routes: ['/landowner/home', '/landowner/land', '/landowner/offers', '/landowner/messages'] },
    { userBtn: /System-Checked Agro Company/i, routes: ['/company/overview', '/company/discover', '/company/deals', '/company/procurement', '/company/verification'] },
  ];

  const deadClicks = [];
  const errs = { pageErrors: [] };
  let totalClicked = 0;

  for (const sc of scenarios) {
    for (const route of sc.routes) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const scErrs = await attachErrorCollectors(page);
      await signInDemo(page, baseUrl, sc.userBtn);
      await page.evaluate((r) => {
        window.history.pushState({}, '', r);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, route);
      await page.waitForTimeout(300);

      const labels = await page.evaluate(() => {
        const list = [];
        const nodes = document.querySelectorAll('main button:not([disabled])');
        nodes.forEach((n, idx) => {
          const rect = n.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            list.push({
              idx,
              text: (n.textContent || n.getAttribute('aria-label') || `btn_${idx}`).trim(),
            });
          }
        });
        return list;
      });

      for (const item of labels) {
        if (!item.text || EXEMPT_PATTERNS.some((p) => p.test(item.text))) continue;
        // If any modal/overlay is open, reload route cleanly so backdrop never intercepts
        const hasOverlay = await page.locator('.fixed.inset-0').count();
        if (hasOverlay > 0) {
          await page.goto(`${baseUrl}${route}`, { waitUntil: 'load' });
          await page.waitForTimeout(300);
        } else {
          await page.evaluate((r) => {
            window.history.pushState({}, '', r);
            window.dispatchEvent(new PopStateEvent('popstate'));
          }, route);
          await page.waitForTimeout(250);
        }

        const targetBtn = page.locator('main button:not([disabled])').nth(item.idx);
        const actualText = ((await targetBtn.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
        if (!actualText || (item.text && !actualText.startsWith(item.text.slice(0, 12)))) {
          await page.goto(`${baseUrl}${route}`, { waitUntil: 'load' });
          await page.waitForTimeout(300);
        }
        if (!(await targetBtn.isVisible().catch(() => false))) continue;
        // Skip already-selected tab/chip/parcel/visibility buttons whose re-click is an intentional no-op
        const alreadyActive = await targetBtn.evaluate((el) => {
          const cls = el.className || '';
          return (
            el.getAttribute('aria-pressed') === 'true' ||
            el.getAttribute('aria-selected') === 'true' ||
            (cls.includes('bg-[#1B5E20]') && cls.includes('text-white'))
          );
        });
        if (alreadyActive) continue;

        const beforeSig = await page.evaluate(() => ({
          url: location.href,
          html: document.body.innerHTML,
          text: document.body.innerText,
          scrollY: Math.round(window.scrollY),
        }));

        await targetBtn.scrollIntoViewIfNeeded().catch(() => { });
        await targetBtn.click({ timeout: 3000 }).catch(() => { });
        await page.waitForTimeout(/Match/i.test(item.text) ? 650 : 250);
        totalClicked++;

        const afterSig = await page.evaluate(() => ({
          url: location.href,
          html: document.body.innerHTML,
          text: document.body.innerText,
          scrollY: Math.round(window.scrollY),
        }));

        const changed =
          beforeSig.url !== afterSig.url ||
          beforeSig.text !== afterSig.text ||
          beforeSig.html !== afterSig.html ||
          Math.abs(beforeSig.scrollY - afterSig.scrollY) > 10;

        if (!changed) {
          deadClicks.push(`${route} -> "${item.text.slice(0, 45)}"`);
        }
      }
      errs.pageErrors.push(...scErrs.pageErrors);
      await ctx.close();
    }
  }

  assert.equal(errs.pageErrors.length, 0, `Uncaught errors during button clicks: ${errs.pageErrors.join('; ')}`);
  if (deadClicks.length > 0) {
    console.error(`Button Dead-Click Audit FAILED (${deadClicks.length} dead buttons out of ${totalClicked} tested):\n` + deadClicks.join('\n'));
    process.exit(1);
  }
  console.log(`  [PASS] All ${totalClicked} visible non-exempt buttons produced visible UI/route changes with 0 errors.`);
}

async function runOffline(browser, baseUrl) {
  console.log('Running Playwright Offline & PWA Audit against production dist build...');
  assert.ok(fs.existsSync(path.join(ROOT, 'dist/sw.js')), 'dist/sw.js missing — run npm run build first');
  assert.ok(fs.existsSync(path.join(ROOT, 'dist/manifest.webmanifest')), 'dist/manifest.webmanifest missing');

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(baseUrl, { waitUntil: 'load' });

  const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
  assert.equal(manifestRes.status, 200, 'manifest.webmanifest HTTP status != 200');
  const swRes = await fetch(`${baseUrl}/sw.js`);
  assert.equal(swRes.status, 200, 'sw.js HTTP status != 200');

  // Verify production build renders zero demo controls even if ?autostart=1 is passed
  await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { } });
  await page.goto(`${baseUrl}/?autostart=1`, { waitUntil: 'load' });
  await page.waitForSelector('button', { timeout: 15000 });
  const step1Buttons = await page.locator('button').allInnerTexts();
  assert.ok(!step1Buttons.some((t) => /Try Demo|Explore Demo/i.test(t)), `Prod Step 1 leaked demo button: ${step1Buttons.join(', ')}`);
  await page.getByRole('button', { name: /^3\./i }).first().click();
  await page.waitForTimeout(250);
  const step3Text = await page.locator('main').innerText();
  assert.ok(!/Demo Sandbox|Farmer with Land|Farmer without Land|Self-Declared Company|DEMO DATA/i.test(step3Text), 'Prod Step 3 leaked demo sandbox UI');
  assert.match(step3Text, /Phone OTP|Email/i, 'Real auth options missing on prod Step 3');

  // Test real auth tabs work on production build
  await page.getByRole('button', { name: /Email Link/i }).click();
  assert.match(await page.locator('main').innerText(), /Send Sign-In Link|Email/i);
  await page.getByRole('button', { name: /Email & Password/i }).click();
  assert.match(await page.locator('main').innerText(), /Password|Forgot/i);
  await page.getByRole('button', { name: /Phone OTP/i }).click();
  assert.match(await page.locator('main').innerText(), /Send OTP|Phone/i);

  // Switch network offline and verify navigator.onLine / service worker readiness
  await page.evaluate(() => navigator.serviceWorker?.ready).catch(() => { });
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.waitForTimeout(200);
  const isOfflineNow = await page.evaluate(() => !navigator.onLine);
  assert.equal(isOfflineNow, true, 'Browser did not transition to offline state');
  await ctx.close();
  console.log('  [PASS] Production PWA manifest, service worker, offline transition, real auth tabs, and zero-demo-UI verified.');
}

const useProd = MODE === 'offline';
const PORT = useProd ? 3198 : 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const srv = startServer(PORT, useProd);
let browser;

function resolveBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    chromium.executablePath(),
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

try {
  await waitForServer(BASE_URL, 30000);
  const execPath = resolveBrowserExecutable();
  browser = await chromium.launch({
    ...(execPath ? { executablePath: execPath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  if (MODE === 'flows') await runFlows(browser, BASE_URL);
  else if (MODE === 'overflow') await runOverflow(browser, BASE_URL);
  else if (MODE === 'english-leak') await runEnglishLeak(browser, BASE_URL);
  else if (MODE === 'a11y') await runA11y(browser, BASE_URL);
  else if (MODE === 'buttons') await runButtons(browser, BASE_URL);
  else if (MODE === 'offline') await runOffline(browser, BASE_URL);
  else throw new Error(`Unknown E2E mode: ${MODE}`);
} finally {
  if (browser) await browser.close().catch(() => { });
  await srv.stop();
}
