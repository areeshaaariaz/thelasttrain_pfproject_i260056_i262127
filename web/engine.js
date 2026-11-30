export const RULES = Object.freeze({
  maxScore: 520,
  cabinetCode: 427,
  costs: Object.freeze({
    DOOR: { energy: 2, time: 1 },
    STAIR: { energy: 2, time: 1 },
    LOCKED: { energy: 2, time: 1 },
    WINDOW: { energy: 3, time: 2 },
    LIFT1: { energy: 4, time: 3 },
    LIFT2: { energy: 4, time: 3 },
    INSPECT: { energy: 1, time: 1 },
    PICKUP: { energy: 1, time: 1 },
    USE: { energy: 1, time: 1 },
  }),
  scores: Object.freeze({
    MASTER_KEY: 10,
    CLUE_FOUR: 10,
    CLUE_TWO: 10,
    CLUE_SEVEN: 10,
    CABINET: 30,
    TRAIN_KEY: 10,
    PASSENGER: 100,
    CAT: 100,
    FUSE: 20,
    LIFT_PASS: 20,
    BOARD: 100,
    FULL_MISSION: 100,
  }),
});

const LINK_TYPES = new Set(['DOOR', 'WINDOW', 'STAIR', 'LOCKED', 'LIFT1', 'LIFT2', 'WALL']);
const ITEM_CLASSES = new Set(['KEY', 'ENERGY', 'TIME', 'CLUE', 'QUEST', 'ENTITY', 'FIXED']);
const CLUE_IDS = ['CLUE_FOUR', 'CLUE_TWO', 'CLUE_SEVEN'];
const CLUE_DIGITS = Object.freeze({ CLUE_FOUR: '4', CLUE_TWO: '2', CLUE_SEVEN: '7' });

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseCountLine(line, keyword) {
  const match = new RegExp(`^${keyword}\\s+(\\d+)$`, 'i').exec(line);
  if (!match) throw new Error(`Expected ${keyword} count, received "${line}".`);
  return Number(match[1]);
}

export function parseBuilding(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));

  let cursor = 0;
  const next = () => {
    const line = lines[cursor++];
    if (line === undefined) throw new Error('building.txt ended before the END marker.');
    return line;
  };

  if (next() !== 'VERSION 1') throw new Error('building.txt must begin with VERSION 1.');

  const roomCount = parseCountLine(next(), 'ROOMS');
  const rooms = [];
  const roomById = new Map();
  for (let i = 0; i < roomCount; i++) {
    const line = next();
    if (!line.startsWith('ROOM ')) throw new Error(`Expected ROOM entry, received "${line}".`);
    const [id, name] = line.slice(5).split('|').map((part) => part.trim());
    const match = /^F([1-5])-R([1-4])$/.exec(id);
    if (!match || !name || roomById.has(id)) throw new Error(`Invalid or duplicate room "${id}".`);
    const room = {
      id,
      name,
      floor: Number(match[1]),
      slot: Number(match[2]),
      index: rooms.length,
    };
    rooms.push(room);
    roomById.set(id, room);
  }

  const linkCount = parseCountLine(next(), 'LINKS');
  const links = [];
  for (let i = 0; i < linkCount; i++) {
    const line = next();
    if (!line.startsWith('LINK ')) throw new Error(`Expected LINK entry, received "${line}".`);
    const [a, b, type] = line.slice(5).split('|').map((part) => part.trim().toUpperCase());
    if (!roomById.has(a) || !roomById.has(b) || a === b || !LINK_TYPES.has(type)) {
      throw new Error(`Invalid link "${line}".`);
    }
    links.push({ a, b, type });
  }

  const itemCount = parseCountLine(next(), 'ITEMS');
  const items = [];
  const itemById = new Map();
  for (let i = 0; i < itemCount; i++) {
    const line = next();
    if (!line.startsWith('ITEM ')) throw new Error(`Expected ITEM entry, received "${line}".`);
    const [id, symbol, name, room, itemClass, valueText] = line
      .slice(5)
      .split('|')
      .map((part) => part.trim());
    const itemClassUpper = itemClass.toUpperCase();
    const value = Number(valueText);
    if (
      !id ||
      symbol.length !== 1 ||
      !name ||
      !roomById.has(room) ||
      !ITEM_CLASSES.has(itemClassUpper) ||
      !Number.isInteger(value) ||
      itemById.has(id)
    ) {
      throw new Error(`Invalid item "${line}".`);
    }
    const item = { id, symbol, name, room, class: itemClassUpper, value };
    items.push(item);
    itemById.set(id, item);
  }

  if (next() !== 'GRID') throw new Error('building.txt is missing the GRID block.');
  const grid = [];
  const seenGridRooms = new Set();
  for (let floor = 0; floor < 5; floor++) {
    const row = next().split(/\s+/);
    if (row.length !== 4) throw new Error('Each GRID row must contain four room ids.');
    for (const id of row) {
      if (!roomById.has(id) || seenGridRooms.has(id)) throw new Error(`Invalid GRID room "${id}".`);
      seenGridRooms.add(id);
    }
    grid.push(row);
  }

  if (next() !== 'END') throw new Error('building.txt is missing its END marker.');
  if (seenGridRooms.size !== rooms.length) throw new Error('A room is missing from the GRID block.');

  return { rooms, roomById, links, items, itemById, grid };
}

