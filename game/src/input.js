// Mouse + keyboard input. The toolbar lives at the top of the canvas; the
// build area is below it. Dragging places beams, planks and ropes between
// two grid-snapped points; clicking drops balls and wheels; the eraser
// removes the part under the cursor. Keys 1-6 pick tools, Space runs the
// test, G gusts, Q starts a quake, C clears, Esc cancels a drag.
export const TOOLBAR_H = 64;
export const BUILD_TOP = 72;

export function makeInput() {
  return {
    tool: 'beam',
    mouse: { x: 0, y: 0, down: false },
    drag: null, // { x0, y0 } in world coords while placing a drag part
    hoverPart: null,
    keys: {},
  };
}

export function canvasPos(canvas, clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (clientX - r.left) * (canvas.width / r.width),
    y: (clientY - r.top) * (canvas.height / r.height),
  };
}

// Toolbar buttons are laid out by render.js; this is the shared geometry.
export function toolbarButtons(width) {
  const tools = ['beam', 'plank', 'ball', 'wheel', 'rope', 'anchor', 'eraser'];
  const buttons = [];
  let x = 208; // clear of the TINKERWORKS title on the left
  for (const t of tools) {
    buttons.push({ id: t, x, y: 10, w: 78, h: 44, kind: 'tool' });
    x += 84;
  }
  const actions = [
    { id: 'test', label: '▶ TEST', w: 86 },
    { id: 'gust', label: '💨 GUST', w: 86 },
    { id: 'quake', label: '🌋 QUAKE', w: 92 },
    { id: 'clear', label: '✕ CLEAR', w: 86 },
  ];
  x = width - 12;
  for (let i = actions.length - 1; i >= 0; i -= 1) {
    x -= actions[i].w;
    buttons.push({ id: actions[i].id, x, y: 10, w: actions[i].w, h: 44, kind: 'action', label: actions[i].label });
    x -= 8;
  }
  return buttons;
}

export function buttonAt(buttons, x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
