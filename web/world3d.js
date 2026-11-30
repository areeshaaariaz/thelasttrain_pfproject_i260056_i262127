import * as THREE from './vendor/three.module.min.js';

const ROOM_WIDTH = 14;
const ROOM_DEPTH = 10;
const LINK_COLORS = {
  DOOR: 0x56d6d0,
  WINDOW: 0x83b7ff,
  STAIR: 0xffc56e,
  LOCKED: 0xff9f7f,
  LIFT1: 0xb49cff,
  LIFT2: 0xd38cff,
  WALL: 0xff7f86,
};
const FLOOR_COLORS = [0x14283f, 0x172743, 0x24203d, 0x123b3d, 0x3b2b25];

function standardMaterial(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.68,
    metalness: 0.18,
    ...options,
  });
}

function addBox(parent, size, position, material, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, radiusTop, radiusBottom, height, position, material, segments = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSphere(parent, radius, position, material, widthSegments = 16, heightSegments = 12) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, widthSegments, heightSegments), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeTextSprite(text, { color = '#edf4ff', background = 'rgba(7, 17, 31, 0.88)', width = 512, height = 128, scale = [3.2, 0.8, 1] } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(4, 4, width - 8, height - 8, 22);
  context.fill();
  context.strokeStyle = 'rgba(151, 178, 211, 0.28)';
  context.lineWidth = 3;
  context.stroke();
  context.fillStyle = color;
  context.font = `700 ${Math.floor(height * 0.42)}px Consolas, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, width / 2, height / 2 + 2, width - 36);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(...scale);
  return sprite;
}

function makeItemIcon(item) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(128, 128, 12, 128, 128, 118);
  gradient.addColorStop(0, 'rgba(255, 197, 110, 0.34)');
  gradient.addColorStop(1, 'rgba(255, 197, 110, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = '#ffc56e';
  context.font = '900 116px Consolas, monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(item.symbol, 128, 132);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(1.45, 1.45, 1);
  return sprite;
}

function createHumanoid({ color = 0x56d6d0, accent = 0x9ff4ed, seated = false, patient = false } = {}) {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const suit = standardMaterial(color, { roughness: 0.52, metalness: 0.28 });
  const dark = standardMaterial(0x07111f, { roughness: 0.8, metalness: 0.05 });
  const light = standardMaterial(accent, { emissive: accent, emissiveIntensity: patient ? 0.08 : 0.18 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.5, 5, 10), suit);
  torso.position.y = 1.08;
  torso.castShadow = true;
  rig.add(torso);
  addSphere(rig, 0.27, [0, 1.72, 0], light);
  addBox(rig, [0.38, 0.13, 0.08], [0, 1.74, -0.245], standardMaterial(0x56d6d0, { emissive: 0x56d6d0, emissiveIntensity: 0.75 }));
  addBox(rig, [0.42, 0.48, 0.2], [0, 1.08, 0.29], dark);

  const armLeft = new THREE.Group();
  const armRight = new THREE.Group();
  armLeft.position.set(-0.39, 1.3, 0);
  armRight.position.set(0.39, 1.3, 0);
  for (const arm of [armLeft, armRight]) {
    addBox(arm, [0.17, 0.56, 0.18], [0, -0.25, 0], suit);
    addSphere(arm, 0.11, [0, -0.55, 0], light, 10, 8);
    rig.add(arm);
  }

  const legLeft = new THREE.Group();
  const legRight = new THREE.Group();
  legLeft.position.set(-0.16, 0.67, 0);
  legRight.position.set(0.16, 0.67, 0);
  for (const leg of [legLeft, legRight]) {
    addBox(leg, [0.2, 0.62, 0.22], [0, -0.3, 0], dark);
    addBox(leg, [0.24, 0.14, 0.34], [0, -0.59, -0.06], suit);
    rig.add(leg);
  }
  if (seated) {
    legLeft.rotation.x = -1.25;
    legRight.rotation.x = -1.25;
    rig.position.y = -0.34;
    armLeft.rotation.x = -0.45;
    armRight.rotation.x = -0.45;
  }
  if (patient) {
    addBox(rig, [0.2, 0.2, 0.03], [0, 1.1, -0.315], standardMaterial(0xff7f86, { emissive: 0xff7f86, emissiveIntensity: 0.35 }));
    addBox(rig, [0.06, 0.2, 0.035], [0, 1.1, -0.335], standardMaterial(0xfff4f4));
    addBox(rig, [0.2, 0.06, 0.035], [0, 1.1, -0.336], standardMaterial(0xfff4f4));
  }
  group.userData.rig = rig;
  group.userData.parts = { armLeft, armRight, legLeft, legRight };
  return group;
}

function createCat() {
  const group = new THREE.Group();
  const fur = standardMaterial(0xb49cff, { flatShading: true, roughness: 0.9, metalness: 0 });
  const dark = standardMaterial(0x07111f);
  const body = addSphere(group, 0.46, [0, 0.52, 0.1], fur, 12, 8);
  body.scale.set(1, 0.82, 1.25);
  addSphere(group, 0.34, [0, 0.82, -0.38], fur, 12, 8);
  const earLeft = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 4), fur);
  earLeft.position.set(-0.2, 1.13, -0.37);
  earLeft.rotation.z = 0.12;
  earLeft.castShadow = true;
  group.add(earLeft);
  const earRight = earLeft.clone();
  earRight.position.x = 0.2;
  earRight.rotation.z = -0.12;
  group.add(earRight);
  addSphere(group, 0.045, [-0.13, 0.87, -0.665], dark, 8, 6);
  addSphere(group, 0.045, [0.13, 0.87, -0.665], dark, 8, 6);
  addSphere(group, 0.055, [0, 0.77, -0.7], standardMaterial(0xff9fbf), 8, 6);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.48, 0.55),
    new THREE.Vector3(0.55, 0.62, 0.82),
    new THREE.Vector3(0.72, 0.95, 0.58),
    new THREE.Vector3(0.58, 1.12, 0.35),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.07, 7, false), fur);
  tail.castShadow = true;
  group.add(tail);
  group.userData.tail = tail;
  return group;
}

function createPanel(powered) {
  const group = new THREE.Group();
  const shell = standardMaterial(0x21364f, { metalness: 0.55, roughness: 0.38 });
  const color = powered ? 0x7ee2a8 : 0xffc56e;
  addBox(group, [1.65, 1.15, 0.65], [0, 0.72, 0], shell);
  addBox(group, [1.34, 0.62, 0.04], [0, 0.93, -0.345], standardMaterial(0x07111f, { emissive: color, emissiveIntensity: 0.22 }));
  const screen = addBox(group, [1.12, 0.06, 0.025], [0, 0.93, -0.375], standardMaterial(color, { emissive: color, emissiveIntensity: 1.2 }), false);
  screen.rotation.z = powered ? 0 : -0.12;
  for (let i = 0; i < 3; i++) {
    addCylinder(group, 0.07, 0.07, 0.04, [-0.42 + i * 0.42, 0.43, -0.36], standardMaterial(color, { emissive: color, emissiveIntensity: 0.7 }), 12).rotation.x = Math.PI / 2;
  }
  addBox(group, [0.16, 0.55, 0.16], [-0.58, 0.27, 0], shell);
  addBox(group, [0.16, 0.55, 0.16], [0.58, 0.27, 0], shell);
  return group;
}

function createCabinet(open) {
  const group = new THREE.Group();
  const shell = standardMaterial(0x26304d, { metalness: 0.5, roughness: 0.42 });
  const color = open ? 0x7ee2a8 : 0xb49cff;
  addBox(group, [1.25, 2.15, 0.72], [0, 1.08, 0], shell);
  addBox(group, [0.94, 0.42, 0.035], [0, 1.7, -0.38], standardMaterial(0x07111f, { emissive: color, emissiveIntensity: 0.28 }));
  const display = makeTextSprite(open ? 'OPEN' : '427', { color: open ? '#7ee2a8' : '#b49cff', width: 256, height: 128, scale: [0.78, 0.39, 1] });
  display.position.set(0, 1.7, -0.42);
  group.add(display);
  for (let i = 0; i < 3; i++) {
    addBox(group, [0.72, 0.035, 0.025], [0, 1.05 - i * 0.16, -0.38], standardMaterial(0x5e6485));
  }
  addSphere(group, 0.07, [0.43, 1.15, -0.4], standardMaterial(color, { emissive: color, emissiveIntensity: 0.8 }), 10, 8);
  if (open) {
    const door = addBox(group, [1.08, 1.92, 0.08], [-0.72, 1.08, -0.48], standardMaterial(0x17263e, { metalness: 0.5 }));
    door.rotation.y = -1.05;
  }
  return group;
}

function createTrain() {
  const group = new THREE.Group();
  const bodyMaterial = standardMaterial(0x29465b, { metalness: 0.58, roughness: 0.35 });
  const trim = standardMaterial(0x56d6d0, { emissive: 0x56d6d0, emissiveIntensity: 0.65 });
  addBox(group, [2.35, 2.25, 5.8], [0, 1.55, 0], bodyMaterial);
  addBox(group, [2.42, 0.16, 5.86], [0, 2.75, 0], trim);
  addBox(group, [2.4, 0.18, 5.86], [0, 0.38, 0], standardMaterial(0x07111f, { metalness: 0.7 }));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      addBox(group, [0.035, 0.72, 0.92], [side * 1.19, 1.85, -1.95 + i * 1.3], standardMaterial(0x83b7ff, { emissive: 0x83b7ff, emissiveIntensity: 0.45 }));
    }
  }
  addBox(group, [1.55, 0.92, 0.04], [0, 1.72, 2.92], standardMaterial(0x07111f, { emissive: 0x56d6d0, emissiveIntensity: 0.22 }));
  addSphere(group, 0.13, [-0.72, 0.88, 2.96], standardMaterial(0xfff4c7, { emissive: 0xffc56e, emissiveIntensity: 2 }), 12, 8);
  addSphere(group, 0.13, [0.72, 0.88, 2.96], standardMaterial(0xfff4c7, { emissive: 0xffc56e, emissiveIntensity: 2 }), 12, 8);
  for (const x of [-0.78, 0.78]) {
    for (const z of [-1.9, 1.9]) {
      const wheel = addCylinder(group, 0.38, 0.38, 0.18, [x, 0.38, z], standardMaterial(0x07111f, { metalness: 0.75 }), 16);
      wheel.rotation.z = Math.PI / 2;
    }
  }
  return group;
}

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose();
    const materials = Array.isArray(child.material) ? child.material : child.material ? [child.material] : [];
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  });
}

export class World3D {
  constructor(container, building, getGame, callbacks) {
    this.container = container;
    this.building = building;
    this.getGame = getGame;
    this.callbacks = callbacks;
    this.active = true;
    this.keys = new Set();
    this.interactables = [];
    this.animatedItems = [];
    this.yaw = 0;
    this.pitch = 0.24;
    this.cameraDistance = 7.4;
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.signature = '';
    this.currentRoomId = null;
    this.lastPrompt = '';
    this.elapsed = 0;
    this.lastFrame = performance.now();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07111f);
    this.scene.fog = new THREE.FogExp2(0x07111f, 0.026);
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 80);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.className = 'world-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Third-person 3D rescue game. Use W A S D to move, drag to look, and E to interact.');
    this.renderer.domElement.setAttribute('role', 'img');
    container.append(this.renderer.domElement);

    this.prompt = document.createElement('div');
    this.prompt.className = 'world-prompt';
    this.prompt.setAttribute('role', 'status');
    this.prompt.setAttribute('aria-live', 'polite');
    this.prompt.hidden = true;
    const key = document.createElement('span');
    key.className = 'world-key';
    key.textContent = 'E';
    const promptText = document.createElement('span');
    promptText.className = 'world-prompt-text';
    this.prompt.append(key, promptText);
    container.append(this.prompt);

    const vignette = document.createElement('div');
    vignette.className = 'world-vignette';
    vignette.setAttribute('aria-hidden', 'true');
    container.append(vignette);

    this.player = createHumanoid();
    this.scene.add(this.player);
    this.player.position.set(0, 0, 3.25);

    const hemisphere = new THREE.HemisphereLight(0x9fd8ff, 0x08101c, 1.65);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xd9efff, 2.3);
    sun.position.set(4, 9, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 30;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.bindEvents();
    this.resize();
    this.sync(true);
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  bindEvents() {
    this.onKeyDown = (event) => {
      if (!this.canInput()) return;
      const key = event.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault();
      }
      if (key === 'e' && !event.repeat) this.interactNearest();
      this.keys.add(key);
    };
    this.onKeyUp = (event) => this.keys.delete(event.key.toLowerCase());
    this.onBlur = () => this.keys.clear();
    this.onPointerDown = (event) => {
      if (event.button !== 0 || !this.canInput()) return;
      this.dragging = true;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.renderer.domElement.setPointerCapture(event.pointerId);
      this.container.classList.add('is-looking');
    };
    this.onPointerMove = (event) => {
      if (!this.dragging || !this.canInput()) return;
      const deltaX = event.clientX - this.lastPointer.x;
      const deltaY = event.clientY - this.lastPointer.y;
      this.yaw -= deltaX * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch + deltaY * 0.003, 0.02, 0.62);
      this.lastPointer = { x: event.clientX, y: event.clientY };
    };
    this.onPointerUp = (event) => {
      this.dragging = false;
      this.container.classList.remove('is-looking');
      if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
        this.renderer.domElement.releasePointerCapture(event.pointerId);
      }
    };
    this.onWheel = (event) => {
      if (!this.canInput()) return;
      event.preventDefault();
      this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + event.deltaY * 0.006, 5.2, 10.5);
    };
    this.onContextMenu = (event) => event.preventDefault();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  canInput() {
    const modal = document.getElementById('modal');
    return this.active && this.getGame()?.result === 'playing' && (modal?.hidden ?? true) && !document.hidden;
  }

  setActive(active) {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.prompt.hidden = true;
      this.container.classList.remove('is-looking');
    }
    this.resize();
  }

  setVirtualKey(key, pressed) {
    if (pressed && this.canInput()) this.keys.add(key);
    else this.keys.delete(key);
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  stateSignature() {
    const game = this.getGame();
    return [
      game.room,
      game.result,
      [...game.taken].sort().join(','),
      game.fuseInstalled,
      game.cabinetUnlocked,
      game.passengerRescued,
      game.catSecured,
      game.trainBoarded,
    ].join('|');
  }

  sync(force = false) {
    const signature = this.stateSignature();
    if (!force && signature === this.signature) return;
    this.signature = signature;
    const game = this.getGame();
    const room = game.room ? this.building.roomById.get(game.room) : this.building.rooms[0];
    this.currentRoomId = room.id;
    this.buildRoom(room, game);
  }

  buildRoom(room, game) {
    if (this.roomGroup) {
      this.scene.remove(this.roomGroup);
      disposeObject(this.roomGroup);
    }
    this.roomGroup = new THREE.Group();
    this.roomGroup.name = room.id;
    this.scene.add(this.roomGroup);
    this.interactables = [];
    this.animatedItems = [];

    const floorColor = FLOOR_COLORS[room.floor - 1];
    const floorMaterial = standardMaterial(floorColor, { roughness: 0.82, metalness: 0.12 });
    const wallMaterial = standardMaterial(0x21364f, { roughness: 0.72, metalness: 0.22 });
    const trimMaterial = standardMaterial(0x36516f, { roughness: 0.48, metalness: 0.5 });
    addBox(this.roomGroup, [ROOM_WIDTH, 0.22, ROOM_DEPTH], [0, -0.12, 0], floorMaterial, false);
    const grid = new THREE.GridHelper(ROOM_WIDTH, 14, 0x56d6d0, 0x36516f);
    grid.scale.z = ROOM_DEPTH / ROOM_WIDTH;
    grid.position.y = 0.005;
    grid.material.transparent = true;
    grid.material.opacity = 0.17;
    this.roomGroup.add(grid);

    addBox(this.roomGroup, [ROOM_WIDTH, 3.6, 0.24], [0, 1.8, -5], wallMaterial);
    addBox(this.roomGroup, [0.24, 3.6, ROOM_DEPTH], [-7, 1.8, 0], wallMaterial);
    addBox(this.roomGroup, [0.24, 3.6, ROOM_DEPTH], [7, 1.8, 0], wallMaterial);
    addBox(this.roomGroup, [ROOM_WIDTH, 0.34, 0.24], [0, 0.17, 5], wallMaterial);
    for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) {
      addBox(this.roomGroup, [0.08, 3.45, 0.12], [x, 1.8, -4.84], trimMaterial);
    }
    for (const side of [-1, 1]) {
      for (const z of [-4.5, -1.5, 1.5, 4.5]) {
        addBox(this.roomGroup, [0.12, 3.45, 0.08], [side * 6.84, 1.8, z], trimMaterial);
      }
      addBox(this.roomGroup, [0.08, 0.06, 9.4], [side * 6.7, 0.06, 0], standardMaterial(0x56d6d0, { emissive: 0x56d6d0, emissiveIntensity: 0.65 }), false);
    }
    addBox(this.roomGroup, [13.4, 0.06, 0.08], [0, 0.06, -4.7], standardMaterial(0x56d6d0, { emissive: 0x56d6d0, emissiveIntensity: 0.65 }), false);

    const roomSign = makeTextSprite(`${room.id}  ${room.name}`, { color: '#91a4bd', background: 'rgba(7, 17, 31, 0.72)', scale: [4.8, 1.2, 1] });
    roomSign.position.set(0, 3.05, -4.72);
    this.roomGroup.add(roomSign);

    const ceilingLight = new THREE.PointLight(room.floor === 4 ? 0x8fffd2 : 0xbfe8ff, 24, 16, 2);
    ceilingLight.position.set(0, 4.1, 0);
    this.roomGroup.add(ceilingLight);
    for (const z of [-2.4, 2.4]) {
      addBox(this.roomGroup, [4.8, 0.08, 0.32], [0, 4.25, z], standardMaterial(0xd9efff, { emissive: 0xbfe8ff, emissiveIntensity: 1.4 }), false);
    }

    this.buildExits(room);
    this.buildItems(room, game);
    this.buildDecor(room);
    if (room.id === 'F5-R2') this.buildTrain(game);

    const dustGeometry = new THREE.BufferGeometry();
    const dustPositions = [];
    let seed = room.index + 11;
    const random = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = 0; i < 90; i++) {
      dustPositions.push((random() - 0.5) * 13, random() * 4 + 0.3, (random() - 0.5) * 9);
    }
    dustGeometry.setAttribute('position', new THREE.Float32BufferAttribute(dustPositions, 3));
    const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0x83b7ff, size: 0.025, transparent: true, opacity: 0.38, depthWrite: false }));
    this.roomGroup.add(dust);
    this.dust = dust;

    this.player.position.set(0, 0, 3.25);
    this.player.rotation.y = 0;
    this.yaw = 0;
    this.pitch = 0.24;
    this.updateCamera(1);
  }

  buildExits(room) {
    const links = this.building.links
      .filter((link) => link.a === room.id || link.b === room.id)
      .map((link) => ({ ...link, target: link.a === room.id ? link.b : link.a }));
    const grouped = new Map();
    for (const link of links) {
      const target = this.building.roomById.get(link.target);
      const side = target.floor < room.floor ? 'top' : target.floor > room.floor ? 'bottom' : target.slot < room.slot ? 'left' : 'right';
      if (!grouped.has(side)) grouped.set(side, []);
      grouped.get(side).push(link);
    }
    for (const [side, sideLinks] of grouped) {
      const traversable = sideLinks.filter((link) => link.type !== 'WALL');
      traversable.forEach((link, index) => {
        const color = LINK_COLORS[link.type];
        const group = new THREE.Group();
        const frameMaterial = standardMaterial(color, { emissive: color, emissiveIntensity: 0.72, metalness: 0.4 });
        addBox(group, [0.14, 2.45, 0.18], [-0.87, 1.23, 0], frameMaterial);
        addBox(group, [0.14, 2.45, 0.18], [0.87, 1.23, 0], frameMaterial);
        addBox(group, [1.88, 0.14, 0.18], [0, 2.42, 0], frameMaterial);
        const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 2.25), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
        portal.position.y = 1.2;
        group.add(portal);
        const label = makeTextSprite(`${link.target}  ${link.type}`, { color: `#${color.toString(16).padStart(6, '0')}`, scale: [2.25, 0.56, 1] });
        label.position.set(0, 2.85, 0);
        group.add(label);
        const offset = (index - (traversable.length - 1) / 2) * 3.25;
        if (side === 'top') group.position.set(offset, 0, -4.72);
        if (side === 'bottom') {
          group.position.set(offset, 0, 4.72);
          group.rotation.y = Math.PI;
        }
        if (side === 'left') {
          group.position.set(-6.72, 0, offset);
          group.rotation.y = Math.PI / 2;
        }
        if (side === 'right') {
          group.position.set(6.72, 0, offset);
          group.rotation.y = -Math.PI / 2;
        }
        group.userData.interaction = { kind: 'exit', roomId: link.target, linkType: link.type, label: `Enter ${this.building.roomById.get(link.target).name}` };
        this.roomGroup.add(group);
        this.interactables.push(group);
      });
      for (const link of sideLinks.filter((entry) => entry.type === 'WALL')) {
        const warning = makeTextSprite('WALL', { color: '#ff7f86', background: 'rgba(74, 34, 43, 0.9)', scale: [1.4, 0.45, 1] });
        warning.position.set(side === 'left' ? -6.72 : side === 'right' ? 6.72 : 0, 1.7, side === 'top' ? -4.72 : side === 'bottom' ? 4.72 : 0);
        this.roomGroup.add(warning);
      }
    }
  }

  itemPosition(index, item) {
    if (item.id === 'PANEL') return new THREE.Vector3(0, 0, -2.25);
    if (item.id === 'CABINET') return new THREE.Vector3(4.45, 0, -2.1);
    if (item.id === 'TRAIN_KEY') return new THREE.Vector3(2.55, 0, 0.15);
    if (item.id === 'CAT') return new THREE.Vector3(-4.45, 0, 0.75);
    if (item.id === 'PASSENGER') return new THREE.Vector3(4.35, 0, 0.85);
    const positions = [
      new THREE.Vector3(-4.45, 0, -1.95),
      new THREE.Vector3(4.45, 0, -1.95),
      new THREE.Vector3(-4.45, 0, 2.45),
      new THREE.Vector3(4.45, 0, 2.45),
      new THREE.Vector3(0, 0, -1.45),
      new THREE.Vector3(0, 0, 2.65),
    ];
    return positions[index % positions.length].clone();
  }

  buildItems(room, game) {
    const visible = this.building.items.filter((item) => item.room === room.id && (item.id !== 'TRAIN_KEY' || game.cabinetUnlocked));
    const drawable = visible.filter((item) => !game.taken.has(item.id) || ['ENTITY', 'FIXED'].includes(item.class));
    let tokenIndex = 0;
    for (const item of drawable) {
      const group = new THREE.Group();
      group.position.copy(this.itemPosition(tokenIndex, item));
      group.userData.interaction = { kind: 'item', itemId: item.id, label: item.name };
      if (item.id === 'CAT') {
        const cat = createCat();
        cat.rotation.y = Math.PI;
        group.add(cat);
      } else if (item.id === 'PASSENGER') {
        const passenger = createHumanoid({ color: game.passengerRescued ? 0x7ee2a8 : 0xff7f86, accent: game.passengerRescued ? 0x9ff4c7 : 0xffb0b5, seated: !game.passengerRescued, patient: !game.passengerRescued });
        passenger.rotation.y = Math.PI;
        group.add(passenger);
      } else if (item.id === 'PANEL') {
        const panel = createPanel(game.fuseInstalled);
        panel.rotation.y = Math.PI;
        group.add(panel);
      } else if (item.id === 'CABINET') {
        const cabinet = createCabinet(game.cabinetUnlocked);
        cabinet.rotation.y = Math.PI;
        group.add(cabinet);
      } else {
        addCylinder(group, 0.58, 0.66, 0.16, [0, 0.08, 0], standardMaterial(0x21364f, { metalness: 0.55 }), 20);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.035, 8, 28), standardMaterial(0xffc56e, { emissive: 0xffc56e, emissiveIntensity: 0.85 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.27;
        group.add(ring);
        const icon = makeItemIcon(item);
        icon.position.y = 1.02;
        group.add(icon);
        this.animatedItems.push({ object: group, baseY: 0, phase: tokenIndex * 0.8, type: 'float' });
      }
      const label = makeTextSprite(item.name, { color: item.class === 'ENTITY' ? '#ff9fbf' : '#ffc56e', scale: [2.3, 0.52, 1] });
      label.position.set(0, item.id === 'CABINET' ? 2.65 : item.id === 'PASSENGER' ? 2.25 : 1.75, 0);
      group.add(label);
      this.roomGroup.add(group);
      this.interactables.push(group);
      tokenIndex++;
    }
  }

  buildDecor(room) {
    const crateMaterial = standardMaterial(0x29465b, { roughness: 0.76, metalness: 0.3 });
    const positions = room.index % 2 === 0
      ? [[-6.15, -3.75], [-6.15, -2.75], [6.15, 3.6]]
      : [[6.15, -3.75], [6.15, -2.75], [-6.15, 3.6]];
    positions.forEach(([x, z], index) => {
      const size = index === 2 ? 0.72 : 0.58;
      addBox(this.roomGroup, [size, size, size], [x, size / 2, z], crateMaterial);
      addBox(this.roomGroup, [size + 0.02, 0.06, size + 0.02], [x, size * 0.7, z], standardMaterial(0x56d6d0, { emissive: 0x56d6d0, emissiveIntensity: 0.18 }));
    });
    const pipeMaterial = standardMaterial(0x36516f, { metalness: 0.72, roughness: 0.35 });
    for (const x of [-5.9, 5.9]) {
      const pipe = addCylinder(this.roomGroup, 0.07, 0.07, 3.25, [x, 1.85, -4.76], pipeMaterial, 10);
      pipe.rotation.x = Math.PI / 2;
    }
  }

  buildTrain(game) {
    const train = createTrain();
    train.position.set(4.65, 0, -1.55);
    train.rotation.y = -Math.PI / 2;
    this.roomGroup.add(train);
    const platform = addBox(this.roomGroup, [2.8, 0.12, 6.4], [3.05, 0.06, -1.55], standardMaterial(0x3b2b25, { roughness: 0.86 }));
    platform.receiveShadow = true;
    const marker = makeTextSprite(game.trainBoarded ? 'BOARDED' : 'LAST TRAIN', { color: game.trainBoarded ? '#7ee2a8' : '#ffc56e', scale: [2.6, 0.65, 1] });
    marker.position.set(2.65, 2.7, -1.55);
    this.roomGroup.add(marker);
    const boarding = new THREE.Group();
    boarding.position.set(2.55, 0, -1.55);
    boarding.userData.interaction = { kind: 'board', label: 'Board the last train' };
    this.roomGroup.add(boarding);
    this.interactables.push(boarding);
  }

  interactionLabel(interaction) {
    const game = this.getGame();
    if (interaction.kind === 'exit') {
      if (interaction.linkType === 'LOCKED' && !game.taken.has('MASTER_KEY')) return 'Locked door · Master Key required';
      if (interaction.linkType === 'LIFT2' && !(game.fuseInstalled && game.taken.has('LIFT_PASS'))) {
        if (!game.taken.has('ACCESS_CARD')) return 'Lift 2 offline · Access Card required';
        if (game.trips <= 0) return 'Lift 2 offline · No emergency trips';
      }
      return interaction.label;
    }
    if (interaction.kind === 'board') return game.trainBoarded ? 'Train boarded' : interaction.label;
    if (interaction.itemId === 'PANEL') return game.fuseInstalled ? 'Control panel · Powered' : 'Install Fuse';
    if (interaction.itemId === 'CABINET') return game.cabinetUnlocked ? 'Security cabinet · Open' : 'Unlock security cabinet';
    if (interaction.itemId === 'PASSENGER') return game.passengerRescued ? 'Passenger · Safe' : 'Treat injured passenger';
    if (interaction.itemId === 'CAT') return game.catSecured ? 'Cat · Safe' : 'Secure cat in carrier';
    return `Collect ${interaction.label}`;
  }

  findNearest() {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const object of this.interactables) {
      const interaction = object.userData.interaction;
      if (!interaction) continue;
      const distance = Math.hypot(this.player.position.x - object.position.x, this.player.position.z - object.position.z);
      const threshold = interaction.kind === 'board' ? 2.6 : 2.15;
      if (distance < threshold && distance < nearestDistance) {
        nearestDistance = distance;
        nearest = interaction;
      }
    }
    return nearest;
  }

  interactNearest() {
    if (!this.canInput()) return false;
    const interaction = this.findNearest();
    if (!interaction) return false;
    this.callbacks.interact(interaction);
    return true;
  }

  updatePlayer(delta) {
    const game = this.getGame();
    if (!this.canInput()) {
      this.keys.clear();
      this.player.userData.rig.position.y = THREE.MathUtils.lerp(this.player.userData.rig.position.y, 0, 0.15);
      return;
    }
    const forwardAmount = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const rightAmount = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const direction = new THREE.Vector3();
    if (forwardAmount || rightAmount) {
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      direction.addScaledVector(forward, forwardAmount).addScaledVector(right, rightAmount).normalize();
      const speed = this.keys.has('shift') ? 5.6 : 4.1;
      this.player.position.addScaledVector(direction, speed * delta);
      this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -6.15, 6.15);
      this.player.position.z = THREE.MathUtils.clamp(this.player.position.z, -4.15, 4.15);
      const targetRotation = Math.atan2(-direction.x, -direction.z);
      let difference = targetRotation - this.player.rotation.y;
      difference = Math.atan2(Math.sin(difference), Math.cos(difference));
      this.player.rotation.y += difference * Math.min(1, delta * 12);
    }
    const moving = direction.lengthSq() > 0;
    const stride = moving ? Math.sin(this.elapsed * 11) * 0.62 : Math.sin(this.elapsed * 2.2) * 0.025;
    const parts = this.player.userData.parts;
    parts.armLeft.rotation.x = stride;
    parts.armRight.rotation.x = -stride;
    parts.legLeft.rotation.x = -stride;
    parts.legRight.rotation.x = stride;
    this.player.userData.rig.position.y = moving ? Math.abs(Math.sin(this.elapsed * 11)) * 0.055 : Math.sin(this.elapsed * 2.2) * 0.018;
    if (game.result === 'victory') {
      parts.armRight.rotation.x = -2.4 + Math.sin(this.elapsed * 5) * 0.2;
    }
  }

  updateCamera(delta) {
    const horizontal = Math.cos(this.pitch) * this.cameraDistance;
    const desired = new THREE.Vector3(
      this.player.position.x + Math.sin(this.yaw) * horizontal,
      2.35 + Math.sin(this.pitch) * this.cameraDistance,
      this.player.position.z + Math.cos(this.yaw) * horizontal,
    );
    const blend = delta >= 1 ? 1 : 1 - Math.exp(-delta * 9);
    this.camera.position.lerp(desired, blend);
    this.camera.lookAt(this.player.position.x, 1.15, this.player.position.z);
  }

  updatePrompt() {
    const interaction = this.canInput() ? this.findNearest() : null;
    const label = interaction ? this.interactionLabel(interaction) : '';
    if (label !== this.lastPrompt) {
      this.lastPrompt = label;
      this.prompt.querySelector('.world-prompt-text').textContent = label;
    }
    this.prompt.hidden = !label;
  }

  frame(now) {
    const delta = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;
    this.elapsed += delta;
    this.sync();
    if (this.active && this.container.clientWidth && this.container.clientHeight) {
      this.updatePlayer(delta);
      this.updateCamera(delta);
      for (const animated of this.animatedItems) {
        animated.object.position.y = animated.baseY + Math.sin(this.elapsed * 2.2 + animated.phase) * 0.1;
      }
      if (this.dust) this.dust.rotation.y += delta * 0.012;
      this.updatePrompt();
      this.renderer.render(this.scene, this.camera);
    }
    requestAnimationFrame(this.frame);
  }
}