function parseEntries(text) {
  const entries = new Map();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon >= 0) {
      entries.set(line.slice(0, colon).trim().toUpperCase(), line.slice(colon + 1).trim());
      continue;
    }
    const match = /^(\S+)\s+(.+)$/.exec(line);
    if (match) entries.set(match[1].toUpperCase(), match[2].trim());
  }
  return entries;
}

function numberFrom(entries, key, fallback) {
  const value = Number(entries.get(key));
  return entries.has(key) && Number.isFinite(value) ? value : fallback;
}

function boolFrom(entries, key, fallback = false) {
  if (!entries.has(key)) return fallback;
  const value = entries.get(key).toUpperCase();
  return value === '1' || value === 'YES' || value === 'TRUE';
}

export function parseInitialState(text, building) {
  const entries = parseEntries(text);
  const assignmentStyle = entries.has('GAME_STATUS');
  const rawRoom = assignmentStyle ? entries.get('START_ROOM') : entries.get('ROOM');
  const room = !rawRoom || rawRoom.toUpperCase() === 'PLAYER_SELECTS' ? null : rawRoom.toUpperCase();
  if (room && !building.roomById.has(room)) throw new Error(`Starting room "${room}" is not in building.txt.`);

  const takenText = assignmentStyle ? entries.get('INITIAL_INVENTORY') : entries.get('TAKEN');
  const taken = !takenText || takenText === '-' || takenText.toUpperCase() === 'NONE'
    ? []
    : takenText.split(',').map((id) => id.trim().toUpperCase()).filter(Boolean);

  for (const id of taken) {
    if (!building.itemById.has(id)) throw new Error(`Initial inventory contains unknown item "${id}".`);
  }

  return {
    room,
    energy: numberFrom(entries, assignmentStyle ? 'INITIAL_ENERGY' : 'ENERGY', 100),
    time: numberFrom(entries, assignmentStyle ? 'INITIAL_TIME' : 'TIME', 100),
    maxEnergy: numberFrom(entries, 'MAX_ENERGY', 100),
    maxTime: numberFrom(entries, 'MAX_TIME', 100),
    score: numberFrom(entries, assignmentStyle ? 'INITIAL_SCORE' : 'SCORE', 0),
    turn: numberFrom(entries, 'TURN', 0),
    trips: numberFrom(entries, 'TRIPS', 3),
    fuseInstalled: boolFrom(entries, 'FUSE_INSTALLED'),
    cabinetUnlocked: boolFrom(entries, assignmentStyle ? 'CABINET_UNLOCKED' : 'CABINET_OPEN'),
    passengerRescued: boolFrom(entries, assignmentStyle ? 'PASSENGER_RESCUED' : 'PASSENGER_RESCUED'),
    catSecured: boolFrom(entries, assignmentStyle ? 'CAT_RESCUED' : 'CAT_SECURED'),
    trainBoarded: boolFrom(entries, assignmentStyle ? 'PLAYER_AT_TRAIN' : 'TRAIN_BOARDED'),
    taken,
  };
}

