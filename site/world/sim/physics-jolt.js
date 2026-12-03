// Jolt Physics adapter for the town simulation (single-threaded WebAssembly build, vendored in
// site/vendor/jolt/). Everything is created in a fixed order and stepped at a fixed rate so the
// same day replays identically.

const LAYER_STATIC = 0;
const LAYER_MOVING = 1;
export const LAYER_RAGDOLL = 2; // body parts: hit scenery, props and you, not each other's limbs
const LAYER_SOFT = 3; // cloth and balloons: hit everything solid, and your body proxy
const LAYER_PROXY = 4; // a kinematic stand-in for you that only soft things feel
const LAYER_CHARACTER = 5; // what your (virtual) character sweeps against: solid things only
// Small light things (cups, envelopes, pencils, cardboard pieces): they hit the world and each
// other but your character walks over them — a capsule standing on an envelope can be flung
// skywards by the solver (playtest round 6: launched ~80 m).
const LAYER_DEBRIS = 6;
const NUM_LAYERS = 7;
const DEBRIS_MASS = 2; // kg: below this a loose item is debris

export const GRAVITY = -15;
export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.75;

export async function loadJolt() {
  const mod = await import(new URL("../../vendor/jolt/jolt-physics.wasm.js", import.meta.url).href);
  return mod.default();
}

