import {
  RULES,
  board,
  clueCode,
  collect,
  createGame,
  inspect,
  linksFrom,
  move,
  objectiveList,
  parseBuilding,
  parseInitialState,
  restoreGame,
  serializeGame,
  startGame,
  useItem,
  visibleItemsInRoom,
} from './engine.js';
import { renderRoomScene } from './scene.js';
import { World3D } from './world3d.js';

const STORAGE_KEY = 'the-last-train-web-save-v1';
const FLOOR_TITLES = {
  1: 'Ground level',
  2: 'Archive level',
  3: 'Security level',
  4: 'Medical level',
  5: 'Train level',
};

const byId = (id) => document.getElementById(id);
const elements = {
  loading: byId('loading-screen'),
  error: byId('error-banner'),
  energyValue: byId('energy-value'),
  energyFill: byId('energy-fill'),
  energyMeter: byId('energy-meter'),
  energyCard: byId('energy-card'),
  timeValue: byId('time-value'),
  timeFill: byId('time-fill'),
  timeMeter: byId('time-meter'),
  timeCard: byId('time-card'),
  scoreValue: byId('score-value'),
  scoreFill: byId('score-fill'),
  scorePercent: byId('score-percent'),
  turnValue: byId('turn-value'),
  tripsValue: byId('trips-value'),
  tripsNote: byId('trips-note'),
  currentLocation: byId('current-location'),
  floorTabs: byId('floor-tabs'),
  viewFloorLabel: byId('view-floor-label'),
  viewFloorTitle: byId('view-floor-title'),
  roomGrid: byId('room-grid'),
  roomName: byId('room-name'),
  roomCode: byId('room-code'),
  roomDescription: byId('room-description'),
  roomItems: byId('room-items'),
  roomScene: byId('room-scene'),
  sceneStatus: byId('scene-status'),
  worldPanel: byId('world-panel'),
  world3d: byId('world3d'),
  worldFallback: byId('world-fallback'),
  worldRoomCode: byId('world-room-code'),
  worldRoomName: byId('world-room-name'),
  worldObjectiveCount: byId('world-objective-count'),
  worldClueCode: byId('world-clue-code'),
  worldInventory: byId('world-inventory'),
  worldStatus: byId('world-status'),
  view3d: byId('view-3d'),
  viewMap: byId('view-map'),
  mapDashboard: byId('map-dashboard'),
  worldInteract: byId('world-interact'),
  inspectButton: byId('inspect-button'),
  boardButton: byId('board-button'),
  connectionCount: byId('connection-count'),
  exitList: byId('exit-list'),
  objectiveCount: byId('objective-count'),
  objectiveList: byId('objective-list'),
  clueStatus: byId('clue-status'),
  clueDigits: byId('clue-digits'),
  inventoryCount: byId('inventory-count'),
  inventoryList: byId('inventory-list'),
  eventLog: byId('event-log'),
  newRun: byId('new-run'),
  saveRun: byId('save-run'),
  loadRun: byId('load-run'),
  helpButton: byId('help-button'),
  modal: byId('modal'),
  modalCard: byId('modal-card'),
  modalContent: byId('modal-content'),
  toast: byId('toast'),
};

let building;
let initial;
let game;
let world3d = null;
let viewMode = '3d';
let viewFloor = 1;
let selectedStartRoom = 'F1-R1';
let codeBuffer = '';
let modalClosable = true;
let lastFocused = null;
let shownResult = null;
let toastTimer = null;

function showError(message) {
  elements.error.textContent = message;
  elements.error.hidden = false;
}

function toast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  toastTimer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 2800);
}

function persist(showMessage = false) {
  if (!game) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeGame(game)));
    if (showMessage) toast('Progress saved in this browser.');
  } catch {
    if (showMessage) toast('This browser could not save the game.');
  }
}

function setModal(content, { wide = false, closable = true } = {}) {
  lastFocused = document.activeElement;
  modalClosable = closable;
  elements.modalCard.classList.toggle('is-wide', wide);
  elements.modalContent.replaceChildren(content);
  elements.modal.hidden = false;
  document.body.style.overflow = 'hidden';
  window.requestAnimationFrame(() => {
    const focusTarget = elements.modalContent.querySelector('button:not(:disabled), input, select');
    if (focusTarget) focusTarget.focus();
  });
}

