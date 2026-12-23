// three.js scene for the K1 viewer: Booster's meshes assembled from the URDF,
// leg IK, motions, and click-to-inspect close-ups.
import { PARTS, ORDER, SIDE_WORD } from './k1-parts'

const BG = 0x151515
const ANK = 0.038
const FOOT_Y = 0.096
const TOE = 0.119
const STAND_Z = 0.535
const WALK_Z = 0.515
const STEP_T = 0.6
const STRIDE = 0.07
const LIFT = 0.045
const SPEED = (2 * STRIDE) / STEP_T
const KICK_T = 2.8
const BALL_R = 0.075
const BALL_Z = 0.25
const SPIN_SPEED = 0.09 // rad/s, about 70 s per turn

// Kinematic tree from K1_22dof.urdf (metres, z up, x forward, y left):
// name, parent, mesh, origin, axis, limits, effort (N·m), velocity (rad/s), label
function buildUrdf() {
  const urdf = [
    [
      'headYaw',
      'trunk',
      'Head_1',
      [0.0056, 0, 0.2149],
      'z',
      [-1.012, 1.012],
      6,
      7.85,
      'Head yaw',
    ],
    [
      'headPitch',
      'headYaw',
      'Head_2',
      [0, 0, 0.033],
      'y',
      [-0.314, 0.794],
      6,
      7.85,
      'Head pitch',
    ],
  ]
  for (const [S, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const side = SIDE_WORD[S]
    urdf.push(
      [
        S + 'ShP',
        'trunk',
        side + '_Arm_1',
        [0, s * 0.077, 0.1845],
        'y',
        [-2.932, 1.196],
        14,
        33.51,
        'Shoulder pitch',
      ],
      [
        S + 'ShR',
        S + 'ShP',
        side + '_Arm_2',
        [0.0025, s * 0.068, -0.0135],
        'x',
        s > 0 ? [-1.642, 1.629] : [-1.629, 1.642],
        14,
        33.51,
        'Shoulder roll',
      ],
      [
        S + 'ElP',
        S + 'ShR',
        side + '_Arm_3',
        [0, s * 0.044428, 0],
        'y',
        [-1.885, 1.885],
        14,
        33.51,
        'Elbow pitch',
      ],
      [
        S + 'ElY',
        S + 'ElP',
        side + '_Arm_4',
        [0, s * 0.1215, 0],
        'z',
        s > 0 ? [-2.242, 0.816] : [-0.816, 2.242],
        14,
        33.51,
        'Elbow yaw',
      ],
      [
        S + 'HipP',
        'trunk',
        side + '_Hip_Pitch',
        [0, s * 0.096, -0.077],
        'y',
        [-2.958, 2.226],
        68,
        14.66,
        'Hip pitch',
      ],
      [
        S + 'HipR',
        S + 'HipP',
        side + '_Hip_Roll',
        [0, 0, -0.026],
        'x',
        s > 0 ? [-0.375, 1.536] : [-1.536, 0.375],
        43,
        12.57,
        'Hip roll',
      ],
      [
        S + 'HipY',
        S + 'HipR',
        side + '_Hip_Yaw',
        [0.012, 0, -0.0485],
        'z',
        [-1.012, 1.012],
        38.3,
        17.59,
        'Hip yaw',
      ],
      [
        S + 'Knee',
        S + 'HipY',
        side + '_Shank',
        [-0.014, 0, -0.117],
        'y',
        [0, 2.321],
        112,
        12.57,
        'Knee pitch',
      ],
      [
        S + 'AnkP',
        S + 'Knee',
        side + '_Ankle_Cross',
        [0.00019706, s * 0.0002, -0.24519],
        'y',
        [-0.87, 0.345],
        38.3,
        17.59,
        'Ankle pitch',
      ],
      [
        S + 'AnkR',
        S + 'AnkP',
        side + '_Foot',
        [0, 0, 0],
        'x',
        [-0.345, 0.345],
        38.3,
        17.59,
        'Ankle roll',
      ]
    )
  }
  return urdf
}

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const seg = (u, a, b) => ease((u - a) / (b - a))
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const deg = (v) => Math.round((v * 180) / Math.PI)

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.setAttribute('data-k1', cls)
  if (text != null) e.textContent = text
  return e
}

