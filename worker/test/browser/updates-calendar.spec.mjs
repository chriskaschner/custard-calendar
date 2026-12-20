import { expect, test } from "@playwright/test";

/**
 * Calendar subscription flow on the Get Updates page: pick a store, add
 * backups, and get links that point at the real feed.
 */

const STORES = [
  { slug: "mt-horeb", name: "Mt. Horeb, WI", city: "Mt. Horeb", state: "WI", address: "505 Springdale St", lat: 43.0, lng: -89.7 },
  { slug: "verona", name: "Verona, WI", city: "Verona", state: "WI", address: "430 E Verona Ave", lat: 42.9, lng: -89.5 },
  { slug: "middleton", name: "Middleton, WI", city: "Middleton", state: "WI", address: "2430 Parmenter St", lat: 43.1, lng: -89.5 },
  { slug: "sun-prairie", name: "Sun Prairie, WI", city: "Sun Prairie", state: "WI", address: "1 Main St", lat: 43.2, lng: -89.2 },
  { slug: "stoughton", name: "Stoughton, WI", city: "Stoughton", state: "WI", address: "2 Main St", lat: 42.9, lng: -89.2 },
  { slug: "kopps-greenfield", name: "Kopp's Greenfield, WI", city: "Greenfield", state: "WI", address: "7631 W Layton Ave", lat: 42.9, lng: -88.0, brand: "kopps" },
  { slug: "gilles", name: "Gille's Milwaukee, WI", city: "Milwaukee", state: "WI", address: "7515 W Bluemound Rd", lat: 43.0, lng: -88.0, brand: "gilles" },
];

const FEED = "custard.chriskaschner.com/v1/calendar.ics?primary=";

async function open(page, saved = {}, path = "/updates.html") {
  await page.route("**/stores.json*", (r) => r.fulfill({ json: { stores: STORES } }));
  await page.route("**/api/v1/**", (r) => r.fulfill({ json: {} }));
  await page.addInitScript((values) => {
    // Seed once, so a reload keeps whatever the page itself saved.
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
  }, saved);
  await page.goto(path);
}

const addStore = async (page, slug) => {
  await page.locator("#cal-add-store").click();
  await page.locator(`.store-picker-item[data-slug="${slug}"]`).click();
};

test("a saved store gets working Apple, Google and copy links", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" });
  await expect(page.locator("#cal-apple")).toHaveAttribute("href", `webcal://${FEED}mt-horeb`);
  const google = new URL(await page.locator("#cal-google").getAttribute("href"));
  expect(google.searchParams.get("cid")).toBe(`webcal://${FEED}mt-horeb`);
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb`);
});

test("more than one store can be added, up to three backups", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" });
  await addStore(page, "verona");
  await addStore(page, "middleton");
  await expect(page.locator("#cal-stores .badge")).toHaveCount(3);
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb&secondary=verona,middleton`);

  await addStore(page, "sun-prairie");
  await expect(page.locator("#cal-add-store")).toBeHidden();

  // Adding backups must not change the store the rest of the site uses.
  expect(await page.evaluate(() => localStorage.getItem("custard-primary"))).toBe("mt-horeb");

  await page.reload();
  await expect(page.locator("#cal-stores .badge")).toHaveCount(4);
});

test("the picker leaves out stores already on the calendar", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona"]' });
  await page.locator("#cal-add-store").click();
  await expect(page.locator('.store-picker-item[data-slug="middleton"]')).toBeVisible();
  await expect(page.locator('.store-picker-item[data-slug="mt-horeb"]')).toHaveCount(0);
  await expect(page.locator('.store-picker-item[data-slug="verona"]')).toHaveCount(0);
});

test("a backup can be removed", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona","middleton"]' });
  await page.getByRole("button", { name: "Remove Verona" }).click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb&secondary=middleton`);
});

test("a first-time visitor can pick a store instead of hitting a dead link", async ({ page }) => {
  await open(page);
  await expect(page.locator("#cal-links")).toBeHidden();
  await addStore(page, "verona");
  await expect(page.locator("#cal-links")).toBeVisible();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona`);
  expect(await page.evaluate(() => localStorage.getItem("custard-primary"))).toBe("verona");
});

test("changing the main store in the header updates the calendar", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona","middleton"]' });
  await page.locator(".store-indicator").click();
  await page.locator('.store-picker-item[data-slug="verona"]').click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=middleton`);
});

test("copy button copies the feed link and says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, { "custard-primary": "mt-horeb" });
  await page.locator("#cal-copy").click();
  await expect(page.locator("#cal-copy")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`https://${FEED}mt-horeb`);
});

test("no link on the page leads back to the page itself", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" });
  // calendar.html redirects to updates.html, so linking to it here is a loop.
  await expect(page.locator('#calendar-section a[href^="calendar.html"]')).toHaveCount(0);
});

