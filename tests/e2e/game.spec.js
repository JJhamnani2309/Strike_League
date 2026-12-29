import { test, expect, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
mkdirSync("output/review", { recursive: true });
const click = (p, name) => p.getByRole("button", { name }).first().click();
async function capture(p, name) {
  await p.waitForTimeout(400);
  expect(
    await p.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await p.screenshot({ path: "output/review/" + name + ".png", scale: "css" });
}
for (const mode of ["1v1 Duel", "Office Championship"])
  test(mode, async ({ browser }) => {
    const errors = [];
    const pages = await Promise.all(
      [
        { viewport: { width: 1366, height: 768 } },
        { ...devices["Pixel 5"], deviceScaleFactor: 1 },
      ].map(async (o) => {
        const page = await browser.newPage(o);
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text());
        });
        await page.goto("/");
        await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
        return page;
      }),
    );
    try {
      const [a, b] = pages;
      await capture(a, "landing");
      await capture(b, "phone");
      await click(a, "Create room");
      await click(a, mode);
      await a.locator("input").fill("Ava");
      await click(a, "Create room");
      const code = await a.locator("h3").innerText();
      await click(b, "Join room");
      await b.locator("input").first().fill(code);
      await b.locator("input").last().fill("Leo");
      await click(b, "Join room");
      await click(b, "Ready up");
      await capture(a, "lobby");
      await click(a, "Start match");
      if (mode.startsWith("Office")) {
        await expect(
          a.getByRole("heading", { name: "Qualification" }),
        ).toBeVisible();
        await capture(a, "tournament");
        await capture(b, "tournament-mobile");
        return;
      }
      await expect(b.locator("canvas")).toBeVisible();
      await capture(a, "lane");
      await capture(b, "mobile");
      await a.mouse.move(680, 610);
      await a.mouse.down();
      await a.mouse.move(680, 75, { steps: 5 });
      await a.mouse.up();
      console.log(
        "Desktop RAF samples per second",
        await a.evaluate(async () => {
          const start = performance.now();
          let n = 0;
          while (performance.now() - start < 1300) {
            await new Promise(requestAnimationFrame);
            n++;
          }
          return Math.round((n * 1000) / (performance.now() - start));
        }),
      );
      await click(b, "Aim right");
      await click(b, "Aim right");
      await b.getByRole("button", { name: /Bowl/ }).tap();
      await expect(b.locator(".score h3")).toContainText("2 / 5");
      await b.reload();
      await expect(b.locator(".score h3")).toContainText("2 / 5");
      for (let i = 2; i <= 5; i++) {
        await Promise.all(
          pages.map(async (p) => {
            await expect(p.locator(".score h3")).toContainText(
              i === 5 ? "Final" : i + " / 5",
            );
            await click(p, "Aim right");
            await click(p, "Aim right");
            await click(p, /Bowl/);
          }),
        );
      }
      await expect(a.getByText("Shared victory")).toBeVisible();
      await capture(a, "results");
      await capture(b, "results-phone");
      await click(a, "Rematch");
      await expect(b.getByText(/GET READY/)).toBeVisible();
    } finally {
      await Promise.all(pages.map((p) => p.close()));
      expect(errors).toEqual([]);
    }
  });
test("practice touch swipe, tutorial and second ball", async ({ browser }) => {
  const page = await browser.newPage({
    ...devices["Pixel 5"],
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const attempts = [];
  page.on("websocket", (ws) =>
    ws.on("framesent", ({ payload }) => {
      if (typeof payload === "string" && payload.includes('["shot",'))
        attempts.push(
          JSON.parse(payload.slice(payload.indexOf("[")))[1].attempt,
        );
    }),
  );
  await page.goto("/");
  await click(page, "How to play");
  await click(page, "Next");
  await click(page, "Next");
  await click(page, "Got it");
  await click(page, "Solo practice");
  await expect(page.locator("canvas")).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y }] : [],
    });
  await touch("touchStart", 145, 530);
  await touch("touchMove", 278, 530);
  await touch("touchMove", 373, 290);
  await touch("touchEnd");
  await expect(page.getByText(/0 down/)).toBeVisible();
  await page.getByRole("button", { name: /Bowl/ }).tap();
  await expect.poll(() => attempts).toEqual([0, 1]);
  await expect(page.locator(".score h3")).toContainText("2 / 5");
  expect(errors).toEqual([]);
  await page.close();
});