function closeModal() {
  if (!modalClosable) return;
  elements.modal.hidden = true;
  elements.modalContent.replaceChildren();
  document.body.style.overflow = '';
  if (lastFocused instanceof HTMLElement) lastFocused.focus();
}

function heading(title, kicker = '') {
  const wrapper = document.createElement('div');
  if (kicker) {
    const kick = document.createElement('p');
    kick.className = 'section-kicker';
    kick.textContent = kicker;
    wrapper.append(kick);
  }
  const h2 = document.createElement('h2');
  h2.id = 'modal-title';
  h2.textContent = title;
  wrapper.append(h2);
  return wrapper;
}

function modalHeader(title, kicker = '', closable = true) {
  const header = document.createElement('div');
  header.className = 'modal-heading';
  header.append(heading(title, kicker));
  if (closable) {
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'modal-close';
    close.dataset.action = 'close-modal';
    close.setAttribute('aria-label', 'Close dialog');
    close.textContent = '×';
    header.append(close);
  }
  return header;
}

function actionButton(label, action, className = 'button button-primary', extra = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.dataset.action = action;
  button.textContent = label;
  Object.assign(button.dataset, extra);
  return button;
}

function modalActions(buttons) {
  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  actions.append(...buttons);
  return actions;
}

function currentRoom() {
  return game?.room ? building.roomById.get(game.room) : null;
}

function currentFloor() {
  return currentRoom()?.floor || viewFloor;
}

function costLabel(link) {
  if (link.type === 'WALL') return 'Blocked';
  const cost = RULES.costs[link.type];
  return cost ? `${cost.energy}E ${cost.time}T` : '';
}

function blockedReason(link) {
  if (link.type === 'WALL') return 'Solid wall';
  if (link.type === 'LOCKED' && !game.taken.has('MASTER_KEY')) return 'Master Key required';
  if (link.type === 'LIFT2' && !(game.fuseInstalled && game.taken.has('LIFT_PASS'))) {
    if (!game.taken.has('ACCESS_CARD')) return 'Access Card required';
    if (game.trips <= 0) return 'No emergency trips';
  }
  return '';
}

function renderStatus() {
  if (!game) return;
  const energyRatio = game.maxEnergy ? game.energy / game.maxEnergy : 0;
  const timeRatio = game.maxTime ? game.time / game.maxTime : 0;
  elements.energyValue.textContent = game.energy;
  elements.timeValue.textContent = game.time;
  elements.scoreValue.textContent = game.score;
  elements.turnValue.textContent = game.turn;
  elements.tripsValue.textContent = game.trips;
  elements.energyFill.style.width = `${Math.max(0, energyRatio * 100)}%`;
  elements.timeFill.style.width = `${Math.max(0, timeRatio * 100)}%`;
  elements.scoreFill.style.width = `${Math.min(100, game.score / RULES.maxScore * 100)}%`;
  elements.scorePercent.textContent = `${Math.round(game.score / RULES.maxScore * 100)}%`;
  elements.energyMeter.setAttribute('aria-valuemax', String(game.maxEnergy));
  elements.energyMeter.setAttribute('aria-valuenow', String(game.energy));
  elements.timeMeter.setAttribute('aria-valuemax', String(game.maxTime));
  elements.timeMeter.setAttribute('aria-valuenow', String(game.time));
  elements.energyCard.classList.toggle('is-low', energyRatio <= 0.25);
  elements.timeCard.classList.toggle('is-low', timeRatio <= 0.25);
  elements.currentLocation.textContent = game.room || 'Select start';
  elements.tripsNote.textContent = game.fuseInstalled && game.taken.has('LIFT_PASS')
    ? 'Lift 2 normal operation.'
    : 'Emergency access remaining.';
  elements.saveRun.disabled = game.result === 'briefing';
  elements.inspectButton.disabled = game.result !== 'playing';
  elements.boardButton.disabled = game.result !== 'playing';
}

