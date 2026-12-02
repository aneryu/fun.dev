// Jolt Physics adapter for the town simulation (single-threaded WebAssembly build, vendored in
// site/vendor/jolt/). Everything is created in a fixed order and stepped at a fixed rate so the
// same day replays identically.

const LAYER_STATIC = 0;
const LAYER_MOVING = 1;
export const LAYER_RAGDOLL = 2; // body parts: hit scenery, props and you, not each other's limbs
const NUM_LAYERS = 3;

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
  const bpStatic = new Jolt.BroadPhaseLayer(0);
  const bpMoving = new Jolt.BroadPhaseLayer(1);
  const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(NUM_LAYERS, 2);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_STATIC, bpStatic);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, bpMoving);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_RAGDOLL, bpMoving);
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

  const dynamics = []; // { id, bodyId } in creation order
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

    addGround() {
      createBody(boxShape([200, 0.5, 200]), [0, -0.5, 0], null, Jolt.EMotionType_Static, LAYER_STATIC);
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
      const bodyId = createBody(boxShape(half), center, null, Jolt.EMotionType_Dynamic, LAYER_MOVING, (cs) => {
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
      if (!b) return;
      const w = bodies.GetAngularVelocity(b.bodyId);
      tmpV.Set(w.GetX() * k, w.GetY() * k, w.GetZ() * k);
      bodies.SetAngularVelocity(b.bodyId, tmpV);
    },

    addImpulse(id, imp) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return;
      tmpV.Set(imp[0], imp[1], imp[2]);
      bodies.AddImpulse(b.bodyId, tmpV);
    },

    bodyVelocity(id) {
      const b = dynamics.find((d) => d.id === id);
      if (!b) return null;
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
      bpFilter = new Jolt.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), LAYER_MOVING);
      layerFilter = new Jolt.DefaultObjectLayerFilter(jolt.GetObjectLayerPairFilter(), LAYER_MOVING);
      bodyFilter = new Jolt.BodyFilter();
      shapeFilter = new Jolt.ShapeFilter();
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
    },

    teleportPlayer(x, y, z) {
      tmpR.Set(x, y, z);
      character.SetPosition(tmpR);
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
