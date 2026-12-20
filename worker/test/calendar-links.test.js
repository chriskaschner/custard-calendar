/**
 * Contract test: calendar links built by the site must resolve in the Worker.
 *
 * The Get Updates page once linked to /api/v1/stores/{slug}/calendar.ics, a
 * route that never existed, so every Subscribe click returned a JSON 404. The
 * page and the Worker were each tested, but never against each other.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { handleRequest } from '../src/index.js';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs');

function loadPlanner() {
  const data = new Map();
  const sandbox = {
    console,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    Intl,
    localStorage: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const file of ['planner-shared.js', 'planner-data.js', 'planner-domain.js', 'planner-ui.js']) {
    vm.runInContext(readFileSync(resolve(docsDir, file), 'utf8'), sandbox, { filename: file });
  }
  return { CP: sandbox.CustardPlanner, storage: data };
}

const SLUGS = ['mt-horeb', 'verona', 'middleton', 'madison-todd-drive', 'kopps-greenfield'];

function requestCalendar(url) {
  const env = {
    FLAVOR_CACHE: { get: async () => null, put: async () => {} },
    _validSlugsOverride: new Set(SLUGS),
  };
  const fetchFlavors = async (slug) => ({
    name: `Store ${slug}`,
    flavors: [{ date: '2026-12-19', title: `Flavor at ${slug}`, description: '' }],
  });
  return handleRequest(new Request(url), env, fetchFlavors);
}

describe('calendar links resolve in the Worker', () => {
  let CP;
  let storage;
  beforeEach(() => {
    ({ CP, storage } = loadPlanner());
  });

  it('serves a calendar for a single store', async () => {
    const res = await requestCalendar(CP.calendarIcsUrl(CP.WORKER_BASE, 'mt-horeb'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/calendar');
  });

  it('serves every backup store at the maximum the page allows', async () => {
    const backups = ['verona', 'middleton', 'madison-todd-drive'];
    expect(backups).toHaveLength(CP.MAX_BACKUP_STORES);

    const res = await requestCalendar(CP.calendarIcsUrl(CP.WORKER_BASE, 'mt-horeb', backups));
    expect(res.status).toBe(200);
    const ics = (await res.text()).replace(/\r\n[ \t]/g, '');
    expect(ics).toContain('SUMMARY:🍦 Flavor at mt-horeb');
    for (const slug of backups) expect(ics).toContain(`Flavor at ${slug}`);
  });

  it('page limit matches the Worker limit: one more store is rejected', async () => {
    const tooMany = SLUGS.slice(1);
    expect(tooMany).toHaveLength(CP.MAX_BACKUP_STORES + 1);
    const res = await requestCalendar(
      `${CP.WORKER_BASE}/v1/calendar.ics?primary=mt-horeb&secondary=${tooMany.join(',')}`
    );
    expect(res.status).toBe(400);
  });

  it('app links wrap the same working feed URL', () => {
    const feed = CP.calendarIcsUrl(CP.WORKER_BASE, 'mt-horeb', ['verona', 'middleton']);
    const links = CP.calendarSubscribeLinks(feed);
    expect(links.webcal.replace(/^webcal:/, 'https:')).toBe(feed);

    const google = new URL(links.google);
    expect(google.hostname).toBe('calendar.google.com');
    // The whole feed URL must survive as one cid param, secondary stores included.
    expect(google.searchParams.get('cid')).toBe(links.webcal);
  });
});

describe('Subscribe buttons on the other pages', () => {
  // They once linked to the raw .ics file, which is a one-time copy that never
  // updates and leaves out the backup stores.
  const PAGE_URL = 'updates.html?store=kopps-greenfield#calendar-section';
  const subscribeHref = (html) => html.match(/<a href="([^"]*)"[^>]*data-event-action="subscribe"/)[1];

  it('recommendation cards open the calendar section for that store', () => {
    const { CP } = loadPlanner();
    const html = CP.actionCTAsHTML({ slug: 'kopps-greenfield', storeName: "Kopp's", workerBase: CP.WORKER_BASE });
    expect(subscribeHref(html)).toBe(PAGE_URL);
  });

  it('signal cards open the calendar section for that store', () => {
    const { CP } = loadPlanner();
    const html = CP.signalCardHTML({ action: 'calendar', headline: 'h', explanation: 'e' }, 'kopps-greenfield', CP.WORKER_BASE);
    expect(subscribeHref(html)).toBe(PAGE_URL);
  });

  it('both keep the hooks that click tracking reads', () => {
    const { CP } = loadPlanner();
    for (const html of [
      CP.actionCTAsHTML({ slug: 'kopps-greenfield', storeName: "Kopp's", workerBase: CP.WORKER_BASE }),
      CP.signalCardHTML({ action: 'calendar', headline: 'h', explanation: 'e' }, 'kopps-greenfield', CP.WORKER_BASE),
    ]) {
      const link = html.match(/<a [^>]*data-event-action="subscribe"[^>]*>/)[0];
      expect(link).toMatch(/class="[^"]*\bcta-link\b/);
      expect(link).toContain('data-store-slug="kopps-greenfield"');
    }
  });
});

describe('backup store persistence', () => {
  let CP;
  let storage;
  beforeEach(() => {
    ({ CP, storage } = loadPlanner());
  });

  it('round-trips, dropping the main store, duplicates and overflow', () => {
    CP.setPrimaryStoreSlug('mt-horeb');
    CP.setBackupStoreSlugs(['verona', 'mt-horeb', 'verona', 'middleton', 'madison-todd-drive', 'kopps-greenfield']);
    expect([...CP.getBackupStoreSlugs()]).toEqual(['verona', 'middleton', 'madison-todd-drive']);
  });

  it('drops a backup once it becomes the main store', () => {
    CP.setPrimaryStoreSlug('mt-horeb');
    CP.setBackupStoreSlugs(['verona', 'middleton']);
    CP.setPrimaryStoreSlug('verona');
    expect([...CP.getBackupStoreSlugs()]).toEqual(['middleton']);
  });

  it('survives corrupt storage', () => {
    storage.set('custard-secondary', '{not json');
    expect(() => CP.getBackupStoreSlugs()).not.toThrow();
  });
});

describe('a deploy cannot pair the new page with old scripts', () => {
  // Browsers keep scripts for 4 hours but the page for 10 minutes. Without a
  // version on each script, a returning visitor got a calendar section that did
  // nothing for hours after a release.
  const html = readFileSync(resolve(docsDir, 'updates.html'), 'utf8');
  const sw = readFileSync(resolve(docsDir, 'sw.js'), 'utf8');
  const version = sw.match(/CACHE_VERSION = 'custard-v(\d+)'/)[1];
  const scripts = [...html.matchAll(/<script src="(?!https?:)([^"]+)"/g)].map((m) => m[1]);

  it('every script on Get Updates carries the current CACHE_VERSION', () => {
    expect(scripts.length).toBeGreaterThan(0);
    for (const src of scripts) expect(src).toMatch(new RegExp(`\\.js\\?v=${version}$`));
  });

  it('those exact addresses are precached, so the page works offline', () => {
    for (const src of scripts) expect(sw).toContain(`'./${src}'`);
  });

  it('every precached file exists: one missing file stops the new version installing', () => {
    const list = sw.match(/STATIC_ASSETS = \[([\s\S]*?)\]/)[1];
    const files = [...list.matchAll(/'\.\/([^'?]*)/g)].map((m) => m[1]).filter(Boolean);
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) expect(existsSync(resolve(docsDir, file)), file).toBe(true);
  });

  it('precaching goes past the browser cache', () => {
    expect(sw).toMatch(/cache: 'reload'/);
  });
});