test("old calendar.html links still reach the calendar section", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" }, "/calendar.html");
  await expect(page).toHaveURL(/updates\.html/);
  await expect(page.locator("#cal-apple")).toBeVisible();
});

test("calendar controls fit a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona","middleton","sun-prairie"]' });
  await expect(page.locator("#cal-stores .badge")).toHaveCount(4);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a saved main store that no longer exists is treated as no store", async ({ page }) => {
  await open(page, { "custard-primary": "closed-store", "custard-secondary": '["verona"]' });
  await expect(page.locator("#cal-add-store")).toHaveText("Pick your store");
  await expect(page.locator("#cal-links")).toBeHidden();
});

test("stores from other brands show their brand name", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["kopps-greenfield"]' });
  await expect(page.locator("#cal-stores")).toContainText("Kopp's");
});

test("the header's find-store button goes away once a store is picked", async ({ page }) => {
  await open(page);
  // An empty geolocation reply leaves the header on its fallback button.
  await expect(page.locator(".header-find-store")).toBeVisible();
  await addStore(page, "verona");
  await expect(page.locator(".store-indicator")).toBeVisible();
  await expect(page.locator(".header-find-store")).toHaveCount(0);
});

test("store chips do not touch the buttons when the calendar is full", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona","middleton","sun-prairie"]' });
  await expect(page.locator("#cal-add-store")).toBeHidden();
  const chips = await page.locator("#cal-stores").boundingBox();
  const button = await page.locator("#cal-apple").boundingBox();
  expect(button.y - (chips.y + chips.height)).toBeGreaterThanOrEqual(8);
});

test("arriving from another page's Subscribe button shows that store's calendar", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona"]' },
    "/updates.html?store=kopps-greenfield#calendar-section");
  await expect(page.locator("#cal-stores .badge")).toHaveText(["Kopp's Greenfield, WI (main)"]);
  await expect(page.locator("#cal-apple")).toHaveAttribute("href", `webcal://${FEED}kopps-greenfield`);

  await addStore(page, "middleton");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}kopps-greenfield&secondary=middleton`);

  // A one-off calendar must not change the visitor's own saved stores.
  expect(await page.evaluate(() => [localStorage.getItem("custard-primary"), localStorage.getItem("custard-secondary")]))
    .toEqual(["mt-horeb", '["verona"]']);
});

test("arriving for your own main store keeps your backup stores", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona"]' },
    "/updates.html?store=mt-horeb#calendar-section");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb&secondary=verona`);
});

test("a first-time visitor arriving from a Subscribe button gets working links", async ({ page }) => {
  await open(page, {}, "/updates.html?store=verona#calendar-section");
  await expect(page.locator("#cal-links")).toBeVisible();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona`);
});

test("an unknown store in the address falls back to the saved one", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" }, "/updates.html?store=not-a-store#calendar-section");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb`);
});

test("changing the main store in the header replaces the store from the address", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" }, "/updates.html?store=kopps-greenfield#calendar-section");
  await page.locator(".store-indicator").click();
  await page.locator('.store-picker-item[data-slug="verona"]').click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona`);
});

test("jumping to the calendar section leaves its heading below the fixed header", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 400 });
  await open(page, {}, "/updates.html?store=verona#calendar-section");
  await expect(page.locator("#cal-links")).toBeVisible();
  const header = await page.locator(".site-header").boundingBox();
  const heading = await page.locator("#calendar-section h2").boundingBox();
  expect(heading.y).toBeGreaterThanOrEqual(header.y + header.height);
});

test("a Gille's main store explains itself instead of offering an empty calendar", async ({ page }) => {
  await open(page, { "custard-primary": "gilles", "custard-secondary": '["verona"]' });
  await expect(page.locator("#cal-no-flavors")).toBeVisible();
  await expect(page.locator("#cal-links")).toBeHidden();

  // Picking another store here builds its calendar; the saved store stays Gille's.
  await page.locator("#cal-add-store").click();
  await expect(page.locator('.store-picker-item[data-slug="gilles"]')).toHaveCount(0);
  await page.locator('.store-picker-item[data-slug="mt-horeb"]').click();
  await expect(page.locator("#cal-no-flavors")).toBeHidden();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb`);
  expect(await page.evaluate(() => localStorage.getItem("custard-primary"))).toBe("gilles");
});

