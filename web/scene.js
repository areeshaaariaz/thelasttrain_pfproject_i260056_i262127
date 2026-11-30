import { linksFrom, visibleItemsInRoom } from './engine.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LINK_COLORS = {
  DOOR: '#56d6d0',
  WINDOW: '#83b7ff',
  STAIR: '#ffc56e',
  LOCKED: '#ff9f7f',
  LIFT1: '#b49cff',
  LIFT2: '#d38cff',
  WALL: '#ff7f86',
};
const LINK_LABELS = {
  DOOR: 'D',
  WINDOW: 'W',
  STAIR: 'S',
  LOCKED: 'L',
  LIFT1: 'L1',
  LIFT2: 'L2',
  WALL: '#',
};

function svgElement(tag, attributes = {}, text = '') {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text) element.textContent = text;
  return element;
}

function addDefs(svg) {
  const defs = svgElement('defs');
  const pattern = svgElement('pattern', {
    id: 'room-grid',
    width: 32,
    height: 32,
    patternUnits: 'userSpaceOnUse',
  });
  pattern.append(
    svgElement('path', { d: 'M 32 0 L 0 0 0 32', fill: 'none', stroke: '#83b7ff', 'stroke-opacity': 0.07, 'stroke-width': 1 }),
  );
  defs.append(pattern);

  const floorGradient = svgElement('linearGradient', { id: 'floor-gradient', x1: 0, y1: 0, x2: 1, y2: 1 });
  floorGradient.append(
    svgElement('stop', { offset: '0%', 'stop-color': '#14283f' }),
    svgElement('stop', { offset: '100%', 'stop-color': '#0a192b' }),
  );
  defs.append(floorGradient);

  const glow = svgElement('filter', { id: 'player-glow', x: '-80%', y: '-80%', width: '260%', height: '260%' });
  glow.append(svgElement('feGaussianBlur', { stdDeviation: 5, result: 'blur' }));
  const merge = svgElement('feMerge');
  merge.append(svgElement('feMergeNode', { in: 'blur' }), svgElement('feMergeNode', { in: 'SourceGraphic' }));
  glow.append(merge);
  defs.append(glow);
  svg.append(defs);
}

function sideForLink(room, target) {
  if (target.floor < room.floor) return 'top';
  if (target.floor > room.floor) return 'bottom';
  if (target.slot < room.slot) return 'left';
  return 'right';
}

function drawRoomShell(svg, room, links) {
  const shell = svgElement('g', { 'aria-hidden': 'true' });
  shell.append(
    svgElement('rect', { x: 34, y: 28, width: 412, height: 244, rx: 18, fill: '#050d18', stroke: '#27405c', 'stroke-width': 2 }),
    svgElement('rect', { x: 46, y: 40, width: 388, height: 220, rx: 10, fill: 'url(#floor-gradient)' }),
    svgElement('rect', { x: 46, y: 40, width: 388, height: 220, rx: 10, fill: 'url(#room-grid)' }),
  );

  const wallRects = [
    { x: 34, y: 28, width: 412, height: 14, rx: 7 },
    { x: 34, y: 258, width: 412, height: 14, rx: 7 },
    { x: 34, y: 28, width: 14, height: 244, rx: 7 },
    { x: 432, y: 28, width: 14, height: 244, rx: 7 },
  ];
  for (const rect of wallRects) {
    shell.append(svgElement('rect', { ...rect, fill: '#21364f', stroke: '#36516f', 'stroke-width': 1 }));
  }

  const grouped = new Map();
  for (const link of links) {
    const target = room && buildingRoom(link.target);
    if (!target) continue;
    const side = sideForLink(room, target);
    if (!grouped.has(side)) grouped.set(side, []);
    grouped.get(side).push(link);
  }

  for (const [side, sideLinks] of grouped) {
    const traversable = sideLinks.filter((link) => link.type !== 'WALL');
    const span = side === 'top' || side === 'bottom' ? 388 : 220;
    const start = side === 'top' || side === 'bottom' ? 46 : 40;
    const gapWidth = side === 'top' || side === 'bottom' ? 54 : 48;
    const step = traversable.length > 1 ? 104 : 0;

    traversable.forEach((link, index) => {
      const center = start + span / 2 + (index - (traversable.length - 1) / 2) * step;
      const color = LINK_COLORS[link.type];
      if (side === 'top' || side === 'bottom') {
        const y = side === 'top' ? 28 : 258;
        shell.append(
          svgElement('rect', { x: center - gapWidth / 2, y, width: gapWidth, height: 14, fill: '#0a192b' }),
          svgElement('rect', { x: center - gapWidth / 2 + 3, y: side === 'top' ? 39 : 257, width: gapWidth - 6, height: 4, rx: 2, fill: color, 'fill-opacity': 0.8 }),
          svgElement('text', { x: center, y: side === 'top' ? 21 : 287, fill: color, 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 700, 'text-anchor': 'middle' }, LINK_LABELS[link.type]),
        );
      } else {
        const x = side === 'left' ? 34 : 432;
        shell.append(
          svgElement('rect', { x, y: center - gapWidth / 2, width: 14, height: gapWidth, fill: '#0a192b' }),
          svgElement('rect', { x: side === 'left' ? 45 : 431, y: center - gapWidth / 2 + 3, width: 4, height: gapWidth - 6, rx: 2, fill: color, 'fill-opacity': 0.8 }),
          svgElement('text', { x: side === 'left' ? 22 : 458, y: center + 3, fill: color, 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 700, 'text-anchor': 'middle' }, LINK_LABELS[link.type]),
        );
      }
    });
  }

  for (const link of sideLinksForWall(grouped)) {
    const target = buildingRoom(link.target);
    const side = sideForLink(room, target);
    const x = side === 'left' ? 41 : side === 'right' ? 439 : 240;
    const y = side === 'top' ? 35 : side === 'bottom' ? 265 : 150;
    shell.append(
      svgElement('circle', { cx: x, cy: y, r: 11, fill: '#4a222b', stroke: '#ff7f86', 'stroke-width': 1.5 }),
      svgElement('path', { d: `M ${x - 4} ${y - 4} L ${x + 4} ${y + 4} M ${x + 4} ${y - 4} L ${x - 4} ${y + 4}`, stroke: '#ff7f86', 'stroke-width': 2, 'stroke-linecap': 'round' }),
    );
  }

  svg.append(shell);
}