export function createK1Scene(THREE, root, meshUrl) {
  const $ = (name) => root.querySelector(`[data-k1="${name}"]`)
  const $$ = (sel) => [...root.querySelectorAll(sel)]
  const canvas = $('canvas')
  const viewer = $('viewer')
  const loading = $('loading')
  const hint = $('hint')
  const panel = $('panel')
  const pbody = $('pbody')
  const coBox = $('callouts')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const cleanups = []
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts)
    cleanups.push(() => target.removeEventListener(type, fn, opts))
  }
  let alive = true

  THREE.ColorManagement.legacyMode = false
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(BG)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputEncoding = THREE.sRGBEncoding
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(BG, 2.6, 5.6)
  const camera = new THREE.PerspectiveCamera(35, 1, 0.02, 50)

  scene.add(new THREE.HemisphereLight(0xf2f4f8, 0x2a2a2a, 0.75))
  const sun = new THREE.DirectionalLight(0xffffff, 1.5)
  sun.position.set(1.4, 3, 2.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -2.6,
    right: 2.6,
    top: 2.6,
    bottom: -2.6,
    near: 0.5,
    far: 9,
  })
  sun.shadow.bias = -0.0004
  scene.add(sun)
  const rim = new THREE.DirectionalLight(0xfff1dc, 0.8)
  rim.position.set(-2.2, 1.8, -2.4)
  scene.add(rim)
  const fill = new THREE.DirectionalLight(0xffffff, 0.4)
  fill.position.set(-2, 1, 2)
  scene.add(fill)

  // Pitch
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 80),
    new THREE.MeshStandardMaterial({ color: 0x163a21, roughness: 1 })
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xb9c9bd })
  for (const [geo, y] of [
    [new THREE.RingGeometry(0.75, 0.78, 96), 0.002],
    [new THREE.PlaneGeometry(5.2, 0.03), 0.002],
    [new THREE.CircleGeometry(0.03, 24), 0.003],
  ]) {
    const m = new THREE.Mesh(geo, lineMat)
    m.rotation.x = -Math.PI / 2
    m.position.y = y
    scene.add(m)
  }

  // Materials matched to the real robot
  // Palette indexed by the material groups in meshes.json:
  // 0 black body, 1 pearl torso shell, 2 head shell, 3 face (matte charcoal, as photographed),
  // 4 orange ankle cross, 5 camera bezel, 6 camera lens glass, 7 bronze ear cap
  const std = (o) => new THREE.MeshStandardMaterial(o)
  const BODY = { color: 0x1b1d21, roughness: 0.45, metalness: 0.2 }
  const HEAD = { color: 0x232528, roughness: 0.62, metalness: 0.08 }
  const PALETTE = [
    std(BODY),
    std({ color: 0xe2e4e8, roughness: 0.3, metalness: 0.3 }),
    std(HEAD),
    std(HEAD),
    std({ color: 0xf07a1a, roughness: 0.4, metalness: 0.1 }),
    std({ color: 0x3a3d42, roughness: 0.25, metalness: 0.35 }),
    new THREE.MeshPhysicalMaterial({
      color: 0x040506,
      roughness: 0.2,
      metalness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.15,
    }),
    std({ color: 0x7a6248, roughness: 0.55, metalness: 0.25 }),
  ]
  // A small studio reflection map, used only by the camera lenses and rings so they glint
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x101114)
  const envPanel = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  })
  for (const [x, y, z, w, h] of [
    [0, 4, 2, 6, 2],
    [4, 1, 3, 2, 3],
    [-4, 2, 1, 2, 2],
    [0, -3, 4, 8, 0.6],
  ]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), envPanel)
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    envScene.add(m)
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envMap = pmrem.fromScene(envScene, 0.02).texture
  envScene.traverse((o) => o.geometry && o.geometry.dispose())
  envPanel.dispose()
  pmrem.dispose()
  PALETTE[6].envMap = envMap
  PALETTE[6].envMapIntensity = 1.6
  PALETTE[5].envMap = envMap
  PALETTE[5].envMapIntensity = 0.8

  // Centre of each camera: a small reflective lens element with a dark pupil,
  // filling the hole Booster's mesh leaves in the middle of the lens
  const lensElement = new THREE.MeshStandardMaterial({
    color: 0x3b3e43,
    roughness: 0.25,
    metalness: 0.5,
    envMap,
    envMapIntensity: 1.2,
  })

  const pupil = new THREE.MeshPhysicalMaterial({
    color: 0x020203,
    roughness: 0.05,
    clearcoat: 1,
    envMap,
    envMapIntensity: 1.2,
  })
  const lensRing = new THREE.RingGeometry(0.0017, 0.0056, 48)
  const lensDot = new THREE.CircleGeometry(0.0017, 32)
  const ghost = new THREE.MeshStandardMaterial({
    color: 0xc8c8c8,
    roughness: 0.6,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  })
  const ghostHi = ghost.clone()
  ghostHi.opacity = 0.3
  const xray = new THREE.MeshStandardMaterial({
    color: 0x3a3f47,
    roughness: 0.4,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
  const metal = new THREE.MeshStandardMaterial({
    color: 0xc3c9d1,
    roughness: 0.25,
    metalness: 0.85,
  })
  const motorMat = new THREE.MeshStandardMaterial({
    color: 0xf9a50d,
    emissive: 0x6b4300,
    roughness: 0.4,
  })
  const accMat = new THREE.MeshBasicMaterial({
    color: 0xf9a50d,
    depthTest: false,
    transparent: true,
    opacity: 0.8,
  })

  // Scene graph: robot (path, +z forward) > wrapper > base (urdf frame on the ground) > trunk
  const URDF = buildUrdf()
  const AX = {
    x: new THREE.Vector3(1, 0, 0),
    y: new THREE.Vector3(0, 1, 0),
    z: new THREE.Vector3(0, 0, 1),
  }
  const robot = new THREE.Group()
  scene.add(robot)
  const wrapper = new THREE.Group()
  wrapper.rotation.y = -Math.PI / 2
  robot.add(wrapper)
  const base = new THREE.Group()
  base.rotation.x = -Math.PI / 2
  wrapper.add(base)
  const trunk = new THREE.Group()
  base.add(trunk)
  const G = { trunk }
  const J = {}
  const markers = {}
  const torus = new THREE.TorusGeometry(0.026, 0.0035, 8, 32)
  for (const [name, parent, , xyz, axis, lim, eff, vel, label] of URDF) {
    const g = new THREE.Group()
    g.position.set(...xyz)
    G[parent].add(g)
    G[name] = g
    J[name] = { g, axis, lim, eff, vel, label }
    const m = new THREE.Mesh(torus, accMat)
    if (axis === 'x') m.rotation.y = Math.PI / 2
    if (axis === 'y') m.rotation.x = Math.PI / 2
    m.renderOrder = 10
    m.visible = false
    g.add(m)
    markers[name] = m
  }

  for (const ey of [0.0369, -0.0369]) {
    for (const [geo, mat, x] of [
      [lensRing, lensElement, 0.0601],
      [lensDot, pupil, 0.06015],
    ]) {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(x, ey, 0.0916)
      m.rotation.y = Math.PI / 2
      G.headPitch.add(m)
    }
  }

  const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]))
  const fileToPart = {}
  PARTS.forEach((p) => p.files.forEach((f) => (fileToPart[f] = p.id)))

  // Meshes: quantised positions and indices, base64 encoded, in one JSON file
  const meshList = [['Trunk', 'trunk'], ...URDF.map((u) => [u[2], u[0]])]
  const meshes = []
  const bytes = (b64) =>
    Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer
  const CREASE = Math.cos((35 * Math.PI) / 180)
  function buildGeo(d) {
    const q = new Uint16Array(bytes(d.v))
    const f = new Uint16Array(bytes(d.f))
    const nv = q.length / 3
    const nf = f.length / 3
    const vp = new Float32Array(q.length)
    for (let i = 0; i < q.length; i++) vp[i] = d.min[i % 3] + q[i] * d.s[i % 3]

    // Face normals (unit) and area weights
    const fn = new Float32Array(nf * 3)
    const fa = new Float32Array(nf)
    for (let i = 0; i < nf; i++) {
      const a = f[3 * i] * 3
      const b = f[3 * i + 1] * 3
      const c = f[3 * i + 2] * 3
      const ux = vp[b] - vp[a]
      const uy = vp[b + 1] - vp[a + 1]
      const uz = vp[b + 2] - vp[a + 2]
      const wx = vp[c] - vp[a]
      const wy = vp[c + 1] - vp[a + 1]
      const wz = vp[c + 2] - vp[a + 2]
      const nx = uy * wz - uz * wy
      const ny = uz * wx - ux * wz
      const nz = ux * wy - uy * wx
      const len = Math.hypot(nx, ny, nz) || 1
      fn[3 * i] = nx / len
      fn[3 * i + 1] = ny / len
      fn[3 * i + 2] = nz / len
      fa[i] = len
    }

    // Faces around each vertex
    const start = new Uint32Array(nv + 1)
    for (let i = 0; i < f.length; i++) start[f[i] + 1]++
    for (let v = 0; v < nv; v++) start[v + 1] += start[v]
    const fill = start.slice(0, nv)
    const around = new Uint32Array(f.length)
    for (let i = 0; i < f.length; i++) around[fill[f[i]]++] = (i / 3) | 0

    // Smooth across shallow edges, keep sharp ones crisp
    const pos = new Float32Array(nf * 9)
    const nor = new Float32Array(nf * 9)
    for (let i = 0; i < nf; i++) {
      const ix = fn[3 * i]
      const iy = fn[3 * i + 1]
      const iz = fn[3 * i + 2]
      for (let k = 0; k < 3; k++) {
        const v = f[3 * i + k]
        const o = 9 * i + 3 * k
        pos[o] = vp[3 * v]
        pos[o + 1] = vp[3 * v + 1]
        pos[o + 2] = vp[3 * v + 2]
        let sx = 0
        let sy = 0
        let sz = 0
        for (let t = start[v]; t < start[v + 1]; t++) {
          const j = around[t]
          const jx = fn[3 * j]
          const jy = fn[3 * j + 1]
          const jz = fn[3 * j + 2]
          if (ix * jx + iy * jy + iz * jz < CREASE) continue
          sx += jx * fa[j]
          sy += jy * fa[j]
          sz += jz * fa[j]
        }
        const l = Math.hypot(sx, sy, sz) || 1
        nor[o] = sx / l
        nor[o + 1] = sy / l
        nor[o + 2] = sz / l
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    for (const [first, count, mat] of d.g) g.addGroup(first, count, mat)
    g.computeBoundingBox()
    return g
  }
  async function loadMeshes() {
    const res = await fetch(meshUrl)
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${meshUrl}`)
    const total = +res.headers.get('Content-Length') || 0
    const reader = res.body.getReader()
    const chunks = []
    let got = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done || !alive) break
      chunks.push(value)
      got += value.length
      loading.textContent = total
        ? `Loading robot ${Math.round((100 * got) / total)}%…`
        : `Loading robot ${(got / 1e6).toFixed(1)} MB…`
    }
    if (!alive) return
    const text = await new Blob(chunks).text()
    if (!text.trimStart().startsWith('{')) {
      throw new Error(`${meshUrl} returned a web page, not the model file`)
    }
    const data = JSON.parse(text)
    // Gatsby's dev server answers a missing .json file with {} instead of a 404
    if (!Object.keys(data).length) {
      throw new Error(
        `${meshUrl} was not found; it belongs at static${meshUrl} in the repo`
      )
    }
    for (const [file, parent] of meshList) {
      if (!data[file])
        throw new Error(`the model file has no part named ${file}`)
      const geo = buildGeo(data[file])
      const own = PALETTE.map((mat) => mat.clone())
      const m = new THREE.Mesh(geo, own)
      m.castShadow = m.receiveShadow = true
      m.userData = { part: fileToPart[file], own, file }
      G[parent].add(m)
      meshes.push(m)
    }
    loading.hidden = true
    paint()
  }
  let loadError = null
  loading.hidden = false
  loading.textContent = 'Loading robot…'
  loadMeshes().catch((err) => {
    if (!alive) return
    loadError = String((err && err.message) || err)
    loading.hidden = false
    loading.textContent = `The robot model could not load (${loadError}).`
    console.error(
      'K1 viewer: could not load the robot model from',
      meshUrl,
      err
    )
  })

  // Parallel ankle linkage (from K1_22dof_parallel.xml), drawn in the shin and foot close-ups
  const UPY = new THREE.Vector3(0, 1, 0)
  const rodGeo = (len, r) =>
    new THREE.CylinderGeometry(r, r, len, 14).translate(0, len / 2, 0)
  const linkage = {}
  for (const [S, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const grp = new THREE.Group()
    grp.visible = false
    G[S + 'Knee'].add(grp)
    const drives = [
      {
        P: [-0.00148194, s * 0.0242, -0.081637428],
        c: [0.0408490153, -0.00351538739],
        L: Math.hypot(0.0681700153, 0.142537185),
      },
      {
        P: [-0.00967794, -s * 0.0238, -0.140057167],
        c: [0.032999524, -0.0243316957],
        L: Math.hypot(0.052124524, 0.0633011373),
      },
    ].map((d) => {
      d.anchor = new THREE.Vector3(-0.029, Math.sign(d.P[1]) * 0.024, 0.0175)
      d.rc = Math.hypot(d.c[0], d.c[1])
      d.psi0 = Math.atan2(d.c[1], d.c[0])
      d.g = new THREE.Group()
      d.g.position.set(...d.P)
      grp.add(d.g)
      d.g.add(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, 0.03, 24),
          motorMat
        )
      )
      const crank = new THREE.Mesh(rodGeo(d.rc, 0.006), metal)
      crank.quaternion.setFromUnitVectors(
        UPY,
        new THREE.Vector3(d.c[0], 0, d.c[1]).normalize()
      )
      d.g.add(crank)
      d.rod = new THREE.Mesh(rodGeo(d.L, 0.004), metal)
      grp.add(d.rod)
      d.ball = new THREE.Mesh(new THREE.SphereGeometry(0.006, 16, 10), metal)
      grp.add(d.ball)
      return d
    })
    linkage[S] = { grp, drives }
  }
  const vA = new THREE.Vector3()
  const vS = new THREE.Vector3()
  function updateLinkage(S) {
    const { grp, drives } = linkage[S]
    if (!grp.visible) return
    for (const d of drives) {
      // Solve each crank angle so its rod reaches the heel anchor
      vA.copy(d.anchor)
      G[S + 'AnkR'].localToWorld(vA)
      G[S + 'Knee'].worldToLocal(vA)
      const Dx = vA.x - d.P[0]
      const Dy = vA.y - d.P[1]
      const Dz = vA.z - d.P[2]
      const rho = Math.sqrt(Math.max(1e-8, d.L * d.L - Dy * Dy))
      const dd = Math.hypot(Dx, Dz)
      const beta = Math.atan2(Dz, Dx)
      const ca = Math.max(
        -1,
        Math.min(1, (d.rc * d.rc + dd * dd - rho * rho) / (2 * d.rc * dd))
      )
      const al = Math.acos(ca)
      const th = [beta + al, beta - al].map((psi) => angDiff(d.psi0, psi))
      const t = Math.abs(th[0]) < Math.abs(th[1]) ? th[0] : th[1]
      d.g.rotation.set(0, t, 0)
      vS.set(
        d.c[0] * Math.cos(t) + d.c[1] * Math.sin(t),
        0,
        -d.c[0] * Math.sin(t) + d.c[1] * Math.cos(t)
      ).add(d.g.position)
      d.rod.position.copy(vS)
      d.rod.quaternion.setFromUnitVectors(UPY, vA.clone().sub(vS).normalize())
      d.ball.position.copy(vA)
    }
  }

  // Leg kinematics and numerical IK (damped least squares, position + orientation)
  const LEGS = {
    L: URDF.filter((u) => u[0][0] === 'L' && /Hip|Knee|Ank/.test(u[0])),
    R: URDF.filter((u) => u[0][0] === 'R' && /Hip|Knee|Ank/.test(u[0])),
  }
  const mT = new THREE.Matrix4()
  const mR = new THREE.Matrix4()
  function fk(chain, q, out) {
    out.identity()
    for (let i = 0; i < 6; i++) {
      const t = chain[i][3]
      const a = chain[i][4]
      out.multiply(mT.makeTranslation(t[0], t[1], t[2]))
      out.multiply(
        a === 'x'
          ? mR.makeRotationX(q[i])
          : a === 'y'
          ? mR.makeRotationY(q[i])
          : mR.makeRotationZ(q[i])
      )
    }
    return out
  }
  const M0 = new THREE.Matrix4()
  const M1 = new THREE.Matrix4()
  function err(M, T, e) {
    const a = M.elements
    const b = T.elements
    e[0] = b[12] - a[12]
    e[1] = b[13] - a[13]
    e[2] = b[14] - a[14]
    const m = (i, j) => b[i] * a[j] + b[i + 4] * a[j + 4] + b[i + 8] * a[j + 8]
    e[3] = 0.15 * (m(2, 1) - m(1, 2))
    e[4] = 0.15 * (m(0, 2) - m(2, 0))
    e[5] = 0.15 * (m(1, 0) - m(0, 1))
    return e
  }
  const e0 = new Float64Array(6)
  const e1 = new Float64Array(6)
  const Jm = [...Array(6)].map(() => new Float64Array(6))
  function solve6(A, y) {
    const n = 6
    const M = A.map((row, i) => [...row, y[i]])
    for (let c = 0; c < n; c++) {
      let p = c
      for (let r = c + 1; r < n; r++)
        if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
      ;[M[c], M[p]] = [M[p], M[c]]
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c]
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
      }
    }
    const x = new Array(n).fill(0)
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n]
      for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
      x[r] = s / M[r][r]
    }
    return x
  }
  function ik(chain, q, T) {
    for (let it = 0; it < 12; it++) {
      err(fk(chain, q, M0), T, e0)
      if (Math.hypot(...e0) < 2e-6) break
      for (let j = 0; j < 6; j++) {
        const h = 1e-5
        const keep = q[j]
        q[j] += h
        err(fk(chain, q, M1), T, e1)
        q[j] = keep
        for (let i = 0; i < 6; i++) Jm[i][j] = (e0[i] - e1[i]) / h
      }
      const A = [...Array(6)].map((_, i) =>
        [...Array(6)].map((_, k) => {
          let s = 0
          for (let j = 0; j < 6; j++) s += Jm[i][j] * Jm[k][j]
          return s + (i === k ? 1e-5 : 0)
        })
      )
      const y = solve6(A, e0)
      for (let j = 0; j < 6; j++) {
        let d = 0
        for (let i = 0; i < 6; i++) d += Jm[i][j] * y[i]
        const lim = chain[j][5]
        q[j] = Math.min(lim[1], Math.max(lim[0], q[j] + d))
      }
    }
    return q
  }
  const qLeg = { L: [-0.3, 0, 0, 0.6, -0.3, 0], R: [-0.3, 0, 0, 0.6, -0.3, 0] }
  const Tt = new THREE.Matrix4()
  const Tf = new THREE.Matrix4()
  const Tinv = new THREE.Matrix4()
  function legs(o, feet) {
    Tt.makeRotationY(o.lean)
    Tt.setPosition(o.tx, o.ty, o.tz)
    Tinv.copy(Tt).invert()
    for (const S of ['L', 'R']) {
      Tf.makeTranslation(...feet[S])
      Tf.premultiply(Tinv)
      let q = ik(LEGS[S], qLeg[S], Tf)
      if (!q.every(Number.isFinite)) {
        qLeg[S] = [-0.3, 0, 0, 0.6, -0.3, 0]
        q = ik(LEGS[S], qLeg[S], Tf)
      }
      LEGS[S].forEach((u, i) => (o[u[0]] = q[i]))
    }
  }

  function arms(o, lp = 0, rp = 0) {
    o.LShP = lp
    o.RShP = rp
    o.LShR = -1.38
    o.RShR = 1.38
    o.LElP = 0
    o.RElP = 0
    o.LElY = -0.32
    o.RElY = 0.32
  }
  let focus = null
  const poses = {
    stand(t, o) {
      const b = reduce ? 0 : 0.003 * Math.sin(t * 1.6)
      o.tx = 0
      o.ty = 0
      o.tz = STAND_Z + b
      o.lean = 0.02
      legs(o, { L: [0, FOOT_Y, ANK], R: [0, -FOOT_Y, ANK] })
      arms(o)
      o.headYaw = reduce || focus ? 0 : 0.4 * Math.sin(t * 0.5)
      o.headPitch = 0.15
    },
    walk(t, o) {
      const ph = (t / STEP_T) % 2
      const sway = 0.024 * Math.sin(Math.PI * ph)
      o.tx = 0.01
      o.ty = sway
      o.tz = WALK_Z + 0.006 * Math.cos(2 * Math.PI * ph)
      o.lean = 0.06
      const feet = {}
      let xl = 0
      let xr = 0
      for (const [S, off, s] of [
        ['L', 0, 1],
        ['R', 1, -1],
      ]) {
        const p = (ph - off + 2) % 2
        let x
        let z = 0
        if (p < 1) {
          x = STRIDE * (1 - 2 * p)
        } else {
          const sw = p - 1
          const e = sw - Math.sin(2 * Math.PI * sw) / (2 * Math.PI)
          x = STRIDE * (2 * e - 1)
          z = LIFT * Math.sin(Math.PI * sw)
        }
        feet[S] = [x, s * FOOT_Y, ANK + z]
        if (s > 0) xl = x
        else xr = x
      }
      legs(o, feet)
      arms(o, 3.5 * xl, 3.5 * xr)
      o.headYaw = 0
      o.headPitch = 0.3
    },
    wave(t, o) {
      poses.stand(t, o)
      o.RShP = -0.15
      o.RShR = -0.25
      o.RElP = -1.5708
      o.RElY = 1.25 + 0.4 * Math.sin(t * 6.5)
      o.headYaw = -0.25
      o.headPitch = 0.0
    },
    kick(t, o) {
      const u = (t % KICK_T) / KICK_T
      const w = seg(u, 0.02, 0.2) - seg(u, 0.76, 0.95)
      o.tx = 0
      o.ty = 0.05 * w
      o.tz = STAND_Z - 0.015 * w
      let fx = 0
      let fz = 0
      if (u >= 0.22 && u < 0.42) {
        const e = seg(u, 0.22, 0.42)
        fx = -0.1 * e
        fz = 0.06 * e
      } else if (u >= 0.42 && u < 0.52) {
        const e = (u - 0.42) / 0.1
        const q = e * e * (2 - e)
        fx = -0.1 + 0.3 * q
        fz = 0.06 - 0.025 * q
      } else if (u >= 0.52 && u < 0.74) {
        const e = seg(u, 0.52, 0.74)
        fx = 0.2 * (1 - e)
        fz = 0.035 * (1 - e) + 0.02 * Math.sin(Math.PI * e)
      }
      const swing = fx / 0.2
      o.lean = 0.02 - 0.08 * Math.max(0, swing)
      legs(o, { L: [0, FOOT_Y, ANK], R: [fx, -FOOT_Y, ANK + fz] })
      arms(o, 0.6 * swing, -0.5 * swing)
      o.LShR = -1.38 + 0.5 * w
      o.RShR = 1.38 - 0.25 * w
      o.headYaw = -0.1
      o.headPitch = 0.5
      o.toe = fx + TOE
      o.u = u
    },
  }

  const keys = [...Object.keys(J), 'tx', 'ty', 'tz', 'lean']
  const zero = () => {
    const o = {}
    keys.forEach((k) => (o[k] = 0))
    return o
  }
  let mode = 'stand'
  let modeT = 0
  let blend = 1
  let from = zero()
  const cur = zero()
  for (let i = 0; i < 4; i++) {
    const o = zero()
    poses.stand(0, o)
    keys.forEach((k) => (cur[k] = o[k]))
  }
  let kickState = { spawned: false, hit: false, cycle: -1 }
  const poseBtns = $$('[data-pose]')
  function setMode(m) {
    poseBtns.forEach((x) =>
      x.setAttribute('aria-pressed', x.dataset.pose === m)
    )
    if (m === mode) return
    from = { ...cur }
    mode = m
    modeT = 0
    blend = 0
    kickState = { spawned: false, hit: false, cycle: -1 }
  }

  // Walking path: orbit the centre circle
  const path = { x: 0, z: 0, h: 0, R: 0.85 }
  function steer(dt, w) {
    const d = Math.hypot(path.x, path.z)
    let want = path.h
    if (d > 0.02) {
      const tx = path.z / d
      const tz = -path.x / d
      const e = d - path.R
      want = Math.atan2(
        tx - (1.8 * e * path.x) / d,
        tz - (1.8 * e * path.z) / d
      )
    }
    path.h +=
      Math.max(-0.9, Math.min(0.9, angDiff(want, path.h) * 1.5)) * dt * w
    path.x += Math.sin(path.h) * SPEED * dt * w
    path.z += Math.cos(path.h) * SPEED * dt * w
  }

  // Ball
  const ball = new THREE.Mesh(
    new THREE.IcosahedronGeometry(BALL_R, 1),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      flatShading: true,
    })
  )
  ball.castShadow = true
  ball.position.set(0.5, BALL_R, 0.6)
  scene.add(ball)
  const ballVel = new THREE.Vector3()
  const tmp = new THREE.Vector3()
  const upV = new THREE.Vector3(0, 1, 0)
  const rollAxis = new THREE.Vector3()
  function kickBall(o) {
    const cycle = Math.floor(modeT / KICK_T)
    if (cycle !== kickState.cycle)
      kickState = { spawned: false, hit: false, cycle }
    if (!kickState.spawned && o.u < 0.15) {
      tmp.set(-FOOT_Y, BALL_R, BALL_Z)
      robot.localToWorld(tmp)
      ball.position.copy(tmp)
      ballVel.set(0, 0, 0)
      ball.scale.setScalar(0.01)
      kickState.spawned = true
    }
    if (
      kickState.spawned &&
      !kickState.hit &&
      o.u > 0.42 &&
      o.u < 0.55 &&
      o.toe >= BALL_Z - BALL_R
    ) {
      tmp.set(0.12, 0, 1).normalize().applyAxisAngle(upV, path.h)
      ballVel.copy(tmp).multiplyScalar(1.9)
      kickState.hit = true
    }
  }
  function rollBall(dt) {
    if (ball.scale.x < 1)
      ball.scale.setScalar(Math.min(1, ball.scale.x + dt * 4))
    const sp = ballVel.length()
    if (sp < 0.001) return
    ball.position.addScaledVector(ballVel, dt)
    rollAxis.crossVectors(upV, ballVel).normalize()
    ball.rotateOnWorldAxis(rollAxis, (sp * dt) / BALL_R)
    ballVel.multiplyScalar(Math.max(0, sp - 0.9 * dt) / sp)
  }

  // Camera orbit with fly-to for part close-ups
  const target = new THREE.Vector3(0, 0.47, 0)
  const focusPt = new THREE.Vector3()
  const home = { th: 0.55, ph: 1.28, r: 2.4 }
  let th = home.th
  let phi = home.ph
  let r = home.r
  let rT = r
  let thT = null
  let phT = null
  let spin = !reduce
  let dragging = false
  let lx = 0
  let ly = 0
  let downX = 0
  let downY = 0
  let downT = 0
  let offX = 0
  let offY = 0
  let W = 1
  let H = 1
  const narrow = () => W < 640
  function place() {
    camera.position.set(
      target.x + r * Math.sin(phi) * Math.sin(th),
      target.y + r * Math.cos(phi),
      target.z + r * Math.sin(phi) * Math.cos(th)
    )
    camera.lookAt(target)
  }

  // Hover, selection and painting
  let hover = null
  function paint() {
    for (const m of meshes) {
      const p = m.userData.part
      if (focus && p !== focus) {
        m.material = p === hover ? ghostHi : ghost
        m.castShadow = false
      } else if (focus && PART[focus].xray === m.userData.file) {
        m.material = xray
        m.castShadow = false
      } else {
        m.material = m.userData.own
        m.castShadow = true
        for (const mat of m.material)
          mat.emissive.setHex(!focus && p === hover ? 0x3d2a05 : 0x000000)
      }
    }
  }
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  function pick(e) {
    const b = canvas.getBoundingClientRect()
    ndc.set(
      ((e.clientX - b.left) / b.width) * 2 - 1,
      -((e.clientY - b.top) / b.height) * 2 + 1
    )
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(meshes, false)[0]
    return hit ? hit.object.userData.part : null
  }

  // Detail panel
  const chipBtns = $$('[data-part]')
  const spinBtn = $('spin')
  const jBtn = $('joints')
  let jointsOn = false
  let callouts = []
  let nowCells = []
  function openPart(id) {
    const p = PART[id]
    if (!p) return
    focus = id
    setMode('stand')
    spin = false
    spinBtn.setAttribute('aria-pressed', false)
    thT = path.h + p.view.dth
    phT = p.view.ph
    rT = p.view.r * (narrow() ? 1.25 : 1)
    $('pside').textContent = p.side ? SIDE_WORD[p.side] + ' side' : 'K1'
    $('ptitle').textContent = p.name

    pbody.replaceChildren()
    pbody.append(el('div', 'lede', p.lede))
    const meta = el('div', 'meta')
    meta.append(el('span', null, `Mass ${p.mass} (from the URDF)`))
    meta.append(
      el(
        'span',
        null,
        p.joints.length
          ? `${p.joints.length} joint${p.joints.length > 1 ? 's' : ''}`
          : 'Root link, no joints'
      )
    )
    pbody.append(meta)
    pbody.append(el('div', 'h', 'What’s inside'))
    const list = el('div', 'list')
    p.inside.forEach((t) => list.append(el('div', 'li', t)))
    pbody.append(list)
    nowCells = []
    if (p.joints.length) {
      pbody.append(el('div', 'h', 'Joints'))
      const grid = el('div', 'jgrid')
      ;['Joint', 'Range', 'N·m', 'rad/s', 'Now'].forEach((t) =>
        grid.append(el('span', 'jh', t))
      )
      for (const n of p.joints) {
        const j = J[n]
        grid.append(el('span', 'jn', j.label))
        grid.append(el('span', 'jv', `${deg(j.lim[0])} to ${deg(j.lim[1])}°`))
        grid.append(el('span', 'jv', String(j.eff)))
        grid.append(el('span', 'jv', String(j.vel)))
        const now = el('span', 'now', '0°')
        now.dataset.j = n
        grid.append(now)
        nowCells.push(now)
      }
      pbody.append(grid)
    }
    if (p.note) pbody.append(el('div', 'note', p.note))

    clearCallouts()
    callouts = (p.callouts || []).map((c) => {
      const a = new THREE.Object3D()
      a.position.set(...c.p)
      G[c.link].add(a)
      const box = el('div', 'co')
      box.append(el('i'), el('b', null, c.label))
      coBox.append(box)
      return { a, el: box }
    })
    for (const n in markers) markers[n].visible = p.joints.includes(n)
    for (const S of ['L', 'R'])
      linkage[S].grp.visible = !!p.linkage && p.side === S
    panel.hidden = false
    viewer.setAttribute('data-open', '')
    chipBtns.forEach((b) =>
      b.setAttribute('aria-pressed', b.dataset.part === id)
    )
    hint.style.opacity = 0
    paint()
  }
  function clearCallouts() {
    callouts.forEach((c) => c.a.parent.remove(c.a))
    callouts = []
    coBox.replaceChildren()
  }
  function closePart() {
    if (!focus) return
    focus = null
    thT = null
    phT = home.ph
    rT = home.r
    clearCallouts()
    for (const n in markers) markers[n].visible = jointsOn
    linkage.L.grp.visible = linkage.R.grp.visible = false
    panel.hidden = true
    viewer.removeAttribute('data-open')
    chipBtns.forEach((b) => b.setAttribute('aria-pressed', false))
    paint()
  }
  function stepPart(dir) {
    const i = ORDER.indexOf(focus)
    openPart(ORDER[(i + dir + ORDER.length) % ORDER.length])
  }
  on($('pclose'), 'click', closePart)
  on($('pprev'), 'click', () => stepPart(-1))
  on($('pnext'), 'click', () => stepPart(1))
  on(root, 'keydown', (e) => {
    if (e.key === 'Escape') closePart()
  })
  chipBtns.forEach((b) => on(b, 'click', () => openPart(b.dataset.part)))

  // Pointer input
  on(canvas, 'pointerdown', (e) => {
    dragging = true
    lx = downX = e.clientX
    ly = downY = e.clientY
    downT = performance.now()
    canvas.setPointerCapture(e.pointerId)
    if (!focus) hint.style.opacity = 0
  })
  on(canvas, 'pointermove', (e) => {
    if (dragging) {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) {
        thT = null
        phT = null
      }
      th -= (e.clientX - lx) * 0.008
      if (e.pointerType === 'mouse')
        phi = Math.min(1.55, Math.max(0.35, phi - (e.clientY - ly) * 0.006))
      lx = e.clientX
      ly = e.clientY
    } else if (e.pointerType === 'mouse' && meshes.length) {
      const p = pick(e)
      if (p !== hover) {
        hover = p
        canvas.toggleAttribute('data-hover', !!p)
        paint()
      }
    }
  })
  on(canvas, 'pointerup', (e) => {
    dragging = false
    if (
      Math.hypot(e.clientX - downX, e.clientY - downY) < 6 &&
      performance.now() - downT < 600 &&
      meshes.length
    ) {
      const p = pick(e)
      if (p) openPart(p)
      else closePart()
    }
  })
  on(canvas, 'pointercancel', () => (dragging = false))
  on(canvas, 'pointerleave', () => {
    if (hover) {
      hover = null
      canvas.removeAttribute('data-hover')
      paint()
    }
  })
  on(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault()
      rT = Math.min(4.5, Math.max(0.3, rT * (1 + e.deltaY * 0.0012)))
    },
    { passive: false }
  )

  // Controls
  poseBtns.forEach((b) =>
    on(b, 'click', () => {
      closePart()
      setMode(b.dataset.pose)
    })
  )
  spinBtn.setAttribute('aria-pressed', spin)
  on(spinBtn, 'click', () => {
    spin = !spin
    spinBtn.setAttribute('aria-pressed', spin)
  })
  on(jBtn, 'click', () => {
    jointsOn = !jointsOn
    jBtn.setAttribute('aria-pressed', jointsOn)
    if (!focus) for (const n in markers) markers[n].visible = jointsOn
  })
  on($('zin'), 'click', () => (rT = Math.max(0.3, rT * 0.82)))
  on($('zout'), 'click', () => (rT = Math.min(4.5, rT / 0.82)))
  on($('reset'), 'click', () => {
    closePart()
    thT = home.th + path.h
    phT = home.ph
    rT = home.r
  })

  const resizer = new ResizeObserver(() => {
    W = viewer.clientWidth
    H = viewer.clientHeight
    viewer.toggleAttribute('data-narrow', narrow())
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    home.r = W < 560 ? 2.9 : 2.4
    camera.updateProjectionMatrix()
  })
  resizer.observe(viewer)

  // Frame loop
  const clock = new THREE.Clock()
  const tgt = zero()
  const box = new THREE.Box3()
  const proj = new THREE.Vector3()
  let frameN = 0
  function step(dt) {
    modeT += dt
    blend = Math.min(1, blend + dt / 0.45)
    const w = ease(blend)
    poses[mode](modeT, tgt)
    for (const k of keys) cur[k] = from[k] + (tgt[k] - from[k]) * w
    for (const n in J) J[n].g.quaternion.setFromAxisAngle(AX[J[n].axis], cur[n])
    trunk.position.set(cur.tx, cur.ty, cur.tz)
    trunk.rotation.set(0, cur.lean, 0)
    if (mode === 'walk') steer(dt, w)
    robot.position.set(path.x, 0, path.z)
    robot.rotation.y = path.h
    robot.updateMatrixWorld()
    updateLinkage('L')
    updateLinkage('R')
    if (mode === 'kick') kickBall(tgt)
    rollBall(dt)

    if (focus) {
      box.makeEmpty()
      for (const m of meshes)
        if (m.userData.part === focus) box.expandByObject(m)
      if (!box.isEmpty()) box.getCenter(focusPt)
      target.lerp(focusPt, 0.08)
    } else {
      target.x += (path.x - target.x) * 0.05
      target.z += (path.z - target.z) * 0.05
      target.y += (0.47 - target.y) * 0.06
    }
    if (thT !== null) {
      th += angDiff(thT, th) * 0.07
      if (Math.abs(angDiff(thT, th)) < 0.002) thT = null
    }
    if (phT !== null) {
      phi += (phT - phi) * 0.07
      if (Math.abs(phT - phi) < 0.002) phT = null
    }
    if (spin && !dragging && !focus) th += SPIN_SPEED * dt
    r += (rT - r) * 0.1
    const pw = panel.hidden ? 0 : panel.offsetWidth + 16
    const ph = panel.hidden ? 0 : panel.offsetHeight + 8
    offX += ((narrow() ? 0 : pw / 2) - offX) * 0.12
    offY += ((narrow() ? ph / 2 : 0) - offY) * 0.12
    if (Math.abs(offX) + Math.abs(offY) > 0.5)
      camera.setViewOffset(W, H, offX, offY, W, H)
    else camera.clearViewOffset()
    place()
  }
  function overlays() {
    for (const c of callouts) {
      c.a.getWorldPosition(proj)
      proj.project(camera)
      const vis = proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1
      c.el.style.display = vis ? 'flex' : 'none'
      if (!vis) continue
      const x = ((proj.x + 1) / 2) * W
      const y = ((1 - proj.y) / 2) * H
      const flip = x > W * 0.62
      c.el.toggleAttribute('data-flip', flip)
      c.el.style.transform = `translate(${
        flip ? x - c.el.offsetWidth + 5 : x - 5
      }px, ${y - 10}px)`
    }
    if (++frameN % 6 === 0)
      for (const td of nowCells) td.textContent = deg(cur[td.dataset.j]) + '°'
  }

  // Only animate while the viewer is on screen
  let visible = true
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) clock.getDelta()
  })
  io.observe(viewer)
  let raf = 0
  function frame() {
    raf = requestAnimationFrame(frame)
    if (!visible) return
    step(Math.min(clock.getDelta(), 0.05))
    renderer.render(scene, camera)
    overlays()
  }
  frame()

  // Diagnostics: run document.querySelector('[data-k1="viewer"]').parentElement.k1Debug() in the console
  function debug() {
    const round = (v) => +v.toFixed(3)
    const bounds = new THREE.Box3().setFromObject(robot)
    const gl = renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      meshes: meshes.length,
      meshUrl,
      loadError,
      robotBounds: bounds.isEmpty()
        ? 'empty'
        : [bounds.min.toArray().map(round), bounds.max.toArray().map(round)],
      invalidJoints: keys.filter((k) => !Number.isFinite(cur[k])),
      onScreen: visible,
      camera: camera.position.toArray().map(round),
      target: target.toArray().map(round),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      shaderPrograms: renderer.info.programs.length,
      webgl2: renderer.capabilities.isWebGL2,
      gpu: info
        ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
      size: [W, H, renderer.getPixelRatio()],
    }
  }
  root.k1Debug = debug

  return {
    openPart,
    closePart,
    setMode,
    debug,
    destroy() {
      delete root.k1Debug
      alive = false
      cancelAnimationFrame(raf)
      cleanups.forEach((f) => f())
      resizer.disconnect()
      io.disconnect()
      clearCallouts()
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose()
        if (o.material) [].concat(o.material).forEach((mat) => mat.dispose())
      })
      for (const m of meshes) m.userData.own.forEach((mat) => mat.dispose())
      PALETTE.forEach((mat) => mat.dispose())
      envMap.dispose()
      renderer.dispose()
    },
  }
}