function renderFloorTabs() {
  elements.floorTabs.replaceChildren();
  for (const floor of [5, 4, 3, 2, 1]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'floor-tab';
    button.classList.toggle('is-active', floor === viewFloor);
    button.classList.toggle('has-player', currentRoom()?.floor === floor);
    button.dataset.floor = String(floor);
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(floor === viewFloor));
    const strong = document.createElement('strong');
    strong.textContent = `F${floor}`;
    const small = document.createElement('small');
    small.textContent = FLOOR_TITLES[floor];
    button.append(strong, small);
    elements.floorTabs.append(button);
  }
  elements.viewFloorLabel.textContent = `Floor ${viewFloor}`;
  elements.viewFloorTitle.textContent = FLOOR_TITLES[viewFloor];
}

function renderMap() {
  elements.roomGrid.replaceChildren();
  const rooms = building.rooms.filter((room) => room.floor === viewFloor);
  const currentLinks = new Map(linksFrom(building, game.room).map((link) => [link.target, link]));

  for (const room of rooms) {
    const link = currentLinks.get(room.id);
    const isCurrent = game.room === room.id;
    const reason = link ? blockedReason(link) : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'room-card';
    button.dataset.room = room.id;
    button.classList.toggle('is-current', isCurrent);
    button.classList.toggle('is-linked', Boolean(link) && !reason);
    button.classList.toggle('is-blocked', Boolean(reason));
    button.setAttribute('aria-label', `${room.id}, ${room.name}${isCurrent ? ', current room' : ''}${reason ? `, ${reason}` : ''}`);

    const top = document.createElement('div');
    top.className = 'room-card-top';
    const code = document.createElement('span');
    code.className = 'room-card-code';
    code.textContent = room.id;
    top.append(code);
    if (isCurrent) {
      const you = document.createElement('span');
      you.className = 'mini-symbol';
      you.textContent = 'YOU';
      top.append(you);
    }

    const name = document.createElement('h4');
    name.textContent = room.name;
    const symbols = document.createElement('div');
    symbols.className = 'room-item-symbols';
    for (const item of visibleItemsInRoom(building, game, room.id)) {
      if (game.taken.has(item.id)) continue;
      const symbol = document.createElement('span');
      symbol.className = 'mini-symbol';
      symbol.textContent = item.symbol;
      symbol.title = item.name;
      symbols.append(symbol);
    }
    button.append(top, name, symbols);
    elements.roomGrid.append(button);
  }
}

function itemStatus(item) {
  if (item.id === 'PANEL') return game.fuseInstalled ? 'Powered' : 'Needs Fuse';
  if (item.id === 'CABINET') return game.cabinetUnlocked ? 'Open' : 'Three digit lock';
  if (item.id === 'CAT') return game.catSecured ? 'Secured' : 'Needs Cat Carrier';
  if (item.id === 'PASSENGER') return game.passengerRescued ? 'Rescued' : 'Needs Medical Kit';
  return item.class.toLowerCase();
}

function itemAction(item) {
  if (item.id === 'PANEL') {
    if (game.fuseInstalled) return null;
    return game.taken.has('FUSE') ? { label: 'Install', action: 'install-fuse' } : null;
  }
  if (item.id === 'CABINET') return game.cabinetUnlocked ? null : { label: 'Unlock', action: 'open-cabinet' };
  if (item.id === 'CAT') {
    if (game.catSecured) return null;
    return game.taken.has('CAT_CARRIER') ? { label: 'Secure', action: 'secure-cat' } : null;
  }
  if (item.id === 'PASSENGER') {
    if (game.passengerRescued) return null;
    return game.taken.has('MEDKIT') ? { label: 'Treat', action: 'rescue-passenger' } : null;
  }
  return { label: 'Take', action: 'collect-item', itemId: item.id };
}