let buildingReference = null;

function buildingRoom(id) {
  return buildingReference?.roomById.get(id) || null;
}

function sideLinksForWall(grouped) {
  const walls = [];
  for (const links of grouped.values()) walls.push(...links.filter((link) => link.type === 'WALL'));
  return walls;
}

function drawPlayer(svg) {
  const group = svgElement('g', { class: 'scene-player', transform: 'translate(240 166)', filter: 'url(#player-glow)', 'aria-hidden': 'true' });
  group.append(
    svgElement('ellipse', { cx: 0, cy: 28, rx: 24, ry: 8, fill: '#56d6d0', 'fill-opacity': 0.13 }),
    svgElement('circle', { cx: 0, cy: -19, r: 11, fill: '#9ff4ed', stroke: '#07111f', 'stroke-width': 3 }),
    svgElement('rect', { x: -14, y: -5, width: 28, height: 31, rx: 11, fill: '#56d6d0', stroke: '#07111f', 'stroke-width': 3 }),
    svgElement('path', { d: 'M -8 27 L -10 38 M 8 27 L 10 38', stroke: '#07111f', 'stroke-width': 6, 'stroke-linecap': 'round' }),
    svgElement('path', { d: 'M -13 3 L -23 14 M 13 3 L 23 14', stroke: '#56d6d0', 'stroke-width': 6, 'stroke-linecap': 'round' }),
  );
  svg.append(group);
  svg.append(svgElement('text', { x: 240, y: 222, fill: '#8cece6', 'font-size': 10, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle', 'letter-spacing': 2 }, 'YOU'));
}

function drawItemToken(svg, item, x, y, index) {
  const group = svgElement('g', { class: 'scene-item', transform: `translate(${x} ${y})`, style: `animation-delay:${index * 90}ms`, 'aria-hidden': 'true' });
  group.append(
    svgElement('circle', { cx: 0, cy: 0, r: 22, fill: '#10273b', stroke: '#ffc56e', 'stroke-opacity': 0.5, 'stroke-width': 1.5 }),
    svgElement('circle', { cx: 0, cy: 0, r: 16, fill: '#ffc56e', 'fill-opacity': 0.09 }),
    svgElement('text', { x: 0, y: 6, fill: '#ffc56e', 'font-size': 19, 'font-family': 'Consolas, monospace', 'font-weight': 900, 'text-anchor': 'middle' }, item.symbol),
  );
  const title = svgElement('title');
  title.textContent = item.name;
  group.append(title);
  svg.append(group);
}

function drawCat(svg, secured, x, y) {
  const group = svgElement('g', { transform: `translate(${x} ${y})`, 'aria-hidden': 'true' });
  if (secured) {
    group.append(
      svgElement('rect', { x: -30, y: -22, width: 60, height: 48, rx: 10, fill: '#173c42', stroke: '#7ee2a8', 'stroke-width': 2 }),
      svgElement('path', { d: 'M -30 -8 L -39 -2 L -30 5 M 30 -8 L 39 -2 L 30 5', fill: 'none', stroke: '#7ee2a8', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      svgElement('path', { d: 'M -12 -25 L -16 -38 L -4 -30 M 12 -25 L 16 -38 L 4 -30', fill: '#b49cff', stroke: '#07111f', 'stroke-width': 2 }),
      svgElement('circle', { cx: 0, cy: -12, r: 15, fill: '#b49cff' }),
      svgElement('circle', { cx: -5, cy: -13, r: 2, fill: '#07111f' }),
      svgElement('circle', { cx: 5, cy: -13, r: 2, fill: '#07111f' }),
      svgElement('path', { d: 'M -3 -7 L 0 -5 L 3 -7', fill: 'none', stroke: '#07111f', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
      svgElement('text', { x: 0, y: 33, fill: '#7ee2a8', 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle' }, 'SAFE'),
    );
  } else {
    group.append(
      svgElement('ellipse', { cx: 0, cy: 14, rx: 24, ry: 15, fill: '#b49cff', 'fill-opacity': 0.85 }),
      svgElement('path', { d: 'M -17 2 C -35 10 -34 28 -20 31', fill: 'none', stroke: '#b49cff', 'stroke-width': 7, 'stroke-linecap': 'round' }),
      svgElement('path', { d: 'M -13 -12 L -16 -29 L -3 -20 M 13 -12 L 16 -29 L 3 -20', fill: '#b49cff', stroke: '#07111f', 'stroke-width': 2 }),
      svgElement('circle', { cx: 0, cy: -4, r: 18, fill: '#b49cff' }),
      svgElement('ellipse', { cx: -7, cy: -6, rx: 3, ry: 4, fill: '#07111f' }),
      svgElement('ellipse', { cx: 7, cy: -6, rx: 3, ry: 4, fill: '#07111f' }),
      svgElement('path', { d: 'M -3 2 L 0 5 L 3 2', fill: '#ff9fbf' }),
      svgElement('text', { x: 0, y: 43, fill: '#c9b8ff', 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle' }, 'CAT'),
    );
  }
  svg.append(group);
}

function drawPassenger(svg, rescued, x, y) {
  const color = rescued ? '#7ee2a8' : '#ff7f86';
  const group = svgElement('g', { transform: `translate(${x} ${y})`, 'aria-hidden': 'true' });
  group.append(
    svgElement('ellipse', { cx: 0, cy: 31, rx: 26, ry: 8, fill: color, 'fill-opacity': 0.1 }),
    svgElement('circle', { cx: 0, cy: -20, r: 11, fill: rescued ? '#9ff4c7' : '#ffb0b5', stroke: '#07111f', 'stroke-width': 3 }),
    svgElement('rect', { x: -15, y: -6, width: 30, height: 31, rx: 12, fill: color, 'fill-opacity': 0.82, stroke: '#07111f', 'stroke-width': 3 }),
    svgElement('path', { d: 'M -8 25 L -11 37 M 8 25 L 11 37', stroke: '#07111f', 'stroke-width': 6, 'stroke-linecap': 'round' }),
    svgElement('rect', { x: -7, y: -1, width: 14, height: 14, rx: 3, fill: '#fff4f4' }),
    svgElement('path', { d: 'M 0 2 L 0 10 M -4 6 L 4 6', stroke: '#ff7f86', 'stroke-width': 3 }),
    svgElement('text', { x: 0, y: 52, fill: color, 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle' }, rescued ? 'RESCUED' : 'INJURED'),
  );
  svg.append(group);
}

function drawPanel(svg, powered, x, y) {
  const color = powered ? '#7ee2a8' : '#ffc56e';
  const group = svgElement('g', { transform: `translate(${x} ${y})`, 'aria-hidden': 'true' });
  group.append(
    svgElement('rect', { x: -34, y: -24, width: 68, height: 48, rx: 8, fill: '#132b3f', stroke: '#3b5875', 'stroke-width': 2 }),
    svgElement('rect', { x: -25, y: -15, width: 50, height: 20, rx: 4, fill: '#07111f', stroke: color, 'stroke-opacity': 0.65 }),
    svgElement('path', { d: 'M -17 -5 L -10 -5 L -6 -11 L 1 1 L 7 -8 L 18 -5', fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    svgElement('circle', { cx: -16, cy: 14, r: 3, fill: color }),
    svgElement('circle', { cx: -5, cy: 14, r: 3, fill: color, 'fill-opacity': 0.45 }),
    svgElement('circle', { cx: 6, cy: 14, r: 3, fill: color, 'fill-opacity': 0.45 }),
    svgElement('text', { x: 0, y: 39, fill: color, 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle' }, powered ? 'POWERED' : 'PANEL'),
  );
  svg.append(group);
}

function drawCabinet(svg, open, x, y) {
  const color = open ? '#7ee2a8' : '#b49cff';
  const group = svgElement('g', { transform: `translate(${x} ${y})`, 'aria-hidden': 'true' });
  group.append(
    svgElement('rect', { x: -29, y: -35, width: 58, height: 70, rx: 8, fill: '#17263e', stroke: '#4b4a78', 'stroke-width': 2 }),
    svgElement('rect', { x: -20, y: -26, width: 40, height: 17, rx: 4, fill: '#07111f', stroke: color, 'stroke-opacity': 0.7 }),
    svgElement('text', { x: 0, y: -14, fill: color, 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle' }, open ? 'OPEN' : '427'),
    svgElement('circle', { cx: 15, cy: 9, r: 4, fill: color }),
    svgElement('path', { d: 'M -16 9 L 6 9 M -16 19 L 6 19', stroke: '#5e6485', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgElement('text', { x: 0, y: 48, fill: color, 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 800, 'text-anchor': 'middle' }, 'CABINET'),
  );
  svg.append(group);
}

function itemPosition(index, total, item) {
  if (item.id === 'PANEL') return { x: 240, y: 82 };
  if (item.id === 'CABINET') return { x: 376, y: 91 };
  if (item.id === 'TRAIN_KEY') return { x: 315, y: 150 };
  if (item.id === 'CAT') return { x: 105, y: 178 };
  if (item.id === 'PASSENGER') return { x: 374, y: 177 };
  const positions = [
    { x: 105, y: 92 },
    { x: 372, y: 92 },
    { x: 105, y: 224 },
    { x: 372, y: 224 },
    { x: 240, y: 105 },
    { x: 240, y: 230 },
  ];
  return positions[index % positions.length];
}

export function renderRoomScene(container, building, game) {
  if (!container) return;
  buildingReference = building;
  container.replaceChildren();
  const room = game.room ? building.roomById.get(game.room) : null;
  if (!room) {
    const empty = document.createElement('div');
    empty.className = 'scene-empty';
    empty.textContent = 'Choose a starting room to enter the live scene.';
    container.append(empty);
    return;
  }

  const svg = svgElement('svg', {
    viewBox: '0 0 480 300',
    role: 'img',
    'aria-label': `Live top-down view of ${room.id}, ${room.name}`,
  });
  const title = svgElement('title');
  title.textContent = `${room.name}. Player position, room exits, items, and mission characters.`;
  svg.append(title);
  addDefs(svg);

  svg.append(
    svgElement('rect', { x: 0, y: 0, width: 480, height: 300, rx: 16, fill: '#07111f' }),
    svgElement('circle', { cx: 240, cy: 150, r: 126, fill: '#56d6d0', 'fill-opacity': 0.025 }),
  );
  drawRoomShell(svg, room, linksFrom(building, room.id));

  const visible = visibleItemsInRoom(building, game);
  const drawable = visible.filter((item) => !game.taken.has(item.id) || ['ENTITY', 'FIXED'].includes(item.class));
  let tokenIndex = 0;
  for (const item of drawable) {
    const position = itemPosition(tokenIndex, drawable.length, item);
    if (item.id === 'CAT') drawCat(svg, game.catSecured, position.x, position.y);
    else if (item.id === 'PASSENGER') drawPassenger(svg, game.passengerRescued, position.x, position.y);
    else if (item.id === 'PANEL') drawPanel(svg, game.fuseInstalled, position.x, position.y);
    else if (item.id === 'CABINET') drawCabinet(svg, game.cabinetUnlocked, position.x, position.y);
    else if (!game.taken.has(item.id)) drawItemToken(svg, item, position.x, position.y, tokenIndex);
    tokenIndex++;
  }

  drawPlayer(svg);
  svg.append(
    svgElement('text', { x: 54, y: 67, fill: '#91a4bd', 'font-size': 10, 'font-family': 'Consolas, monospace', 'font-weight': 700, 'letter-spacing': 1.5 }, room.id),
    svgElement('text', { x: 42, y: 286, fill: '#647a96', 'font-size': 9, 'font-family': 'Consolas, monospace', 'font-weight': 700 }, 'LIVE'),
    svgElement('circle', { cx: 25, cy: 282, r: 3, fill: '#7ee2a8' }),
  );
  container.append(svg);
}
