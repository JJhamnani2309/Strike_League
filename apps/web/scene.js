import * as T from "three";
import { rack } from "../../packages/bowling-engine/rack.js";

function maple() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 2048;
  const c = canvas.getContext("2d");
  for (let i = 0; i < 16; i++) {
    for (let y = (-i * 117) % 400; y < 2048; y += 400) {
      c.fillStyle =
        "hsl(" + (29 + (i % 4)) + " 76% " + (48 + ((i * 7 + y) % 13)) + "%)";
      c.fillRect(i * 32, y, 31.8, 399);
    }
    for (let j = 0; j < 32; j++) {
      c.fillStyle = "rgba(255,240,180," + Math.random() * 0.16 + ")";
      c.fillRect(i * 32 + j, 0, 1, 2048);
    }
  }
  const g = c.createLinearGradient(0, 0, 512, 0);
  for (const [x, color] of [
    [0, "#00eeffff"],
    [0.11, "#ffce7800"],
    [0.89, "#ffeaaa00"],
    [1, "#a854ff"],
  ])
    g.addColorStop(x, color);
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 2048);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export function scene(el, state) {
  const renderer = new T.WebGLRenderer({
    antialias: false,
    powerPreference: "high-performance",
  });
  el.append(renderer.domElement);
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(50, 1, 0.025, 50);
  world.background = new T.Color(0x080622);
  world.fog = new T.FogExp2(0x140b38, 0.033);
  const solid = (color, shine = 40) =>
    new T.MeshPhongMaterial({ color, shininess: shine, specular: 0x888888 });
  const glow = (color) => new T.MeshBasicMaterial({ color });
  const box = new T.BoxGeometry(),
    white = solid(0xffffff),
    red = solid(0xff1943),
    dark = solid(0x151530),
    cyan = glow(0x36faff),
    purple = glow(0xa150ff);
  function add(geo, mat, x, y, z, parent = world) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function bar(mat, x, y, z, w, h, l) {
    const m = add(box, mat, x, y, z);
    m.scale.set(w, h, l);
    return m;
  }
  const map = maple(),
    wood = new T.MeshPhongMaterial({ map, shininess: 25, specular: 0x774433 });
  const profile = [
    [0.04, -0.14],
    [0.051, -0.12],
    [0.066, -0.065],
    [0.065, -0.025],
    [0.03, 0.066],
    [0.028, 0.105],
    [0.045, 0.17],
    [0.044, 0.2],
    [0.034, 0.221],
    [0.018, 0.235],
    [0, 0.237],
  ];
  const shape = new T.LatheGeometry(
    profile.map((v) => new T.Vector2(...v)),
    24,
  );
  const stripe = new T.CylinderGeometry(0.032, 0.032, 0.016, 20);
  const shade = new T.CircleGeometry(1, 24),
    shadow = new T.MeshBasicMaterial({
      color: 0x140916,
      transparent: true,
      opacity: 0.42,
    });
  function blob(r) {
    const m = add(shade, shadow, 0, 0.003, 0);
    m.scale.set(r, r * 1.4, 1);
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  const pins = rack.map(() => {
    const m = add(shape, white, 0, 0, 0);
    for (const y of [0.068, 0.098]) add(stripe, red, 0, y, 0, m);
    return m;
  });
  const sphere = new T.SphereGeometry(1, 32, 20);
  const hole = new T.SphereGeometry(1, 10, 8);
  const ball = add(sphere, solid(0x7224fe, 68), 0, 0.11, 10);
  ball.scale.setScalar(0.115);
  for (const [x, y] of [
    [-0.19, 0.64],
    [0.2, 0.64],
    [0, 0.32],
  ])
    add(
      hole,
      dark,
      x,
      y,
      Math.sqrt(1 - x * x - y * y) - 0.025,
      ball,
    ).scale.setScalar(0.115);
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  state.hitsBall = (event) => {
    if (!ball.visible || state.waiting || state.replay || state.locked)
      return false;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(
      (2 * (event.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (event.clientY - rect.top)) / rect.height,
    );
    ray.setFromCamera(pointer, camera);
    return ray.intersectObject(ball, false).length > 0;
  };
  const blobs = [ball, ...pins].map((_, i) => blob(i ? 0.08 : 0.125));
  const distantPin = new T.LatheGeometry(
    profile.map((v) => new T.Vector2(...v)),
    8,
  );
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.72;
    bar(wood, x, -0.05, 5, 1.22, 0.1, 13);
    bar(dark, x, -0.17, 5, 1.72, 0.17, 13);
    for (const sign of [-1, 1]) {
      bar(i % 2 ? purple : cyan, x + 0.785 * sign, 0.01, 5, 0.022, 0.024, 13);
      bar(dark, x + 0.83 * sign, 0, 5, 0.068, 0.09, 13);
    }
    if (i) for (const p of rack) add(distantPin, white, x + p.x, 0.14, p.z);
    bar(dark, x, 0.67, -1.62, 1.67, 1.34, 0.15);
    bar(purple, x, 0.54, -1.5, 1.65, 0.025, 0.04);
    for (const sign of [-1, 1])
      for (let j = 0; j < 3; j++)
        bar(
          j === 1 ? purple : cyan,
          x + sign * 0.28,
          0.82 + j * 0.13,
          -1.5,
          0.62,
          0.04,
          0.03,
        ).rotation.z = sign * 0.36;
  }
  for (let z = -1; z < 12; z += 2)
    for (const sign of [-1, 1])
      bar(z % 4 === 1 ? purple : cyan, sign * 3.6, 2.4, z, 3.1, 0.035, 0.06);
  // Repeated lane fixtures only need one draw per geometry/material pair.
  for (const material of [wood, dark, purple, cyan, white]) {
    const props = world.children.filter(
      (m) => m.material === material && !pins.includes(m),
    );
    const batch = new T.InstancedMesh(
      props[0].geometry,
      material,
      props.length,
    );
    props.forEach((m, i) => {
      m.updateMatrix();
      batch.setMatrixAt(i, m.matrix);
      world.remove(m);
    });
    world.add(batch);
  }
  world.add(new T.HemisphereLight(0xe8eaff, 0xdd98b0, 1.65));
  for (const [color, x, y, z, intensity] of [
    [0xffffff, 2, 5, 3, 2],
    [0x46caff, -3, 2, -2, 2],
    [0xce70ff, 3, 1, -3, 2],
  ]) {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    world.add(l);
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ratio = Math.min(1.4, devicePixelRatio),
    last = performance.now(),
    slow = 0,
    raf;
  let idleKey;
  const nextPosition = new T.Vector3(),
    nextRotation = new T.Quaternion();
  function resize() {
    idleKey = null;
    camera.aspect = el.clientWidth / el.clientHeight;
    camera.fov = camera.aspect < 0.65 ? 65 : 50;
    camera.updateProjectionMatrix();
    // Cap the total pixel cost even on large high-DPI displays.
    renderer.setPixelRatio(
      Math.min(ratio, Math.sqrt(1050000 / (el.clientWidth * el.clientHeight))),
    );
    renderer.setSize(el.clientWidth, el.clientHeight, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  resize();
  renderer.domElement.addEventListener("webglcontextrestored", resize);
  function animate(t) {
    raf = requestAnimationFrame(animate);
    const idle = !state.replay && !state.waiting;
    const key = idle
      ? [
          state.turn,
          state.x,
          state.locked,
          state.present.map((p) => p.id),
        ].join(":")
      : null;
    if (idle && key === idleKey) {
      last = t;
      return;
    }
    idleKey = key;
    slow = t - last > 32 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 5 && ratio > 0.7) {
      ratio *= 0.8;
      resize();
      slow = 0;
    }
    last = t;
    const { x, present, replay, waiting, locked } = state;
    pins.forEach((m) => (m.visible = false));
    ball.visible = !locked || !!replay;
    let follow = 0;
    if (replay) {
      const { frames, start, before, duration } = replay;
      const elapsed = t - start,
        stride = (before.length + 1) * 7;
      let index =
        Math.max(
          0,
          Math.min(frames.length / stride - 1, Math.floor(elapsed * 0.03)),
        ) * stride;
      for (const mesh of [ball, ...before.map((p) => pins[p.id])]) {
        mesh.visible = true;
        mesh.position.fromArray(frames, index);
        mesh.quaternion.fromArray(frames, index + 3);
        // Interpolate 30 Hz physics samples at display refresh rate.
        if (index + stride < frames.length && elapsed >= 0) {
          const alpha = (elapsed * 0.03) % 1;
          mesh.position.lerp(
            nextPosition.fromArray(frames, index + stride),
            alpha,
          );
          mesh.quaternion.slerp(
            nextRotation.fromArray(frames, index + stride + 3),
            alpha,
          );
        }
        index += 7;
      }
      follow = Math.min(1, Math.max(0, (10 - ball.position.z) / 10));
      if (elapsed >= duration) state.replay = null;
    } else {
      for (const p of present) {
        const m = pins[p.id];
        m.visible = true;
        m.position.set(p.x, 0.14, p.z);
        m.quaternion.identity();
        if (p.q) m.quaternion.copy(p.q);
      }
      // Predict only the free roll. Contacts and pinfall always come from the server.
      const distance = waiting
        ? Math.min(5, (Math.max(0, t - waiting) * state.speed) / 1000)
        : 0;
      ball.position.set(
        x + ((state.direction || 0) * distance) / 10,
        0.11,
        10 - distance,
      );
      ball.rotation.set(-distance / 0.108, 0, 0);
      follow = distance / 10;
    }
    [ball, ...pins].forEach((m, i) => {
      const b = blobs[i];
      b.visible = m.visible && m.position.y > 0;
      b.position.x = m.position.x;
      b.position.z = m.position.z;
    });
    const chase = reduced ? 0 : follow;
    camera.position.set(0, 1.04 - chase * 0.32, 11.75 - chase * 9.35);
    camera.rotation.x = -0.257;
    renderer.render(world, camera);
  }
  raf = requestAnimationFrame(animate);
  return () => {
    delete state.hitsBall;
    observer.disconnect();
    cancelAnimationFrame(raf);
    world.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      o.material?.dispose();
    });
    map.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