function renderRoom() {
  const room = currentRoom();
  if (!room) {
    elements.roomName.textContent = 'Choose a starting room';
    elements.roomCode.textContent = 'Not started';
    elements.roomDescription.textContent = 'The rescue begins after you choose a starting point.';
    elements.roomItems.replaceChildren();
    elements.boardButton.hidden = true;
    elements.sceneStatus.textContent = 'Awaiting deployment';
    renderRoomScene(elements.roomScene, building, game);
    return;
  }

  elements.roomName.textContent = room.name;
  elements.roomCode.textContent = room.id;
  const visible = visibleItemsInRoom(building, game);
  const loose = visible.filter((item) => !game.taken.has(item.id) && !['ENTITY', 'FIXED'].includes(item.class));
  const special = visible.filter((item) => ['ENTITY', 'FIXED'].includes(item.class));
  elements.roomDescription.textContent = loose.length
    ? `${loose.length} loose ${loose.length === 1 ? 'item is' : 'items are'} available here. Inspect the room or collect equipment directly.`
    : special.length
      ? 'This room contains mission critical equipment or a person who needs help.'
      : 'No loose items are visible here. Check the connections to continue.';

  elements.roomItems.replaceChildren();
  for (const item of visible) {
    if (game.taken.has(item.id) && !['ENTITY', 'FIXED'].includes(item.class)) continue;
    const row = document.createElement('div');
    row.className = 'room-item';
    const symbol = document.createElement('span');
    symbol.className = 'item-symbol';
    symbol.textContent = item.symbol;
    const copy = document.createElement('div');
    copy.className = 'room-item-copy';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const status = document.createElement('small');
    status.textContent = itemStatus(item);
    copy.append(name, status);
    row.append(symbol, copy);

    const action = itemAction(item);
    if (action && game.result === 'playing') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'item-action';
      button.dataset.action = action.action;
      if (action.itemId) button.dataset.itemId = action.itemId;
      button.textContent = action.label;
      row.append(button);
    } else if (['ENTITY', 'FIXED'].includes(item.class)) {
      const fixed = document.createElement('span');
      fixed.className = 'item-action is-fixed';
      fixed.textContent = item.id === 'PANEL' && game.fuseInstalled
        ? 'Ready'
        : item.id === 'CABINET' && game.cabinetUnlocked
          ? 'Open'
          : item.id === 'CAT' && game.catSecured
            ? 'Safe'
            : item.id === 'PASSENGER' && game.passengerRescued
              ? 'Safe'
              : 'Fixed';
      row.append(fixed);
    }
    elements.roomItems.append(row);
  }
  elements.boardButton.hidden = game.room !== 'F5-R2';
  elements.sceneStatus.textContent = game.result === 'victory'
    ? 'Mission complete'
    : game.result === 'defeat'
      ? 'Mission ended'
      : 'Player inside';
  renderRoomScene(elements.roomScene, building, game);
}

function renderConnections() {
  const links = linksFrom(building, game.room);
  elements.connectionCount.textContent = `${links.length} ${links.length === 1 ? 'route' : 'routes'}`;
  elements.exitList.replaceChildren();
  for (const link of links) {
    const room = building.roomById.get(link.target);
    const reason = blockedReason(link);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'exit-button';
    button.classList.toggle('is-blocked', Boolean(reason));
    button.dataset.target = link.target;
    button.disabled = game.result !== 'playing';
    button.setAttribute('aria-label', `Move to ${room.id}, ${room.name}. ${reason || link.type}. Cost ${costLabel(link)}.`);

    const copy = document.createElement('div');
    copy.className = 'exit-button-copy';
    const id = document.createElement('strong');
    id.textContent = room.id;
    const name = document.createElement('small');
    name.textContent = reason || `${room.name} · ${link.type.toLowerCase()}`;
    copy.append(id, name);
    const cost = document.createElement('span');
    cost.className = 'exit-cost';
    cost.textContent = costLabel(link);
    button.append(copy, cost);
    elements.exitList.append(button);
  }
}

function renderObjectives() {
  const objectives = objectiveList(game);
  const done = objectives.filter((objective) => objective.done).length;
  elements.objectiveCount.textContent = `${done}/${objectives.length}`;
  elements.objectiveList.replaceChildren();
  for (const objective of objectives) {
    const item = document.createElement('li');
    item.className = 'objective';
    item.classList.toggle('is-done', objective.done);
    const check = document.createElement('span');
    check.className = 'objective-check';
    check.textContent = objective.done ? '✓' : '';
    check.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = objective.label;
    item.append(check, label);
    elements.objectiveList.append(item);
  }
}

function renderClues() {
  const code = clueCode(game);
  elements.clueDigits.replaceChildren();
  for (const digit of code.split(' ')) {
    const span = document.createElement('span');
    span.textContent = digit;
    span.classList.toggle('is-found', digit !== '_');
    elements.clueDigits.append(span);
  }
  elements.clueStatus.textContent = game.cabinetUnlocked
    ? 'Cabinet open. Collect the Train Key in F5-R1.'
    : code === '4 2 7'
      ? 'Code complete. Reach the cabinet in F5-R1.'
      : 'Find digits in F3-R2, F4-R3, and F5-R1.';
}