export function createJoltPhysics(Jolt) {
  // Layers: static scenery never collides with itself; everything else collides with everything.
  const pairFilter = new Jolt.ObjectLayerPairFilterTable(NUM_LAYERS);
  pairFilter.EnableCollision(LAYER_STATIC, LAYER_MOVING);
  pairFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);
  pairFilter.EnableCollision(LAYER_STATIC, LAYER_RAGDOLL);
  pairFilter.EnableCollision(LAYER_MOVING, LAYER_RAGDOLL);
  for (const l of [LAYER_STATIC, LAYER_MOVING, LAYER_RAGDOLL, LAYER_PROXY]) pairFilter.EnableCollision(LAYER_SOFT, l);
  for (const l of [LAYER_STATIC, LAYER_MOVING, LAYER_RAGDOLL]) pairFilter.EnableCollision(LAYER_CHARACTER, l);
  for (const l of [LAYER_STATIC, LAYER_MOVING, LAYER_RAGDOLL, LAYER_SOFT, LAYER_DEBRIS]) pairFilter.EnableCollision(LAYER_DEBRIS, l);
  const bpStatic = new Jolt.BroadPhaseLayer(0);
  const bpMoving = new Jolt.BroadPhaseLayer(1);
  const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(NUM_LAYERS, 2);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_STATIC, bpStatic);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, bpMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_RAGDOLL, bpMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_SOFT, bpMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_PROXY, bpMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_CHARACTER, bpMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_DEBRIS, bpMoving);
  const settings = new Jolt.JoltSettings();
  settings.mMaxWorkerThreads = 0;
  settings.mObjectLayerPairFilter = pairFilter;
  settings.mBroadPhaseLayerInterface = bpInterface;
  settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bpInterface, 2, pairFilter, NUM_LAYERS);
  const jolt = new Jolt.JoltInterface(settings);
  Jolt.destroy(settings);

  const system = jolt.GetPhysicsSystem();
  const bodies = system.GetBodyInterface();
  const gravity = new Jolt.Vec3(0, GRAVITY, 0);
  system.SetGravity(gravity);

  const identity = new Jolt.Quat(0, 0, 0, 1);
  const tmpV = new Jolt.Vec3(0, 0, 0);
  const tmpR = new Jolt.RVec3(0, 0, 0);
  const tmpQ = new Jolt.Quat(0, 0, 0, 1);

  const dynamics = []; // { id, bodyId, soft? } in creation order (soft balls included)
  const cloths = new Map(); // id -> { bodyId, verts, n, pinned }
  let proxy = null;
  const vehicles = new Map(); // id -> { bodyId, con, ctl }

  // ---- soft bodies (docs/town-life-design.md §0.4) ------------------------------------------
  // A soft body's vertices live in its local frame; with mUpdatePosition the body position
  // follows their centre, so rigid-style queries (position, velocity) still make sense.
  const ICO = (() => {
    const t = (1 + Math.sqrt(5)) / 2;
    let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => p.map((x) => x / Math.hypot(...p)));
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const cache = new Map();
    const mid = (a, b) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!cache.has(k)) {
        const p = v[a].map((x, i) => (x + v[b][i]) / 2);
        const l = Math.hypot(...p);
        v.push(p.map((x) => x / l));
        cache.set(k, v.length - 1);
      }
      return cache.get(k);
    };
    const nf = [];
    for (const [a, b, c] of f) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = nf;
    return { v, f };
  })();

  function softSettings(points, faces, invMass, attrs) {
    const ss = new Jolt.SoftBodySharedSettings();
    const sv = new Jolt.SoftBodySharedSettingsVertex();
    points.forEach((p, i) => {
      sv.mPosition.x = p[0];
      sv.mPosition.y = p[1];
      sv.mPosition.z = p[2];
      sv.mInvMass = invMass(i);
      ss.mVertices.push_back(sv);
    });
    Jolt.destroy(sv);
    for (const [a, b, c] of faces) {
      const f = new Jolt.SoftBodySharedSettingsFace(a, b, c, 0);
      ss.AddFace(f);
      Jolt.destroy(f);
    }
    const attr = new Jolt.SoftBodySharedSettingsVertexAttributes();
    attr.mCompliance = attrs.compliance;
    attr.mShearCompliance = attrs.compliance;
    attr.mBendCompliance = attrs.bend;
    if (attrs.lra) attr.mLRAType = Jolt.SoftBodySharedSettings_ELRAType_EuclideanDistance;
    ss.CreateConstraints(attr, 1, Jolt.SoftBodySharedSettings_EBendType_Distance);
    Jolt.destroy(attr);
    ss.Optimize();
    return ss;
  }

  function createSoft(ss, center, configure) {
    tmpR.Set(center[0], center[1], center[2]);
    const cs = new Jolt.SoftBodyCreationSettings(ss, tmpR, identity, LAYER_SOFT);
    configure(cs);
    const body = bodies.CreateSoftBody(cs);
    Jolt.destroy(cs);
    bodies.AddBody(body.GetID(), Jolt.EActivation_Activate);
    const mp = Jolt.castObject(body.GetMotionProperties(), Jolt.SoftBodyMotionProperties);
    return { bodyId: body.GetID(), verts: mp.GetVertices() };
  }

  const softOf = (id) => dynamics.find((d) => d.id === id && d.soft) || null;
  function softVelocity(b) {
    const n = b.verts.size();
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < n; i++) {
      const v = b.verts.at(i).mVelocity;
      x += v.GetX();
      y += v.GetY();
      z += v.GetZ();
    }
    return [x / n, y / n, z / n];
  }
  function softAddVelocity(b, dv, set = false) {
    const n = b.verts.size();
    for (let i = 0; i < n; i++) {
      const vx = b.verts.at(i);
      if (vx.mInvMass === 0) continue;
      const v = vx.mVelocity;
      if (set) v.Set(dv[0], dv[1], dv[2]);
      else v.Set(v.GetX() + dv[0], v.GetY() + dv[1], v.GetZ() + dv[2]);
    }
    bodies.ActivateBody(b.bodyId);
  }
  const kinematics = new Map(); // id -> { bodyId, half }

  function createBody(shape, center, rotation, motion, layer, configure) {
    tmpR.Set(center[0], center[1], center[2]);
    const cs = new Jolt.BodyCreationSettings(shape, tmpR, rotation || identity, motion, layer);
    if (configure) configure(cs);
    const body = bodies.CreateBody(cs);
    Jolt.destroy(cs);
    const activation = motion === Jolt.EMotionType_Static ? Jolt.EActivation_DontActivate : Jolt.EActivation_Activate;
    bodies.AddBody(body.GetID(), activation);
    return body.GetID();
  }

  function boxShape(half) {
    tmpV.Set(half[0], half[1], half[2]);
    return new Jolt.BoxShape(tmpV, Math.min(0.05, half[0] * 0.5, half[1] * 0.5, half[2] * 0.5), null);
  }

  // ---- player: a virtual character (capsule, feet at its position) ----------------------------
  let character = null;
  let updateSettings = null;
  let bpFilter = null;
  let layerFilter = null;
  let bodyFilter = null;
  let shapeFilter = null;

  const api = {
    Jolt,
    // Low-level access for the body module (ragdolls) — same instances the rest uses.
    raw: { Jolt, jolt, system, bodies, gravity },
    addStaticBox({ center, half }) {
      createBody(boxShape(half), center, null, Jolt.EMotionType_Static, LAYER_STATIC);
    },

    // The ground slab; `hole` ({x0,x1,z0,z1}) is left open for a basin added with addMesh.
    addGround(hole = null) {
      if (!hole) {
        createBody(boxShape([200, 0.5, 200]), [0, -0.5, 0], null, Jolt.EMotionType_Static, LAYER_STATIC);
        return;
      }
      const E = 200;
      const slab = (x0, x1, z0, z1) => createBody(boxShape([(x1 - x0) / 2, 0.5, (z1 - z0) / 2]), [(x0 + x1) / 2, -0.5, (z0 + z1) / 2], null, Jolt.EMotionType_Static, LAYER_STATIC);
      slab(-E, E, -E, hole.z0);
      slab(-E, E, hole.z1, E);
      slab(-E, hole.x0, hole.z0, hole.z1);
      slab(hole.x1, E, hole.z0, hole.z1);
    },

    // Static triangle mesh (list of [a, b, c] points, counter-clockwise seen from above).
    addMesh(tris) {
      const list = new Jolt.TriangleList();
      list.resize(tris.length);
      const f = new Jolt.Float3(0, 0, 0);
      tris.forEach((t, i) => {
        const tri = list.at(i);
        for (let k = 0; k < 3; k++) {
          f.x = t[k][0];
          f.y = t[k][1];
          f.z = t[k][2];
          tri.set_mV(k, f);
        }
      });
      const settings = new Jolt.MeshShapeSettings(list, new Jolt.PhysicsMaterialList());
      const shape = settings.Create().Get();
      createBody(shape, [0, 0, 0], null, Jolt.EMotionType_Static, LAYER_STATIC);
      Jolt.destroy(settings);
      Jolt.destroy(list);
      Jolt.destroy(f);
    },

    // Buoyancy for a loose item (by id) or a raw body id, under a flat surface at height y.
    buoyancy(idOrBody, y, buoyancy, linearDrag = 0.6, angularDrag = 0.1, dt = 1 / 60) {
      let bodyId = idOrBody;
      if (typeof idOrBody === "string") {
        const b = dynamics.find((d) => d.id === idOrBody);
        if (!b || b.soft) return false;
        bodyId = b.bodyId;
      }
      tmpR.Set(0, y, 0);
      tmpV.Set(0, 1, 0);
      const still = new Jolt.Vec3(0, 0, 0);
      const ok = bodies.ApplyBuoyancyImpulse(bodyId, tmpR, tmpV, buoyancy, linearDrag, angularDrag, still, gravity, dt);
      Jolt.destroy(still);
      return ok;
    },

    // Walkable surfaces: flat decks (f.y) or ramps (f.yAt sampled along z).
    addFloor(f) {
      const thick = 0.1;
      if (typeof f.yAt === "function") {
        const xm = (f.x0 + f.x1) / 2;
        const y0 = f.yAt(xm, f.z0);
        const y1 = f.yAt(xm, f.z1);
        const dz = f.z1 - f.z0;
        const dy = y1 - y0;
        const len = Math.hypot(dz, dy);
        const angle = Math.atan2(dy, dz); // rotation about +x tilts +z toward +y by -angle
        const s = Math.sin(-angle / 2);
        const c = Math.cos(-angle / 2);
        const rot = new Jolt.Quat(s, 0, 0, c);
        // Box centre sits half a thickness below the slope's midline.
        const ny = Math.cos(angle);
        const nz = -Math.sin(angle);
        const center = [xm, (y0 + y1) / 2 - ny * thick, (f.z0 + f.z1) / 2 - nz * thick];
        createBody(boxShape([(f.x1 - f.x0) / 2, thick, len / 2]), center, rot, Jolt.EMotionType_Static, LAYER_STATIC);
        Jolt.destroy(rot);
        return;
      }
      const y = f.y ?? 0;
      createBody(boxShape([(f.x1 - f.x0) / 2, thick, (f.z1 - f.z0) / 2]), [(f.x0 + f.x1) / 2, y - thick, (f.z0 + f.z1) / 2], null, Jolt.EMotionType_Static, LAYER_STATIC);
    },

    addDynamicBox(id, center, size, mass = 20, vel = null, gravityFactor = 1) {
      const half = size.map((v) => Math.max(0.02, v / 2));
      const bodyId = createBody(boxShape(half), center, null, Jolt.EMotionType_Dynamic, mass < DEBRIS_MASS ? LAYER_DEBRIS : LAYER_MOVING, (cs) => {
        cs.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
        cs.mMassPropertiesOverride.mMass = mass;
        cs.mFriction = 0.6;
        cs.mRestitution = 0.15;
        cs.mLinearDamping = 0.2;
        cs.mAngularDamping = 0.4;
        if (vel) {
          tmpV.Set(vel[0], vel[1], vel[2]);
          cs.mLinearVelocity = tmpV;
        }
        cs.mGravityFactor = gravityFactor;
      });
      dynamics.push({ id, bodyId });
    },

    // A water balloon: a pressurised icosphere (42 vertices) that squashes and wobbles.
    addSoftBall(id, center, r, mass, vel = null, pressure = 20) {
      const n = ICO.v.length;
      const ss = softSettings(ICO.v.map((p) => p.map((x) => x * r)), ICO.f, () => n / mass, { compliance: 1e-4, bend: 1e-3 });
      const b = createSoft(ss, center, (cs) => {
        cs.mPressure = pressure;
        cs.mNumIterations = 4;
        cs.mUpdatePosition = true;
        cs.mRestitution = 0;
        cs.mFriction = 0.6;
        cs.mVertexRadius = 0.005;
      });
      const e = { id, bodyId: b.bodyId, soft: "ball", verts: b.verts, mass, r };
      dynamics.push(e);
      if (vel) softAddVelocity(e, vel, true);
    },

    // A hanging sheet: nx × ny vertices, top row pinned along `along` (unit, horizontal) from
    // `top`; it hangs h metres. Pushed by people (and you, through your proxy) and the wind.
    addCloth(id, { top, along, w, h, nx = 8, ny = 7, mass = 0.6 }) {
      const pts = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const s = (i / (nx - 1) - 0.5) * w;
        pts.push([along[0] * s, (-j / (ny - 1)) * h, along[2] * s]);
      }
      const idx = (i, j) => j * nx + i;
      const faces = [];
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        faces.push([idx(i, j), idx(i, j + 1), idx(i + 1, j + 1)], [idx(i, j), idx(i + 1, j + 1), idx(i + 1, j)]);
      }
      const ss = softSettings(pts, faces, (i) => (i < nx ? 0 : (nx * ny) / mass), { compliance: 1e-5, bend: 1e-2, lra: true });
      const b = createSoft(ss, top, (cs) => {
        cs.mNumIterations = 4;
        cs.mUpdatePosition = false;
        cs.mLinearDamping = 0.3;
        cs.mFriction = 0.5;
        cs.mVertexRadius = 0.02;
      });
      cloths.set(id, { ...b, nx, ny, top });
    },

    // World positions of a cloth's vertices (row-major from the pinned edge), or null.
    clothVertices(id) {
      const c = cloths.get(id);
      if (!c) return null;
      const n = c.verts.size();
      const out = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const p = c.verts.at(i).mPosition;
        out[i * 3] = c.top[0] + p.GetX();
        out[i * 3 + 1] = c.top[1] + p.GetY();
        out[i * 3 + 2] = c.top[2] + p.GetZ();
      }
      return out;
    },

    // Wind: a gentle, gusty push on the free vertices (deterministic: the caller passes it).
    windCloth(id, v) {
      const c = cloths.get(id);
      if (!c) return;
      const n = c.verts.size();
      for (let i = c.nx; i < n; i++) {
        const vel = c.verts.at(i).mVelocity;
        const k = (i / n) * 0.6 + 0.4;
        vel.Set(vel.GetX() + v[0] * k, vel.GetY() + v[1] * k, vel.GetZ() + v[2] * k);
      }
      bodies.ActivateBody(c.bodyId);
    },

    // A soft ball's shape for drawing: centre + half-extents [cx, cy, cz, ex, ey, ez].
    softExtents(id) {
      const b = softOf(id);
      if (!b) return null;
      const p = bodies.GetPosition(b.bodyId);
      const lo = [1e9, 1e9, 1e9];
      const hi = [-1e9, -1e9, -1e9];
      const n = b.verts.size();
      for (let i = 0; i < n; i++) {
        const q = b.verts.at(i).mPosition;
        const v = [q.GetX(), q.GetY(), q.GetZ()];
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], v[k]);
          hi[k] = Math.max(hi[k], v[k]);
        }
      }
      return [p.GetX() + (lo[0] + hi[0]) / 2, p.GetY() + (lo[1] + hi[1]) / 2, p.GetZ() + (lo[2] + hi[2]) / 2, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
    },

    // ---- vehicles (docs/town-life-design.md §0.7) ---------------------------------------------
    // A bicycle: Jolt's motorcycle controller (two wheels, a lean controller that keeps it up and
    // leans it into turns), scaled to a town bike with its rider: 80 kg, ~8 m/s flat out.
    addBike(id, at, yaw = 0) {
      const V = (x, y, z) => new Jolt.Vec3(x, y, z);
      const HL = 0.45;
      const HW = 0.1;
      const HH = 0.25;
      const R = 0.34;
      const box = new Jolt.BoxShapeSettings(V(HW, HH, HL), 0.05);
      const shapeSettings = new Jolt.OffsetCenterOfMassShapeSettings(V(0, -HH, 0), box);
      tmpR.Set(at[0], at[1] ?? 0.71, at[2]);
      const q = new Jolt.Quat(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      const cs = new Jolt.BodyCreationSettings(shapeSettings.Create().Get(), tmpR, q, Jolt.EMotionType_Dynamic, LAYER_MOVING);
      cs.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
      cs.mMassPropertiesOverride.mMass = 80;
      const body = bodies.CreateBody(cs);
      Jolt.destroy(cs);
      Jolt.destroy(q);
      bodies.AddBody(body.GetID(), Jolt.EActivation_Activate);
      const vs = new Jolt.VehicleConstraintSettings();
      vs.mMaxPitchRollAngle = Math.PI / 3;
      const wheel = (z, front) => {
        const w = new Jolt.WheelSettingsWV();
        w.mPosition = V(0, -0.9 * HH, z);
        if (front) {
          const caster = (25 * Math.PI) / 180;
          const sd = V(0, -1, Math.tan(caster)).Normalized();
          w.mSuspensionDirection = sd;
          w.mSteeringAxis = V(-sd.GetX(), -sd.GetY(), -sd.GetZ());
          w.mMaxSteerAngle = (35 * Math.PI) / 180;
        } else {
          w.mSuspensionDirection = V(0, -1, 0);
          w.mSteeringAxis = V(0, 1, 0);
          w.mMaxSteerAngle = 0;
        }
        w.mRadius = R;
        w.mWidth = 0.04;
        w.mSuspensionMinLength = 0.15;
        w.mSuspensionMaxLength = 0.3;
        w.mSuspensionSpring.mFrequency = 2.0;
        w.mMaxBrakeTorque = 250;
        w.mMaxHandBrakeTorque = front ? 0 : 600;
        return w;
      };
      vs.mWheels.clear();
      vs.mWheels.push_back(wheel(HL + 0.1, true));
      vs.mWheels.push_back(wheel(-HL - 0.1, false));
      const cc = new Jolt.MotorcycleControllerSettings();
      cc.mMaxLeanAngle = (40 * Math.PI) / 180;
      cc.mLeanSpringConstant = 1500;
      cc.mLeanSpringDamping = 300;
      cc.mEngine.mMaxTorque = 50;
      cc.mEngine.mMinRPM = 60;
      cc.mEngine.mMaxRPM = 850;
      cc.mTransmission.mMode = Jolt.ETransmissionMode_Auto;
      cc.mTransmission.mGearRatios.clear();
      cc.mTransmission.mGearRatios.push_back(1.0);
      cc.mTransmission.mReverseGearRatios.clear();
      cc.mTransmission.mReverseGearRatios.push_back(-1.0);
      cc.mTransmission.mShiftUpRPM = 1e6;
      cc.mTransmission.mShiftDownRPM = 0;
      cc.mTransmission.mClutchStrength = 10;
      cc.mDifferentials.clear();
      const diff = new Jolt.VehicleDifferentialSettings();
      diff.mLeftWheel = -1;
      diff.mRightWheel = 1;
      diff.mDifferentialRatio = 3.5;
      cc.mDifferentials.push_back(diff);
      vs.mController = cc;
      const con = new Jolt.VehicleConstraint(body, vs);
      con.SetVehicleCollisionTester(new Jolt.VehicleCollisionTesterCastCylinder(LAYER_MOVING, 1));
      system.AddConstraint(con);
      system.AddStepListener(new Jolt.VehicleConstraintStepListener(con));
      const ctl = Jolt.castObject(con.GetController(), Jolt.MotorcycleController);
      vehicles.set(id, { bodyId: body.GetID(), con, ctl, R });
    },

    // A handcart: an open box on wheels (a low-friction tray you push; what's in it rides along).
    addCart(id, at, yaw = 0) {
      const V = (x, y, z) => new Jolt.Vec3(x, y, z);
      const cs0 = new Jolt.StaticCompoundShapeSettings();
      const part = (c, h) => cs0.AddShape(V(...c), identity, new Jolt.BoxShapeSettings(V(...h), 0.01), 0);
      part([0, 0.32, 0], [0.4, 0.03, 0.6]); // tray
      part([0.38, 0.47, 0], [0.02, 0.13, 0.6]); // sides
      part([-0.38, 0.47, 0], [0.02, 0.13, 0.6]);
      part([0, 0.47, 0.58], [0.4, 0.13, 0.02]); // front / back
      part([0, 0.47, -0.58], [0.4, 0.13, 0.02]);
      part([0, 0.15, 0], [0.36, 0.15, 0.5]); // wheels + axles as one low block
      tmpR.Set(at[0], at[1] ?? 0.01, at[2]);
      const q = new Jolt.Quat(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      const cs = new Jolt.BodyCreationSettings(cs0.Create().Get(), tmpR, q, Jolt.EMotionType_Dynamic, LAYER_MOVING);
      cs.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
      cs.mMassPropertiesOverride.mMass = 25;
      cs.mFriction = 0.9; // parked: braked (cartBrake releases it while pushed)
      cs.mLinearDamping = 0.35;
      cs.mAngularDamping = 2.0;
      const body = bodies.CreateBody(cs);
      Jolt.destroy(cs);
      Jolt.destroy(q);
      bodies.AddBody(body.GetID(), Jolt.EActivation_Activate);
      vehicles.set(id, { bodyId: body.GetID(), cart: true });
    },

    // A cart's wheels: free (rolling) while pushed, braked (grippy) when let go.
    cartBrake(id, on) {
      const v = vehicles.get(id);
      if (!v) return;
      bodies.SetFriction(v.bodyId, on ? 0.9 : 0.05);
    },

    // Push a cart (or anything vehicle-like) towards a velocity and a heading.
    vehicleDrive(id, vel, yaw, turnRate = 4) {
      const v = vehicles.get(id);
      if (!v) return;
      const cur = bodies.GetLinearVelocity(v.bodyId);
      tmpV.Set(vel[0], cur.GetY(), vel[2]);
      bodies.SetLinearVelocity(v.bodyId, tmpV);
      const f = bodies.GetRotation(v.bodyId).RotateAxisZ();
      let d = yaw - Math.atan2(f.GetX(), f.GetZ());
      d = Math.atan2(Math.sin(d), Math.cos(d));
      tmpV.Set(0, d * turnRate, 0);
      bodies.SetAngularVelocity(v.bodyId, tmpV);
      bodies.ActivateBody(v.bodyId);
    },

    // Put a vehicle somewhere (upright, at rest), e.g. back where it's parked on a new day.
    placeVehicle(id, at, yaw) {
      const v = vehicles.get(id);
      if (!v) return;
      tmpR.Set(at[0], at[1], at[2]);
      tmpQ.Set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      bodies.SetPositionAndRotation(v.bodyId, tmpR, tmpQ, Jolt.EActivation_Activate);
      tmpV.Set(0, 0, 0);
      bodies.SetLinearVelocity(v.bodyId, tmpV);
      bodies.SetAngularVelocity(v.bodyId, tmpV);
    },

    vehicleInput(id, forward, right, brake, handBrake) {
      const v = vehicles.get(id);
      if (!v) return;
      v.ctl.SetDriverInput(forward, right, brake, handBrake);
      if (forward || right || brake) bodies.ActivateBody(v.bodyId);
    },

    // Rider on: keep it upright (and stand it back up if it lay down). Off: it tips over.
    vehicleRidden(id, on) {
      const v = vehicles.get(id);
      if (!v) return;
      v.ctl.EnableLeanController(on);
      if (on) {
        const q = bodies.GetRotation(v.bodyId);
        const f = q.RotateAxisZ();
        const yaw = Math.atan2(f.GetX(), f.GetZ());
        const p = bodies.GetPosition(v.bodyId);
        tmpR.Set(p.GetX(), Math.max(p.GetY(), 0.71), p.GetZ());
        tmpQ.Set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
        bodies.SetPositionAndRotation(v.bodyId, tmpR, tmpQ, Jolt.EActivation_Activate);
        tmpV.Set(0, 0, 0);
        bodies.SetAngularVelocity(v.bodyId, tmpV);
      }
      bodies.ActivateBody(v.bodyId);
    },

    // Position, orientation (quat), velocity, and each wheel's steer + spin angle.
    vehicleState(id) {
      const v = vehicles.get(id);
      if (!v) return null;
      const p = bodies.GetPosition(v.bodyId);
      const q = bodies.GetRotation(v.bodyId);
      const vel = bodies.GetLinearVelocity(v.bodyId);
      const wheels = v.cart ? [] : [0, 1].map((i) => {
        const w = v.con.GetWheel(i);
        return [w.GetSteerAngle(), w.GetRotationAngle(), w.HasContact() ? 1 : 0];
      });
      return { pos: [p.GetX(), p.GetY(), p.GetZ()], quat: [q.GetX(), q.GetY(), q.GetZ(), q.GetW()], vel: [vel.GetX(), vel.GetY(), vel.GetZ()], wheels };
    },

    vehicleIds() {
      return [...vehicles.keys()];
    },

    isSoft(id) {
      return Boolean(softOf(id));
    },

    removeDynamic(id) {
      const i = dynamics.findIndex((b) => b.id === id);
      if (i < 0) return;
      bodies.RemoveBody(dynamics[i].bodyId);
      bodies.DestroyBody(dynamics[i].bodyId);
      dynamics.splice(i, 1);
    },

    setVelocity(id, v) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return;
      if (b.soft) return softAddVelocity(b, v, true);
      tmpV.Set(v[0], v[1], v[2]);
      bodies.SetLinearVelocity(b.bodyId, tmpV);
      bodies.ActivateBody(b.bodyId);
    },

    setPosition(id, at) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return;
      tmpR.Set(at[0], at[1], at[2]);
      bodies.SetPosition(b.bodyId, tmpR, Jolt.EActivation_Activate);
    },

    dampSpin(id, k) {
      const b = dynamics.find((d) => d.id === id);
      if (!b || b.soft) return;
      const w = bodies.GetAngularVelocity(b.bodyId);
      tmpV.Set(w.GetX() * k, w.GetY() * k, w.GetZ() * k);
      bodies.SetAngularVelocity(b.bodyId, tmpV);
    },

    addImpulse(id, imp) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return;
      if (b.soft) return softAddVelocity(b, imp.map((x) => x / b.mass));
      tmpV.Set(imp[0], imp[1], imp[2]);
      bodies.AddImpulse(b.bodyId, tmpV);
    },

    bodyVelocity(id) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return null;
      if (b.soft) return softVelocity(b);
      const v = bodies.GetLinearVelocity(b.bodyId);
      return [v.GetX(), v.GetY(), v.GetZ()];
    },

    bodyPosition(id) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return null;
      const p = bodies.GetPosition(b.bodyId);
      return [p.GetX(), p.GetY(), p.GetZ()];
    },

    // Movers whose motion is scripted (bus, door, residents for now): kinematic boxes that push
    // dynamic bodies and block the player. Movers absent this tick are parked far below.
    syncKinematics(list, dt) {
      const seen = new Set();
      for (const m of list) {
        seen.add(m.id);
        let k = kinematics.get(m.id);
        if (k && (Math.abs(k.half[0] - m.half[0]) > 1e-3 || Math.abs(k.half[1] - m.half[1]) > 1e-3 || Math.abs(k.half[2] - m.half[2]) > 1e-3)) {
          bodies.RemoveBody(k.bodyId);
          bodies.DestroyBody(k.bodyId);
          k = null;
        }
        if (!k) {
          k = { bodyId: createBody(boxShape(m.half), m.center, null, Jolt.EMotionType_Kinematic, LAYER_MOVING), half: m.half, parked: false };
          kinematics.set(m.id, k);
          continue;
        }
        tmpR.Set(m.center[0], m.center[1], m.center[2]);
        if (k.parked) {
          bodies.SetPosition(k.bodyId, tmpR, Jolt.EActivation_Activate);
          k.parked = false;
        } else {
          bodies.MoveKinematic(k.bodyId, tmpR, identity, dt);
        }
      }
      for (const [id, k] of kinematics) {
        if (seen.has(id) || k.parked) continue;
        tmpR.Set(0, -100, 0);
        bodies.SetPosition(k.bodyId, tmpR, Jolt.EActivation_DontActivate);
        k.parked = true;
      }
    },

    createPlayer(spawn) {
      const cyl = Math.max(0.05, (PLAYER_HEIGHT - 2 * PLAYER_RADIUS) / 2);
      tmpV.Set(0, cyl + PLAYER_RADIUS, 0);
      const shapeSettings = new Jolt.RotatedTranslatedShapeSettings(tmpV, identity, new Jolt.CapsuleShapeSettings(cyl, PLAYER_RADIUS));
      const shape = shapeSettings.Create().Get();
      const cs = new Jolt.CharacterVirtualSettings();
      cs.mShape = shape;
      cs.mMass = 70;
      cs.mMaxStrength = 600; // how hard you can shove loose props
      cs.mMaxSlopeAngle = (50 * Math.PI) / 180;
      cs.mCharacterPadding = 0.02;
      cs.mPenetrationRecoverySpeed = 1;
      cs.mPredictiveContactDistance = 0.1;
      cs.mSupportingVolume = new Jolt.Plane(Jolt.Vec3.prototype.sAxisY(), -PLAYER_RADIUS);
      tmpR.Set(spawn.x, spawn.y ?? 0, spawn.z);
      character = new Jolt.CharacterVirtual(cs, tmpR, identity, system);
      Jolt.destroy(cs);
      updateSettings = new Jolt.ExtendedUpdateSettings();
      updateSettings.mWalkStairsStepUp = new Jolt.Vec3(0, 0.4, 0);
      updateSettings.mStickToFloorStepDown = new Jolt.Vec3(0, -0.5, 0);
      bpFilter = new Jolt.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), LAYER_CHARACTER);
      layerFilter = new Jolt.DefaultObjectLayerFilter(jolt.GetObjectLayerPairFilter(), LAYER_CHARACTER);
      bodyFilter = new Jolt.BodyFilter();
      shapeFilter = new Jolt.ShapeFilter();
      // Your stand-in for soft things (sheets part around you, balloons bounce off you).
      proxy = createBody(boxShape([0.22, 0.85, 0.22]), [spawn.x, (spawn.y ?? 0) + 0.88, spawn.z], null, Jolt.EMotionType_Kinematic, LAYER_PROXY);
    },

    // vx/vz: desired horizontal velocity; jump: upward speed to apply if standing (0 = none).
    movePlayer(vx, vz, jump, dt) {
      character.UpdateGroundVelocity();
      const grounded = character.GetGroundState() === Jolt.EGroundState_OnGround;
      const cur = character.GetLinearVelocity();
      let vy = cur.GetY();
      if (grounded) {
        const g = character.GetGroundVelocity();
        vy = jump > 0 ? jump + g.GetY() : g.GetY();
      } else {
        vy += GRAVITY * dt;
      }
      tmpV.Set(vx, vy, vz);
      character.SetLinearVelocity(tmpV);
      character.ExtendedUpdate(dt, gravity, updateSettings, bpFilter, layerFilter, bodyFilter, shapeFilter, jolt.GetTempAllocator());
      if (proxy) {
        const p = character.GetPosition();
        tmpR.Set(p.GetX(), p.GetY() + 0.88, p.GetZ());
        bodies.MoveKinematic(proxy, tmpR, identity, dt);
      }
    },

    teleportPlayer(x, y, z) {
      tmpR.Set(x, y, z);
      character.SetPosition(tmpR);
      if (proxy) {
        tmpR.Set(x, y + 0.88, z);
        bodies.SetPosition(proxy, tmpR, Jolt.EActivation_Activate);
      }
      tmpV.Set(0, 0, 0);
      character.SetLinearVelocity(tmpV);
    },

    playerState() {
      const p = character.GetPosition();
      const v = character.GetLinearVelocity();
      return {
        x: p.GetX(),
        y: p.GetY(),
        z: p.GetZ(),
        vy: v.GetY(),
        vx: v.GetX(),
        vz: v.GetZ(),
        grounded: character.GetGroundState() === Jolt.EGroundState_OnGround,
      };
    },

    optimize() {
      system.OptimizeBroadPhase();
    },

    step(dt) {
      jolt.Step(dt, 1);
    },

    // [x, y, z, qx, qy, qz, qw] per loose body, in creation order.
    readBodies() {
      const out = new Float32Array(dynamics.length * 7);
      dynamics.forEach((b, i) => {
        const p = bodies.GetPosition(b.bodyId);
        const q = bodies.GetRotation(b.bodyId);
        out.set([p.GetX(), p.GetY(), p.GetZ(), q.GetX(), q.GetY(), q.GetZ(), q.GetW()], i * 7);
      });
      return out;
    },

    bodyIds() {
      return dynamics.map((b) => b.id);
    },

    pushPlayerAway(x, z, strength) {
      void x;
      void z;
      void strength;
    },
  };
  void tmpQ;
  return api;
}
