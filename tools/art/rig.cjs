// Coordinates are in the 100-unit drawing space, y down, looking to the right.
const { path: p, circle: dot, rect: box, ring, line, group, repeat, grad } = require('./vector.cjs');
const tau = 2 * Math.PI;
const sin = Math.sin,
    cos = Math.cos;
const mix = (a, b, t) => a + (b - a) * t;
const shade = (color, gain) =>
    '#' +
    [1, 3, 5]
        .map(i =>
            Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * gain))
                .toString(16)
                .padStart(2, '0')
        )
        .join('');
const move = (s, x, y) => group(s, 'translate(' + x + ' ' + y + ')');
const turn = (s, x, y, degrees) => group(s, 'rotate(' + degrees + ' ' + x + ' ' + y + ')');
const poly = (v, color, opacity = 1) => p('M' + v.join(' ') + 'Z', color, 'none', 0, opacity);
const defs =
    grad('glass', ['#354559', '#121c2d', '#0d1523'], 0.4, 1) +
    grad('steel', ['#5d7086', '#334559', '#202c3f'], 0.3, 1) +
    grad('pearl', ['#fff8ed', '#d7d5d0', '#95a0ae'], 0.18, 1) +
    grad('plate', ['#f76655', '#c63347', '#752137'], 0.8, 1) +
    grad('core', ['#fff6ae', '#ff9453', '#ff3f3e'], 0.6, 1);
const glass = 'url(#glass)',
    steel = 'url(#steel)',
    pearl = 'url(#pearl)';
const black = '#152236',
    cyan = '#34efe9',
    pale = '#fff7eb',
    dark = '#243147';
const led = (x, y, w, h, c = cyan) =>
    box(x - 1, y - 1, w + 2, h + 2, 1, c, 'none', 0, 0.19) +
    box(x, y, w, h, 0.6, c) +
    box(x + 0.7, y + 0.2, w * 0.68, h * 0.35, 0.4, pale, 'none', 0, 0.78);

// Solve for an anatomical hinge in the plane of the two links. Clamp at full reach.
function joint(a, b, upper, lower, side) {
    const x = b[0] - a[0],
        y = b[1] - a[1],
        d = Math.max(0.001, Math.hypot(x, y));
    const along = Math.min(upper, Math.max(0, (upper * upper + d * d - lower * lower) / (2 * d)));
    const lift = side * Math.sqrt(Math.max(0, upper * upper - along * along));
    return [a[0] + (along * x + lift * y) / d, a[1] + (along * y - lift * x) / d];
}

// A faceted, tapered segment, specified at its two joint centers.
function link(a, b, w, h, color, light = 1.17) {
    const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
    const segment =
        poly(
            [
                -w * 0.4,
                -w * 0.42,
                0,
                -w,
                len * 0.66,
                -h,
                len,
                -h * 0.7,
                len + h * 0.25,
                h * 0.65,
                len * 0.62,
                h,
                0,
                w * 0.82,
                -w * 0.4,
                w * 0.48,
            ],
            color
        ) +
        poly([0, -w, len * 0.66, -h, len, -h * 0.7, len * 0.52, -h * 0.35, -w * 0.25, -w * 0.31], shade(color, light)) +
        poly(
            [0, w * 0.27, len + h * 0.25, h * 0.23, len + h * 0.25, h * 0.65, len * 0.62, h, 0, w * 0.82],
            shade(color, 0.71)
        );
    return move(turn(segment, 0, 0, (Math.atan2(dy, dx) * 180) / Math.PI), a[0], a[1]);
}

// The toe stays fixed in world space during the support half of each stride.
function gait(phase) {
    const f = ((phase % 1) + 1) % 1;
    if (f < 0.5) return { x: 1 - 4 * f, lift: 0, toe: 0 };
    const t = (f - 0.5) * 2;
    return { x: -cos(Math.PI * t), lift: sin(Math.PI * t), toe: sin(tau * t) };
}
module.exports = {
    p,
    dot,
    box,
    ring,
    line,
    group,
    repeat,
    grad,
    tau,
    sin,
    cos,
    mix,
    shade,
    move,
    turn,
    poly,
    defs,
    glass,
    steel,
    pearl,
    black,
    cyan,
    pale,
    dark,
    led,
    joint,
    link,
    gait,
};