function renderInventory() {
  const inventory = building.items.filter((item) => game.taken.has(item.id));
  elements.inventoryCount.textContent = `${inventory.length} ${inventory.length === 1 ? 'item' : 'items'}`;
  elements.inventoryList.replaceChildren();
  for (const item of inventory) {
    const used = (item.id === 'FUSE' && game.fuseInstalled) ||
      (item.id === 'MEDKIT' && game.passengerRescued) ||
      (item.id === 'CAT_CARRIER' && game.catSecured);
    const chip = document.createElement('span');
    chip.className = 'inventory-chip';
    chip.classList.toggle('is-used', used);
    const symbol = document.createElement('span');
    symbol.className = 'item-symbol';
    symbol.textContent = item.symbol;
    const label = document.createElement('span');
    label.textContent = used ? `${item.name} used` : item.name;
    chip.append(symbol, label);
    elements.inventoryList.append(chip);
  }
}

function renderLog() {
  elements.eventLog.replaceChildren();
  for (const entry of game.log) {
    const row = document.createElement('li');
    row.className = `log-entry type-${entry.type}`;
    const turn = document.createElement('span');
    turn.className = 'log-turn';
    turn.textContent = `T${String(entry.turn).padStart(2, '0')}`;
    const dot = document.createElement('span');
    dot.className = 'log-dot';
    dot.setAttribute('aria-hidden', 'true');
    const message = document.createElement('span');
    message.textContent = entry.message;
    row.append(turn, dot, message);
    elements.eventLog.append(row);
  }
  elements.eventLog.scrollTop = elements.eventLog.scrollHeight;
}

function renderWorldHud() {
  const room = currentRoom();
  const objectives = objectiveList(game);
  const done = objectives.filter((objective) => objective.done).length;
  elements.worldRoomCode.textContent = room?.id || 'Select start';
  elements.worldRoomName.textContent = room?.name || 'Rescue briefing';
  elements.worldObjectiveCount.textContent = `${done}/${objectives.length}`;
  elements.worldClueCode.textContent = clueCode(game);
  elements.worldInventory.replaceChildren();
  for (const item of building.items.filter((entry) => game.taken.has(entry.id))) {
    const chip = document.createElement('span');
    chip.className = 'world-inventory-chip';
    chip.textContent = item.symbol;
    chip.title = item.name;
    elements.worldInventory.append(chip);
  }
  elements.worldStatus.textContent = game.result === 'briefing'
    ? 'Choose a starting room to begin.'
    : game.result === 'victory'
      ? 'Mission complete. Everyone made it aboard.'
      : game.result === 'defeat'
        ? 'Mission ended. Start a new run to try again.'
        : game.log[game.log.length - 1]?.message || `Explore ${room?.name || 'the facility'}. Press E near objects to interact.`;
}

function setView(mode) {
  viewMode = mode;
  const show3d = mode === '3d' && Boolean(world3d);
  elements.worldPanel.hidden = !show3d;
  elements.mapDashboard.hidden = show3d;
  elements.view3d.classList.toggle('is-active', show3d);
  elements.viewMap.classList.toggle('is-active', !show3d);
  elements.view3d.setAttribute('aria-pressed', String(show3d));
  elements.viewMap.setAttribute('aria-pressed', String(!show3d));
  world3d?.setActive(show3d);
  if (show3d) window.requestAnimationFrame(() => world3d?.resize());
}

function finishWorldAction(outcome) {
  finishAction(outcome);
  if (!outcome.ok) toast(outcome.message);
}

function handleWorldInteract(interaction) {
  if (interaction.kind === 'exit') {
    moveTo(interaction.roomId);
    return;
  }
  if (interaction.kind === 'board') {
    finishWorldAction(board(game, building));
    return;
  }
  if (interaction.kind !== 'item') return;
  if (interaction.itemId === 'PANEL') finishWorldAction(useItem(game, building, 'FUSE'));
  else if (interaction.itemId === 'CABINET') {
    if (game.cabinetUnlocked) toast('The security cabinet is already open.');
    else showCabinet();
  } else if (interaction.itemId === 'PASSENGER') finishWorldAction(useItem(game, building, 'MEDKIT'));
  else if (interaction.itemId === 'CAT') finishWorldAction(useItem(game, building, 'CAT_CARRIER'));
  else finishWorldAction(collect(game, building, interaction.itemId));
}

