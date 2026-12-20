const rolePaint = {
  rack: 0x426577,
  engineering: 0x956941,
  aisle: 0x547259
};

const ventPaint = { supply: 0x36768b, return: 0xb16c41 };

function markRole(batch, x, z, role, color) {
  const y = .036;
  for (const side of [-1, 1]) {
    const edgeX = x + side * .99;
    if (role === 'aisle') {
      for (const dz of [-.50, -.17, .17, .50]) {
        batch.box(color, edgeX, y, z + dz, .031, .004, .21);
      }
    } else {
      for (const end of [-1, 1]) {
        batch.box(color, edgeX, y, z + end * .49, .031, .004, .34);
        batch.box(color, edgeX - side * .155, y, z + end * .65, .34, .004, .031);
      }
    }
  }
}

function markVent(batch, x, z, role, color, emphasis) {
  batch.box(0x38474b, x, .024, z, .59, .009, .54);
  for (let i = -4; i <= 4; i++) {
    batch.box(0x758186, x + i * .058, .031, z, .023, .004, .46);
  }
  const accent = emphasis ? color : 0x64787b;
  for (const edge of [-1, 1]) {
    batch.box(accent, x, .036, z + edge * .249, .575, .004, .023);
    batch.box(accent, x + edge * .275, .036, z, .023, .004, .48);
  }
  if (emphasis && role === 'return') {
    batch.box(accent, x, .036, z, .55, .004, .024);
  }
}

export function floorPlanMarkings(batch, slots, layout, plan, { view, editing } = {}) {
  const columns = layout?.columns;
  if (!plan || !slots?.length || !Number.isInteger(columns) || columns < 1) return;
  const emphasis = editing || ['heat', 'thermal', 'infra'].includes(view);
  if (emphasis) {
    for (const [key, role] of Object.entries(plan.roles ?? {})) {
      if (!/^(0|[1-9]\d*)$/.test(key) || !Object.hasOwn(rolePaint, role)) continue;
      const slot = slots[Number(key)];
      if (slot) markRole(batch, ...slot, role, rolePaint[role]);
    }
  }

  for (const [key, role] of Object.entries(plan.vents ?? {})) {
    const match = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(key);
    if (!match || !Object.hasOwn(ventPaint, role)) continue;
    const row = Number(match[1]);
    const column = Number(match[2]);
    if (column >= columns) continue;
    const i = row * columns + column;
    const slot = slots[i];
    const next = slots[i + columns];
    if (slot && next) markVent(batch, (slot[0] + next[0]) / 2, (slot[1] + next[1]) / 2, role, ventPaint[role], emphasis);
  }
}
