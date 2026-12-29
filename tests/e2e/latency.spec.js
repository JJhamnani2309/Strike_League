import { test, expect } from "@playwright/test";

async function practice(page) {
  await page.goto("/");
  await page.getByText("Solo practice").click();
  await page.getByLabel("Nickname").fill("Pat");
  await page.getByText("Start practice").click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.waitForTimeout(500);
}
test("solo rendering during a throw", async ({ page }) => {
  await practice(page);
  await page.evaluate(() => {
    const start = performance.now(),
      times = [start];
    window.sample = new Promise((resolve) => {
      function frame(now) {
        times.push(now);
        if (now - start < 1400) requestAnimationFrame(frame);
        else
          resolve({
            fps: Math.round(((times.length - 1) * 1000) / (now - start)),
            maxGap: Math.round(
              Math.max(...times.slice(1).map((v, i) => v - times[i])),
            ),
          });
      }
      requestAnimationFrame(frame);
    });
  });
  await page.getByRole("button", { name: /Bowl/ }).click();
  console.log("Solo animation", await page.evaluate(() => window.sample));
  await expect(page.getByText(/down · Ball 2/)).toBeVisible();
});

test("lost replay recovers the rack without repeating the throw", async ({
  page,
}) => {
  let dropped = false,
    skipBinary = false,
    shots = 0;
  await page.routeWebSocket(/socket\.io/, (client) => {
    const server = client.connectToServer();
    client.onMessage((data) => {
      if (typeof data === "string" && data.includes('["shot",')) shots++;
      server.send(data);
    });
    server.onMessage((data) => {
      if (skipBinary) {
        skipBinary = false;
        return;
      }
      if (!dropped && typeof data === "string" && data.startsWith("461-")) {
        dropped = true;
        skipBinary = true;
        return;
      }
      client.send(data);
    });
  });
  await practice(page);
  await page.getByRole("button", { name: /Bowl/ }).click();
  await expect(page.getByText("Syncing lane…")).toBeVisible();
  await expect(page.getByText(/6 down · Ball 2/)).toBeVisible({
    timeout: 4000,
  });
  expect(dropped).toBe(true);
  expect(shots).toBe(1);
  await page.getByRole("button", { name: /Bowl/ }).click();
  await expect(page.locator(".score h3")).toContainText("2 / 10");
  expect(shots).toBe(2);
});

test("bowling plays roll and pin samples and respects mute", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.effects = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.effects.push(Math.round(this.buffer.duration * 100));
      return original.apply(this, args);
    };
  });
  await practice(page);
  await page.getByRole("button", { name: /Bowl/ }).click();
  await expect(page.getByText(/down · Ball 2/)).toBeVisible();
  expect(await page.evaluate(() => window.effects)).toEqual([142, 136]);
  await page.getByRole("button", { name: "Mute", exact: true }).click();
  await page.getByRole("button", { name: /Bowl/ }).click();
  await expect(page.locator(".score h3")).toContainText("2 / 10");
  expect(await page.evaluate(() => window.effects)).toHaveLength(2);
  expect(errors).toEqual([]);
});
test("hold Bowl and slide to add power and spin", async ({ browser }) => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 727 },
  });
  const shots = [];
  page.on("websocket", (ws) =>
    ws.on("framesent", ({ payload }) => {
      if (typeof payload === "string" && payload.includes('["shot",'))
        shots.push(JSON.parse(payload.slice(payload.indexOf("[")))[1]);
    }),
  );
  await practice(page);
  const bowl = page.getByRole("button", { name: /Bowl/ });
  await expect(page.getByRole("slider")).toHaveCount(0);
  const cdp = await page.context().newCDPSession(page);
  const box = await bowl.boundingBox();
  const touch = (type, dx) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        dx === undefined
          ? []
          : [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 }],
    });
  await touch("touchStart", 0);
  await touch("touchMove", -103);
  await expect(page.locator(".charge strong")).toHaveText("100%");
  await expect(page.locator(".charge span")).toContainText("Left");
  await page.screenshot({ path: "output/review/hold-mobile.png" });
  await touch("touchEnd");
  await expect.poll(() => shots.length).toBe(1);
  expect(shots[0].power).toBe(1);
  expect(shots[0].spin).toBeCloseTo(-0.4);
  expect(shots[0].x).toBe(0);
  await expect(bowl).toBeEnabled();
  await page.setViewportSize({ width: 1280, height: 720 });
  await bowl.focus();
  await page.keyboard.down("Space");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".charge span")).toContainText("Right");
  await page.keyboard.press("Escape");
  await page.keyboard.up("Space");
  await expect(page.locator(".charge")).toHaveCount(0);
  expect(shots).toHaveLength(1);
  const rect = await bowl.boundingBox();
  await page.mouse.move(rect.x + 60, rect.y + 25);
  await page.mouse.down();
  await page.mouse.move(rect.x + 118, rect.y + 25);
  await page.waitForTimeout(520);
  await page.screenshot({ path: "output/review/hold-desktop.png" });
  await page.mouse.up();
  await expect.poll(() => shots.length).toBe(2);
  expect(shots[1].spin).toBeGreaterThan(0);
  expect(shots[1].power).toBeLessThan(1);
  await page.close();
});
test("grab the 3D ball with a mouse, cancel, then hold and hook", async ({
  page,
}) => {
  const shots = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (ws) =>
    ws.on("framesent", ({ payload }) => {
      if (typeof payload === "string" && payload.includes('["shot",'))
        shots.push(JSON.parse(payload.slice(payload.indexOf("[")))[1]);
    }),
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  await practice(page);
  await page.mouse.move(640, 550);
  await expect(page.locator(".lane")).toHaveCSS("cursor", "grab");
  await page.mouse.down();
  await page.mouse.move(570, 550);
  await expect(page.locator(".charge")).toContainText("Left");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(shots).toHaveLength(0);
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.getByRole("button", { name: "Aim right" }).click();
  await page.waitForTimeout(200);
  await page.mouse.move(733, 610);
  await page.mouse.down();
  await page.mouse.move(840, 535, { steps: 6 });
  await expect(page.locator(".charge.fromBall strong")).toHaveText("100%");
  await expect(page.locator(".charge span")).toContainText("Right");
  await page.screenshot({ path: "output/review/grab-ball.png" });
  await page.mouse.up();
  await expect.poll(() => shots.length).toBe(1);
  expect(shots[0].power).toBe(1);
  expect(shots[0].spin).toBeCloseTo(0.4);
  expect(shots[0].x).toBeCloseTo(0.025);
  await expect(page.locator(".charge")).toHaveCount(0);
  expect(errors).toEqual([]);
});