function renderAll() {
  if (!game) return;
  renderStatus();
  renderFloorTabs();
  renderMap();
  renderRoom();
  renderConnections();
  renderObjectives();
  renderClues();
  renderInventory();
  renderLog();
  renderWorldHud();
  world3d?.sync();
}

function finishAction(outcome) {
  renderAll();
  if (!outcome.ok) return;
  if (game.result === 'victory' || game.result === 'defeat') {
    if (shownResult !== game.result) {
      shownResult = game.result;
      showResult();
    }
  }
}

function moveTo(roomId) {
  const outcome = move(game, building, roomId);
  if (outcome.ok) viewFloor = building.roomById.get(roomId).floor;
  finishAction(outcome);
}

function showStartRoom() {
  selectedStartRoom = 'F1-R1';
  const content = document.createDocumentFragment();
  content.append(modalHeader('Choose your starting point', 'Rescue briefing', false));
  const copy = document.createElement('p');
  copy.className = 'modal-copy';
  copy.textContent = 'initial-state.txt uses PLAYER_SELECTS. Choose any room, then enter the 3D facility. F1-R1 is the standard entrance.';
  content.append(copy);
  const grid = document.createElement('div');
  grid.className = 'start-room-grid';
  for (const room of building.rooms) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'start-room';
    button.classList.toggle('is-selected', room.id === selectedStartRoom);
    button.dataset.action = 'select-start-room';
    button.dataset.room = room.id;
    button.textContent = room.id;
    button.title = room.name;
    grid.append(button);
  }
  content.append(grid);
  content.append(modalActions([actionButton('Begin rescue', 'begin-run')]));
  setModal(content, { wide: true, closable: false });
}

function showHelp() {
  const content = document.createDocumentFragment();
  content.append(modalHeader('How to play', 'Field guide'));
  const copy = document.createElement('p');
  copy.className = 'modal-copy';
  copy.textContent = 'Rescue the passenger and cat, recover all three clue digits, repair Lift 2, unlock the cabinet, and board the train at F5-R2.';
  content.append(copy);
  const grid = document.createElement('div');
  grid.className = 'help-grid';
  const cards = [
    ['Move', 'Use WASD to walk around the 3D room and drag to look. Approach a doorway and press E to travel. Doors and stairs cost 2 energy and 1 time.'],
    ['Windows and lifts', 'Windows cost 3 energy and 2 time. Either lift costs 4 energy and 3 time.'],
    ['Collect and use', 'Pickups, inspections, puzzle actions, rescues, and boarding cost 1 energy and 1 time. Rejected actions are free.'],
    ['Lift 2', 'Before repair, carry the Emergency Access Card and spend one of three trips. After repair, carry the Lift Pass.'],
    ['Cabinet', 'The clue digits are in F3-R2, F4-R3, and F5-R1. Enter the completed code at the cabinet in F5-R1.'],
    ['Winning', 'Boarding needs the Train Key, rescued passenger, secured cat, and installed Fuse. Full objectives award 520 points.'],
  ];
  for (const [title, text] of cards) {
    const card = document.createElement('div');
    card.className = 'help-card';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    card.append(strong, paragraph);
    grid.append(card);
  }
  content.append(grid);
  content.append(modalActions([actionButton('Got it', 'close-modal')]));
  setModal(content, { wide: true });
}

function updateCodeDisplay(message = '') {
  const display = byId('code-display');
  if (!display) return;
  display.replaceChildren();
  for (let i = 0; i < 3; i++) {
    const digit = document.createElement('span');
    digit.textContent = codeBuffer[i] || '·';
    display.append(digit);
  }
  const feedback = byId('code-feedback');
  if (feedback) feedback.textContent = message;
}