export function createGame(building, initial) {
  const taken = new Set(initial.taken);
  return {
    room: initial.room,
    energy: clamp(initial.energy, 0, initial.maxEnergy),
    time: clamp(initial.time, 0, initial.maxTime),
    maxEnergy: initial.maxEnergy,
    maxTime: initial.maxTime,
    score: initial.score,
    turn: initial.turn,
    trips: initial.trips,
    taken,
    fuseInstalled: initial.fuseInstalled,
    cabinetUnlocked: initial.cabinetUnlocked,
    passengerRescued: initial.passengerRescued,
    catSecured: initial.catSecured,
    trainBoarded: initial.trainBoarded,
    result: initial.room ? 'playing' : 'briefing',
    log: [],
  };
}

export function serializeGame(game) {
  return {
    room: game.room,
    energy: game.energy,
    time: game.time,
    maxEnergy: game.maxEnergy,
    maxTime: game.maxTime,
    score: game.score,
    turn: game.turn,
    trips: game.trips,
    taken: [...game.taken],
    fuseInstalled: game.fuseInstalled,
    cabinetUnlocked: game.cabinetUnlocked,
    passengerRescued: game.passengerRescued,
    catSecured: game.catSecured,
    trainBoarded: game.trainBoarded,
    result: game.result,
    log: game.log.map((entry) => ({ ...entry })),
  };
}

export function restoreGame(snapshot, building, initial) {
  if (!snapshot || typeof snapshot !== 'object') throw new Error('The saved game is not valid.');
  const restored = createGame(building, initial);
  const room = snapshot.room === null ? null : String(snapshot.room).toUpperCase();
  if (room !== null && !building.roomById.has(room)) throw new Error('The saved room is not in the building.');
  restored.room = room;
  restored.energy = clamp(Number(snapshot.energy) || 0, 0, restored.maxEnergy);
  restored.time = clamp(Number(snapshot.time) || 0, 0, restored.maxTime);
  restored.score = clamp(Number(snapshot.score) || 0, 0, RULES.maxScore);
  restored.turn = Math.max(0, Math.floor(Number(snapshot.turn) || 0));
  restored.trips = Math.max(0, Math.floor(Number(snapshot.trips) || 0));
  restored.taken = new Set(
    Array.isArray(snapshot.taken)
      ? snapshot.taken.map((id) => String(id).toUpperCase()).filter((id) => building.itemById.has(id))
      : [],
  );
  restored.fuseInstalled = Boolean(snapshot.fuseInstalled);
  restored.cabinetUnlocked = Boolean(snapshot.cabinetUnlocked);
  restored.passengerRescued = Boolean(snapshot.passengerRescued);
  restored.catSecured = Boolean(snapshot.catSecured);
  restored.trainBoarded = Boolean(snapshot.trainBoarded);
  restored.result = ['briefing', 'playing', 'victory', 'defeat'].includes(snapshot.result)
    ? snapshot.result
    : restored.room ? 'playing' : 'briefing';
  restored.log = Array.isArray(snapshot.log)
    ? snapshot.log.slice(-100).map((entry) => ({
        turn: Number(entry.turn) || 0,
        type: ['action', 'warning', 'success', 'system'].includes(entry.type) ? entry.type : 'system',
        message: String(entry.message || ''),
      }))
    : [];
  return restored;
}

function addLog(game, type, message) {
  game.log.push({ turn: game.turn, type, message });
  if (game.log.length > 100) game.log.shift();
}

function reject(game, message) {
  addLog(game, 'warning', message);
  return { ok: false, message };
}

function accept(game, message, type = 'action') {
  addLog(game, type, message);
  return { ok: true, message };
}

function applyCost(game, energy, time) {
  game.energy = clamp(game.energy - energy, 0, game.maxEnergy);
  game.time = clamp(game.time - time, 0, game.maxTime);
  game.turn++;
}

function resolveDefeat(game) {
  if (game.energy <= 0 || game.time <= 0) {
    game.result = 'defeat';
    addLog(game, 'warning', game.energy <= 0
      ? 'Energy reached zero. The rescue mission has ended.'
      : 'Time reached zero. The last train departed without you.');
    return true;
  }
  return false;
}