test("a Gille's Subscribe link still lets you pick your own saved store", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["verona"]' },
    "/updates.html?store=gilles#calendar-section");
  await expect(page.locator("#cal-no-flavors")).toBeVisible();
  await addStore(page, "mt-horeb");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb&secondary=verona`);
});

test("Gille's is not offered as a backup", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" });
  await expect(page.locator("#cal-no-flavors")).toBeHidden();
  await page.locator("#cal-add-store").click();
  await expect(page.locator('.store-picker-item[data-slug="verona"]')).toBeVisible();
  await expect(page.locator('.store-picker-item[data-slug="gilles"]')).toHaveCount(0);
});

test.describe("while the store list is still loading", () => {
  // The service worker would answer stores.json from its cache, unheld.
  test.use({ serviceWorkers: "block" });

  test("tapping twice opens one working picker", async ({ page }) => {
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route("**/api/v1/**", (r) => r.fulfill({ json: {} }));
    await page.route("**/stores.json*", async (r) => { await held; await r.fulfill({ json: { stores: STORES } }); });
    await page.addInitScript(() => localStorage.setItem("custard-primary", "mt-horeb"));
    await page.goto("/updates.html");
    await page.locator("#cal-add-store").click();
    await page.locator("#cal-add-store").click();
    release();
    await expect(page.locator(".store-picker")).toHaveCount(1);
    await page.locator('.store-picker-item[data-slug="verona"]').click();
    await expect(page.locator(".store-picker")).toHaveCount(0);
    await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb&secondary=verona`);
  });

  test("a tap made while a closed main store still looks valid picks a new main store", async ({ page }) => {
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route("**/api/v1/**", (r) => r.fulfill({ json: {} }));
    await page.route("**/stores.json*", async (r) => { await held; await r.fulfill({ json: { stores: STORES } }); });
    await page.addInitScript(() => localStorage.setItem("custard-primary", "closed-store"));
    await page.goto("/updates.html");
    await page.locator("#cal-add-store").click();
    release();
    await page.locator('.store-picker-item[data-slug="verona"]').click();
    await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona`);
  });
});

test("picking your own saved store in the header replaces the store from the address", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb" }, "/updates.html?store=kopps-greenfield#calendar-section");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}kopps-greenfield`);
  await page.locator(".store-indicator").click();
  await page.locator('.store-picker-item[data-slug="mt-horeb"]').click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb`);

  // The choice has to outlast a reload, so the address must let go of Kopp's.
  await page.reload();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb`);
});

test("backups added to a Subscribe-link calendar survive a reload", async ({ page }) => {
  await open(page, {}, "/updates.html?store=verona#calendar-section");
  await addStore(page, "middleton");
  await addStore(page, "sun-prairie");
  await page.reload();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=middleton,sun-prairie`);
});

test("bad backups in the address never break the feed", async ({ page }) => {
  await open(page, {}, "/updates.html?store=verona&backups=verona,not-a-store,gilles,middleton,middleton,%3Cb%3E,sun-prairie,stoughton,mt-horeb");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=middleton,sun-prairie,stoughton`);
});

test("a saved Gille's backup is left off the calendar", async ({ page }) => {
  await open(page, { "custard-primary": "mt-horeb", "custard-secondary": '["gilles","verona"]' });
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb&secondary=verona`);
  await expect(page.locator("#cal-stores")).not.toContainText("Gille");
});

test("picking a store works when the browser refuses to save it", async ({ page }) => {
  await page.addInitScript(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (this === window.localStorage) throw new DOMException("full", "QuotaExceededError");
      return save.call(this, k, v);
    };
  });
  await open(page);
  await addStore(page, "verona");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona`);
  await addStore(page, "middleton");
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=middleton`);
});

test("the picker says so when the store list cannot load", async ({ page }) => {
  await page.route("**/stores.json*", (r) => r.abort());
  await page.route("**/api/v1/**", (r) => r.fulfill({ json: {} }));
  await page.goto("/updates.html");
  await page.locator("#cal-add-store").click();
  await expect(page.locator(".store-picker")).toContainText("Stores didn't load");
});

test("making the linked store your main one keeps the backups you just added", async ({ page }) => {
  await open(page, {}, "/updates.html?store=verona#calendar-section");
  await addStore(page, "middleton");
  await page.evaluate(() => SharedNav.showStorePicker());
  await page.locator('.store-picker-item[data-slug="verona"]').click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=middleton`);
  await page.reload();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=middleton`);
});

test("a backup can be removed from a Subscribe-link calendar", async ({ page }) => {
  await open(page, {}, "/updates.html?store=verona&backups=middleton,sun-prairie#calendar-section");
  await page.getByRole("button", { name: "Remove Middleton" }).click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}verona&secondary=sun-prairie`);
  await expect(page).toHaveURL(/\?store=verona&backups=sun-prairie#calendar-section$/);
});

test("precise location replaces the linked store, and is not offered for backups", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 43.0, longitude: -89.7 });
  await open(page, {}, "/updates.html?store=verona#calendar-section");
  await page.locator("#cal-add-store").click();
  await expect(page.locator(".store-picker")).toBeVisible();
  await expect(page.locator(".store-picker-precise")).toHaveCount(0);

  await page.evaluate(() => SharedNav.showStorePicker());
  await page.locator(".store-picker-precise").click();
  await expect(page.locator("#cal-url")).toHaveValue(`https://${FEED}mt-horeb`);
});