function showCabinet() {
  codeBuffer = '';
  const content = document.createDocumentFragment();
  content.append(modalHeader('Security cabinet', 'F5-R1'));
  const copy = document.createElement('p');
  copy.className = 'modal-copy';
  copy.textContent = `Enter the three digit code. Discovered sequence: ${clueCode(game)}.`;
  content.append(copy);
  const display = document.createElement('div');
  display.className = 'code-display';
  display.id = 'code-display';
  content.append(display);
  const keypad = document.createElement('div');
  keypad.className = 'keypad';
  for (const digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'enter']) {
    const button = document.createElement('button');
    button.type = 'button';
    if (digit === 'clear') {
      button.dataset.action = 'keypad-clear';
      button.textContent = 'Clear';
      button.style.fontSize = '12px';
    } else if (digit === 'enter') {
      button.dataset.action = 'keypad-enter';
      button.textContent = 'Enter';
      button.style.fontSize = '12px';
    } else {
      button.dataset.action = 'keypad-digit';
      button.dataset.digit = digit;
      button.textContent = digit;
    }
    keypad.append(button);
  }
  content.append(keypad);
  const feedback = document.createElement('p');
  feedback.id = 'code-feedback';
  feedback.className = 'modal-copy';
  feedback.style.minHeight = '22px';
  feedback.style.textAlign = 'center';
  content.append(feedback);
  updateCodeDisplay();
  setModal(content);
}

function confirmNewRun() {
  if (!game || game.turn === 0) {
    resetRun();
    return;
  }
  const content = document.createDocumentFragment();
  content.append(modalHeader('Start a new run?', 'Current progress will be replaced'));
  const copy = document.createElement('p');
  copy.className = 'modal-copy';
  copy.textContent = 'The current run will be reset. Your last manual save will remain available.';
  content.append(copy);
  content.append(modalActions([
    actionButton('Keep playing', 'close-modal', 'button button-quiet'),
    actionButton('Start over', 'confirm-new-run', 'button button-danger'),
  ]));
  setModal(content);
}

function resetRun() {
  game = createGame(building, initial);
  viewFloor = currentFloor();
  shownResult = null;
  renderAll();
  if (game.result === 'briefing') showStartRoom();
  else closeModal();
}

function showResult() {
  const victory = game.result === 'victory';
  const content = document.createDocumentFragment();
  const emblem = document.createElement('div');
  emblem.className = `result-emblem${victory ? '' : ' is-defeat'}`;
  emblem.textContent = victory ? 'WIN' : 'END';
  content.append(emblem);
  const title = document.createElement('h2');
  title.id = 'modal-title';
  title.className = 'result-title';
  title.textContent = victory ? 'Everyone made it aboard.' : 'The mission has ended.';
  content.append(title);
  const copy = document.createElement('p');
  copy.className = 'result-copy';
  copy.textContent = victory
    ? game.score === RULES.maxScore
      ? 'Perfect rescue. Every optional and mandatory objective is complete.'
      : 'The train departed, but some optional objectives were left incomplete.'
    : game.energy <= 0
      ? 'Energy reached zero before the rescue was complete.'
      : 'Time reached zero before the rescue was complete.';
  content.append(copy);
  const stats = document.createElement('div');
  stats.className = 'result-stats';
  for (const [label, value] of [['Score', `${game.score}/${RULES.maxScore}`], ['Energy', game.energy], ['Time', game.time]]) {
    const stat = document.createElement('div');
    stat.className = 'result-stat';
    const span = document.createElement('span');
    span.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = value;
    stat.append(span, strong);
    stats.append(stat);
  }
  content.append(stats);
  content.append(modalActions([
    actionButton('Review session', 'close-modal', 'button button-quiet'),
    actionButton('New run', 'result-new-run'),
  ]));
  setModal(content);
}

async function init() {
  try {
    const [buildingText, initialStateText] = await Promise.all([
      fetch('/api/building').then((response) => {
        if (!response.ok) throw new Error(`building.txt could not be loaded (${response.status}).`);
        return response.text();
      }),
      fetch('/api/initial-state').then((response) => {
        if (!response.ok) throw new Error(`initial-state.txt could not be loaded (${response.status}).`);
        return response.text();
      }),
    ]);
    building = parseBuilding(buildingText);
    initial = parseInitialState(initialStateText, building);
    game = createGame(building, initial);
    viewFloor = currentFloor();
    elements.loading.hidden = true;
    renderAll();
    try {
      world3d = new World3D(elements.world3d, building, () => game, {
        interact: handleWorldInteract,
      });
      setView('3d');
    } catch {
      world3d = null;
      elements.worldFallback.hidden = false;
      elements.view3d.disabled = true;
      setView('map');
    }
    if (game.result === 'briefing') showStartRoom();
  } catch (error) {
    elements.loading.hidden = true;
    showError(error.message);
  }
}