function ensurePlaying(game) {
  if (game.result !== 'playing') return reject(game, 'This run has ended. Start a new run to play again.');
  return null;
}

export function startGame(game, roomId) {
  if (game.result !== 'briefing') return reject(game, 'The rescue has already started.');
  const normalized = String(roomId || '').toUpperCase();
  if (!game.room && !normalized) return reject(game, 'Choose a starting room first.');
  game.room = game.room || normalized;
  game.result = 'playing';
  return accept(game, `Rescue started in ${game.room}. Find the clues, restore the lifts, and bring everyone home.`, 'system');
}

export function linksFrom(building, roomId) {
  if (!roomId) return [];
  return building.links
    .filter((link) => link.a === roomId || link.b === roomId)
    .map((link) => ({
      ...link,
      target: link.a === roomId ? link.b : link.a,
    }));
}

export function findLink(building, from, to) {
  return linksFrom(building, from).find((link) => link.target === to) || null;
}

export function move(game, building, targetRoom) {
  const blocked = ensurePlaying(game);
  if (blocked) return blocked;
  const target = String(targetRoom || '').toUpperCase();
  if (!building.roomById.has(target)) return reject(game, `Unknown room "${targetRoom}".`);
  if (target === game.room) return reject(game, `You are already in ${game.room}.`);

  const link = findLink(building, game.room, target);
  if (!link) return reject(game, `There is no direct passage from ${game.room} to ${target}.`);
  if (link.type === 'WALL') return reject(game, `A solid wall separates ${game.room} and ${target}.`);
  if (link.type === 'LOCKED' && !game.taken.has('MASTER_KEY')) {
    return reject(game, 'The door is locked. Find the Master Key in F1-R2.');
  }

  let emergency = false;
  if (link.type === 'LIFT2' && !(game.fuseInstalled && game.taken.has('LIFT_PASS'))) {
    if (!game.taken.has('ACCESS_CARD')) {
      return reject(game, 'Lift 2 is unpowered. Install the Fuse and collect the Lift Pass, or find the Emergency Access Card.');
    }
    if (game.trips <= 0) return reject(game, 'The Emergency Access Card has no trips left. Repair Lift 2 first.');
    emergency = true;
  }

  const cost = RULES.costs[link.type];
  const fromFloor = building.roomById.get(game.room).floor;
  applyCost(game, cost.energy, cost.time);
  if (emergency) game.trips--;
  game.room = target;
  const room = building.roomById.get(target);
  const travel = {
    DOOR: 'You step through a door',
    WINDOW: 'You climb through a window',
    STAIR: room.floor > fromFloor ? 'You take the stairs up' : 'You take the stairs down',
    LOCKED: 'You unlock the door with the Master Key',
    LIFT1: 'You ride Lift 1',
    LIFT2: emergency ? 'You ride Lift 2 on an emergency trip' : 'You ride Lift 2',
  }[link.type] || 'You move';
  const suffix = emergency ? ` Emergency trips left: ${game.trips}.` : '';
  resolveDefeat(game);
  return accept(game, `${travel} to ${room.name} (${room.id}). Cost ${cost.energy} energy, ${cost.time} time.${suffix}`);
}

export function clueCode(game) {
  return CLUE_IDS.map((id) => game.taken.has(id) ? CLUE_DIGITS[id] : '_').join(' ');
}

export function clueCount(game) {
  return CLUE_IDS.filter((id) => game.taken.has(id)).length;
}

export function itemsInRoom(building, game, roomId = game.room) {
  return building.items.filter((item) => item.room === roomId);
}

export function visibleItemsInRoom(building, game, roomId = game.room) {
  return itemsInRoom(building, game, roomId).filter((item) => {
    if (item.id === 'TRAIN_KEY' && !game.cabinetUnlocked) return false;
    return true;
  });
}

export function inspect(game, building) {
  const blocked = ensurePlaying(game);
  if (blocked) return blocked;
  const room = building.roomById.get(game.room);
  const visible = visibleItemsInRoom(building, game);
  const available = visible.filter((item) => !game.taken.has(item.id));
  const details = available.length
    ? available.map((item) => `${item.symbol} ${item.name}`).join(', ')
    : 'nothing else of interest';
  applyCost(game, RULES.costs.INSPECT.energy, RULES.costs.INSPECT.time);
  resolveDefeat(game);
  return accept(game, `You inspect ${room.id} (${room.name}). You find ${details}. Cost 1 energy, 1 time.`);
}

