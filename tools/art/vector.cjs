// Cocos atlas primitives. Symbols share a 100-unit drawing grid and a consistent line weight.
const white = '#f1f6f7',
    aqua = '#64deed',
    amber = '#ffad61',
    mint = '#65e5bd';
const ink = '#0d1929',
    dim = '#8baac0',
    blue = '#77acff',
    red = '#ff7969';
const svg = (w, h, body, defs = '', box = '0 0 ' + w + ' ' + h) =>
    Buffer.from(
        `<svg width="${w}" height="${h}" viewBox="${box}" xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${body}</svg>`
    );
const rect = (x, y, w, h, r, c, stroke = 'none', sw = 0, op = 1) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${stroke}" stroke-width="${sw}" opacity="${op}"/>`;
const path = (d, fill = 'none', stroke = 'none', sw = 0, op = 1) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" opacity="${op}"/>`;
const line = (d, color = white, sw = 7, op = 1) => path(d, 'none', color, sw, op);
const circle = (x, y, r, c, stroke = 'none', sw = 0, op = 1) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="${sw}" opacity="${op}"/>`;
const ring = (x, y, r, c = white, sw = 6, op = 1) => circle(x, y, r, 'none', c, sw, op);
const grad = (id, colors, x = 0, y = 1) =>
    `<linearGradient id="${id}" x2="${x}" y2="${y}">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const group = (body, transform, op = 1) => `<g transform="${transform}" opacity="${op}">${body}</g>`;
const at = (body, x = 50, y = 50, scale = 1, rotation = 0, op = 1) =>
    group(body, `translate(${x} ${y}) rotate(${rotation}) scale(${scale}) translate(-50 -50)`, op);
const icon = (body, defs = '') => svg(200, 200, body, defs, '0 0 100 100');
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const hex = 'M50 6L88 28V72L50 94L12 72V28Z';
const compass = 'M50 3L58 42L92 50L58 58L50 97L42 58L8 50L42 42Z';
module.exports = {
    white,
    aqua,
    amber,
    mint,
    ink,
    dim,
    blue,
    red,
    svg,
    rect,
    path,
    line,
    circle,
    ring,
    grad,
    group,
    at,
    icon,
    repeat,
    hex,
    compass,
};
