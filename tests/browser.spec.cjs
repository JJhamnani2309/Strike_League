const { test, expect, devices } = require('@playwright/test');

// Isolated browser diagnostic until a playable application is available.
const fixture = `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body { margin:0; background:#101723; color:white; font:18px system-ui;
  display:grid; place-content:center; text-align:center; height:100dvh }
canvas { width:240px; height:120px; border-radius:12px }
</style>
<main>WebGL 2 input check<p><canvas width="240" height="120"></canvas></p>
<output>Waiting for input</output></main>
<script>
const canvas = document.querySelector('canvas');
const gl = canvas.getContext('webgl2');
gl.clearColor(.25,.3,.4,1);
gl.clear(gl.COLOR_BUFFER_BIT);
canvas.onpointerdown = e => {
  const input = e.pointerType;
  localStorage.setItem('input', input);
  gl.clearColor(input === 'touch' ? .9 : .1, .7, .6, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const pixel = new Uint8Array(4);
  gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  canvas.dataset.red = pixel[0];
  document.querySelector('output').textContent = input + ' received';
};
</script>`;

test('desktop and mobile contexts isolate storage and render pointer input', async ({ browser }, info) => {
  const errors = [];
  const desktop = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const mobile = await browser.newContext(devices['Pixel 5']);
  try {
    const [mouse, touch] = await Promise.all([desktop, mobile].map(async context => {
      const page = await context.newPage();
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://browser.test/**', route =>
        route.fulfill({ contentType: 'text/html', body: fixture }));
      await page.goto('https://browser.test/');
      return page;
    }));
    expect(errors).toEqual([]);
    const stored = page => page.evaluate(() => localStorage.getItem('input'));
    await mouse.locator('canvas').click();
    expect(await stored(touch)).toBeNull();
    await touch.locator('canvas').tap();
    for (const [page, input, red] of [[mouse, 'mouse', 26], [touch, 'touch', 230]]) {
      expect(await stored(page)).toBe(input);
      await expect(page.locator('output')).toHaveText(input + ' received');
      const actual = await page.locator('canvas').getAttribute('data-red');
      expect(Math.abs(Number(actual) - red)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(input + '.png'), scale: 'css' });
    }
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([desktop.close(), mobile.close()]);
  }
});