export function collect(game, building, itemId) {
  const blocked = ensurePlaying(game);
  if (blocked) return blocked;
  const item = building.itemById.get(itemId);
  if (!item) return reject(game, `Unknown item "${itemId}".`);
  if (game.taken.has(item.id)) return reject(game, `You already have the ${item.name}.`);
  if (item.room !== game.room) return reject(game, `There is no ${item.name} in ${game.room}.`);
  if (item.class === 'ENTITY') {
    return reject(game, item.id === 'CAT'
      ? 'The cat keeps its distance. Bring the Cat Carrier here.'
      : 'The passenger is too injured to walk. Use the Medical Kit here.');
  }
  if (item.class === 'FIXED') {
    return reject(game, item.id === 'CABINET'
      ? 'The cabinet is locked. Enter the three digit code.'
      : 'The control panel is fixed equipment. Install the Fuse here.');
  }
  if (item.id === 'TRAIN_KEY' && !game.cabinetUnlocked) {
    return reject(game, 'The security cabinet is still closed.');
  }

  applyCost(game, RULES.costs.PICKUP.energy, RULES.costs.PICKUP.time);
  game.taken.add(item.id);
  let message = `${item.name} collected. Cost 1 energy, 1 time.`;
  let type = 'action';

  if (item.class === 'ENERGY') {
    game.energy = clamp(game.energy + item.value, 0, game.maxEnergy);
    message = `${item.name} collected. Energy restored to ${game.energy}/${game.maxEnergy}.`;
  } else if (item.class === 'TIME') {
    game.time = clamp(game.time + item.value, 0, game.maxTime);
    message = `${item.name} collected. Time restored to ${game.time}/${game.maxTime}.`;
  } else if (item.id === 'MASTER_KEY') {
    game.score += RULES.scores.MASTER_KEY;
    message = `Master Key collected. +10 points. It opens the locked door on floor 3.`;
    type = 'success';
  } else if (CLUE_IDS.includes(item.id)) {
    game.score += RULES.scores[item.id];
    message = `Clue digit ${item.value} recorded. +10 points. Code so far: ${clueCode(game)}.`;
    type = 'success';
  } else if (item.id === 'LIFT_PASS') {
    game.score += RULES.scores.LIFT_PASS;
    message = 'Lift Pass collected. +20 points. Lift 2 runs normally once the Fuse is installed.';
    type = 'success';
  } else if (item.id === 'TRAIN_KEY') {
    game.score += RULES.scores.TRAIN_KEY;
    message = 'Train Key collected. +10 points. The train can now be unlocked.';
    type = 'success';
  } else if (item.id === 'ACCESS_CARD') {
    message = `Emergency Access Card collected. ${game.trips} Lift 2 trips are available before repair.`;
  }

  resolveDefeat(game);
  return accept(game, message, type);
}

