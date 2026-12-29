import R from "@dimforge/rapier3d-compat";
await R.init();
const dt = 1 / 120;
// Preserve the approach and impact at real speed. Sample the full settling
// period more sparsely so a wobbling pin cannot hold the lane for 4.5s.
function replay(frames, stride, speed) {
  const count = frames.length / stride;
  const impact = Math.ceil(30 * (10 / speed + 0.22));
  const length = Math.min(count, impact + 16);
  if (count === length) return new Float32Array(frames);
  const samples = new Float32Array(length * stride);
  for (let i = 0; i < length; i++) {
    const source =
      i <= impact
        ? i
        : impact +
          Math.round(
            ((i - impact) * (count - 1 - impact)) / (length - 1 - impact),
          );
    for (let j = 0; j < stride; j++)
      samples[i * stride + j] = frames[source * stride + j];
  }
  return samples;
}

export function roll({ x, aim, power, spin }, pins, record = true) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = dt;
  try {
    const C = R.ColliderDesc;
    world.createCollider(
      C.cuboid(0.61, 0.05, 6.5).setTranslation(0, -0.05, 5).setFriction(0.28),
    );
    const body = (x, y, z) =>
      world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z));
    const bodies = pins.map((p) => {
      const b = body(p.x, 0.141, p.z);
      if (p.q) b.setRotation(p.q, true);
      b.setAngularDamping(0.45);
      world.createCollider(
        C.cylinder(0.068, 0.042)
          .setTranslation(0, -0.072, 0)
          .setMass(0.95)
          .setRestitution(0.32)
          .setFriction(0.36),
        b,
      );
      for (const [y, r, m] of [
        [-0.024, 0.066, 0.35],
        [0.081, 0.034, 0.08],
        [0.192, 0.045, 0.16],
      ])
        world.createCollider(
          C.ball(r).setTranslation(0, y, 0).setMass(m).setRestitution(0.38),
          b,
        );
      return b;
    });
    const ball = body(x, 0.109, 10),
      speed = 6 + power * 6;
    world.createCollider(
      C.ball(0.108).setMass(6.8).setFriction(0.18).setRestitution(0.38),
      ball,
    );
    ball.enableCcd(true);
    ball.setLinvel({ x: (aim * speed) / 10, y: 0, z: -speed }, true);
    ball.setAngvel({ x: -speed / 0.108, y: 0, z: -spin * 24 }, true);
    let gutter = false,
      quiet = 0;
    const frames = [];
    const fallen = (b) => {
      const { x, y } = b.translation(),
        q = b.rotation();
      return Math.abs(x) > 0.61 || y < 0.08 || q.x * q.x + q.z * q.z > 0.067;
    };
    for (let i = 0; i < 540; i++) {
      if (i % 4 === 0 && record)
        for (const b of [ball, ...bodies]) {
          const { x, y, z } = b.translation(),
            q = b.rotation();
          frames.push(x, y, z, q.x, q.y, q.z, q.w);
        }
      const pos = ball.translation();
      if (!gutter && pos.z > 0.2 && Math.abs(pos.x) > 0.61) {
        gutter = true;
        ball.setTranslation(
          { x: Math.sign(pos.x) * 0.7, y: 0.035, z: pos.z },
          true,
        );
        ball.setEnabled(false);
      }
      if (gutter)
        ball.setTranslation(
          { x: ball.translation().x, y: 0.035, z: pos.z - speed * dt },
          true,
        );
      world.step();
      if (pos.z < -1.4 || i > 260) {
        const stable = bodies.every(
          (b) =>
            fallen(b) ||
            (Math.hypot(...Object.values(b.linvel())) < 0.06 &&
              Math.hypot(...Object.values(b.angvel())) < 0.5),
        );
        quiet = stable ? quiet + 1 : 0;
        if (quiet > 32) break;
      }
    }
    const standing = bodies.flatMap((b, i) => {
      const { x, z } = b.translation(),
        q = b.rotation();
      return fallen(b)
        ? []
        : [{ id: pins[i].id, x, z, q: { x: q.x, y: q.y, z: q.z, w: q.w } }];
    });
    return {
      standing,
      gutter,
      frames: replay(frames, 7 * (pins.length + 1), speed),
    };
  } finally {
    world.free();
  }
}