elements.newRun.addEventListener('click', confirmNewRun);
elements.saveRun.addEventListener('click', () => persist(true));
elements.loadRun.addEventListener('click', () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      toast('No saved browser game was found.');
      return;
    }
    game = restoreGame(JSON.parse(raw), building, initial);
    viewFloor = currentFloor();
    shownResult = null;
    renderAll();
    toast('Saved game loaded.');
    if (game.result === 'victory' || game.result === 'defeat') showResult();
  } catch (error) {
    toast(`Load failed: ${error.message}`);
  }
});
elements.helpButton.addEventListener('click', showHelp);
elements.inspectButton.addEventListener('click', () => finishAction(inspect(game, building)));
elements.boardButton.addEventListener('click', () => finishAction(board(game, building)));
elements.view3d.addEventListener('click', () => setView('3d'));
elements.viewMap.addEventListener('click', () => setView('map'));
elements.worldInteract.addEventListener('click', () => world3d?.interactNearest());
for (const button of document.querySelectorAll('[data-world-key]')) {
  const key = button.dataset.worldKey;
  const release = (event) => {
    world3d?.setVirtualKey(key, false);
    if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    world3d?.setVirtualKey(key, true);
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
}

elements.floorTabs.addEventListener('click', (event) => {
  const button = event.target.closest('[data-floor]');
  if (!button) return;
  viewFloor = Number(button.dataset.floor);
  renderFloorTabs();
  renderMap();
});

elements.roomGrid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-room]');
  if (!button || game.result !== 'playing') return;
  const roomId = button.dataset.room;
  const link = linksFrom(building, game.room).find((entry) => entry.target === roomId);
  if (link) moveTo(roomId);
  else if (building.roomById.get(roomId).floor !== currentFloor()) viewFloor = building.roomById.get(roomId).floor;
  else toast('That room is not directly connected to your current room.');
  renderFloorTabs();
  renderMap();
});

elements.exitList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-target]');
  if (button) moveTo(button.dataset.target);
});

elements.roomItems.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button || game.result !== 'playing') return;
  const action = button.dataset.action;
  if (action === 'collect-item') finishAction(collect(game, building, button.dataset.itemId));
  else if (action === 'install-fuse') finishAction(useItem(game, building, 'FUSE'));
  else if (action === 'secure-cat') finishAction(useItem(game, building, 'CAT_CARRIER'));
  else if (action === 'rescue-passenger') finishAction(useItem(game, building, 'MEDKIT'));
  else if (action === 'open-cabinet') showCabinet();
});

elements.modal.addEventListener('click', (event) => {
  if (event.target === elements.modal) closeModal();
});

elements.modalContent.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'close-modal') closeModal();
  else if (action === 'select-start-room') {
    selectedStartRoom = button.dataset.room;
    for (const roomButton of elements.modalContent.querySelectorAll('[data-action="select-start-room"]')) {
      roomButton.classList.toggle('is-selected', roomButton.dataset.room === selectedStartRoom);
    }
  } else if (action === 'begin-run') {
    const outcome = startGame(game, selectedStartRoom);
    if (outcome.ok) {
      viewFloor = currentFloor();
      closeModal();
      finishAction(outcome);
    }
  } else if (action === 'confirm-new-run') resetRun();
  else if (action === 'result-new-run') resetRun();
  else if (action === 'keypad-digit') {
    if (codeBuffer.length < 3) codeBuffer += button.dataset.digit;
    updateCodeDisplay();
  } else if (action === 'keypad-clear') {
    codeBuffer = '';
    updateCodeDisplay();
  } else if (action === 'keypad-enter') {
    if (codeBuffer.length !== 3) {
      updateCodeDisplay('Enter all three digits first.');
      return;
    }
    const outcome = useItem(game, building, 'CABINET', codeBuffer);
    if (outcome.ok) {
      closeModal();
      finishAction(outcome);
    } else {
      updateCodeDisplay(outcome.message);
      codeBuffer = '';
    }
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.modal.hidden) closeModal();
  if (event.key === 'Tab' && !elements.modal.hidden) {
    const focusable = [...elements.modalContent.querySelectorAll('button:not(:disabled), input, select, [tabindex="0"]')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

init();