export function useItem(game, building, itemId, argument = null) {
  const blocked = ensurePlaying(game);
  if (blocked) return blocked;

  if (itemId === 'FUSE') {
    if (game.fuseInstalled) return reject(game, 'The Fuse is already installed.');
    if (!game.taken.has('FUSE')) return reject(game, 'You do not have the Fuse.');
    if (game.room !== 'F3-R4') return reject(game, 'The Control Panel is in F3-R4.');
    applyCost(game, RULES.costs.USE.energy, RULES.costs.USE.time);
    game.fuseInstalled = true;
    game.score += RULES.scores.FUSE;
    resolveDefeat(game);
    return accept(game, 'Fuse installed. +20 points. Lift 2 still needs the Lift Pass.', 'success');
  }

  if (itemId === 'MEDKIT') {
    if (game.passengerRescued) return reject(game, 'The passenger has already been rescued.');
    if (!game.taken.has('MEDKIT')) return reject(game, 'You need the Medical Kit.');
    if (game.room !== 'F4-R1') return reject(game, 'The injured passenger is in F4-R1.');
    applyCost(game, RULES.costs.USE.energy, RULES.costs.USE.time);
    game.passengerRescued = true;
    game.score += RULES.scores.PASSENGER;
    resolveDefeat(game);
    return accept(game, 'Passenger treated and rescued. +100 points.', 'success');
  }

  if (itemId === 'CAT_CARRIER') {
    if (game.catSecured) return reject(game, 'The cat is already safe in the carrier.');
    if (!game.taken.has('CAT_CARRIER')) return reject(game, 'You need the Cat Carrier.');
    if (game.room !== 'F3-R3') return reject(game, 'The cat is in F3-R3.');
    applyCost(game, RULES.costs.USE.energy, RULES.costs.USE.time);
    game.catSecured = true;
    game.score += RULES.scores.CAT;
    resolveDefeat(game);
    return accept(game, 'Cat secured in the carrier. +100 points.', 'success');
  }

  if (itemId === 'CABINET') {
    if (game.cabinetUnlocked) return reject(game, 'The security cabinet is already open.');
    if (game.room !== 'F5-R1') return reject(game, 'The security cabinet is in F5-R1.');
    if (clueCount(game) < 3) return reject(game, `The keypad needs all three clues. You have ${clueCount(game)} of 3 (${clueCode(game)}).`);
    const code = Number(argument);
    if (!Number.isInteger(code) || code !== RULES.cabinetCode) return reject(game, 'The keypad flashes red. Incorrect code.');
    applyCost(game, RULES.costs.USE.energy, RULES.costs.USE.time);
    game.cabinetUnlocked = true;
    game.score += RULES.scores.CABINET;
    resolveDefeat(game);
    return accept(game, 'Cabinet unlocked. +30 points. A Train Key is inside.', 'success');
  }

  if (itemId === 'TRAIN_KEY') return board(game, building);
  return reject(game, 'That item cannot be used right now.');
}

export function board(game, building) {
  const blocked = ensurePlaying(game);
  if (blocked) return blocked;
  if (game.trainBoarded) return reject(game, 'You have already boarded the train.');
  if (game.room !== 'F5-R2') return reject(game, 'The train waits at F5-R2.');
  if (!game.taken.has('TRAIN_KEY')) return reject(game, 'The train is locked. You need the Train Key.');
  if (!game.passengerRescued) return reject(game, 'You cannot leave without the injured passenger.');
  if (!game.catSecured) return reject(game, 'The cat is still loose in F3-R3.');
  if (!game.fuseInstalled) return reject(game, 'The train has no power. Install the Fuse first.');

  applyCost(game, RULES.costs.USE.energy, RULES.costs.USE.time);
  game.trainBoarded = true;
  game.score += RULES.scores.BOARD;
  const full = game.taken.has('MASTER_KEY') &&
    clueCount(game) === 3 &&
    game.cabinetUnlocked &&
    game.taken.has('TRAIN_KEY') &&
    game.passengerRescued &&
    game.catSecured &&
    game.fuseInstalled &&
    game.taken.has('LIFT_PASS') &&
    game.trainBoarded;
  if (full) game.score += RULES.scores.FULL_MISSION;
  game.result = 'victory';
  return accept(game, full
    ? `Perfect rescue. Everyone is aboard the last train. Final score ${game.score}/${RULES.maxScore}.`
    : `You board the last train with the passenger and cat. Final score ${game.score}/${RULES.maxScore}.`, 'success');
}

export function objectiveList(game) {
  return [
    { id: 'key', label: 'Master Key', done: game.taken.has('MASTER_KEY') },
    { id: 'clues', label: `Clue digits ${clueCode(game)}`, done: clueCount(game) === 3 },
    { id: 'fuse', label: 'Fuse installed', done: game.fuseInstalled },
    { id: 'pass', label: 'Lift Pass', done: game.taken.has('LIFT_PASS') },
    { id: 'passenger', label: 'Passenger rescued', done: game.passengerRescued },
    { id: 'cat', label: 'Cat secured', done: game.catSecured },
    { id: 'cabinet', label: 'Cabinet unlocked', done: game.cabinetUnlocked },
    { id: 'trainKey', label: 'Train Key', done: game.taken.has('TRAIN_KEY') },
    { id: 'board', label: 'Train boarded', done: game.trainBoarded },
  ];
}
