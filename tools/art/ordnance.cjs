// Each family has its own silhouette. Flight trails point right in the atlas.
// A hot white center and translucent falloff stay legible on the blue terrain.
const { p, dot, box, ring, line, turn, move, repeat, poly, group, tau, sin, cos, grad, pale } = require('./rig.cjs');
const palettes = {
    solar: ['#ff662d', '#ffbd50', '#fff5af'],
    ice: ['#178eff', '#50eaff', '#dcffff'],
    violet: ['#8634e8', '#ed71ff', '#fff1fa'],
    ruby: ['#a61342', '#ff4d44', '#ffdb8b'],
    amber: ['#e58233', '#ffcb67', '#fff9cd'],
    haze: ['#817987', '#dbcfba', '#fffffa'],
    frost: ['#378dca', '#71dffd', '#edfbff'],
    emerald: ['#0aa98e', '#66f9d8', '#eaffef'],
    acid: ['#6a9636', '#c4e947', '#fff7b0'],
};
const lights = Object.entries(palettes)
    .map(
        ([key, c]) =>
            '<radialGradient id="' +
            key +
            '">' +
            [0, 0.23, 0.54, 1]
                .map(
                    (at, i) =>
                        `<stop offset="${at}" stop-color="${c[i > 1 ? 0 : 2 - i]}" stop-opacity="${[1, 0.82, 0.29, 0][i]}"/>`
                )
                .join('') +
            '</radialGradient>' +
            grad(key + 'Line', [c[0] + '00', c[0] + '88', c[1], c[2]], 1, 0)
    )
    .join('');
const glow = (x, y, w, h, id, op = 1) =>
    `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${h / 2}" fill="url(#${id})" opacity="${op}"/>`;
const around = (s, deg) => turn(s, 50, 50, deg);
const star = (x, y, w, h, c) =>
    poly(
        [
            x - w,
            y,
            x - w * 0.12,
            y - h * 0.15,
            x,
            y - h,
            x + w * 0.12,
            y - h * 0.15,
            x + w,
            y,
            x + w * 0.12,
            y + h * 0.15,
            x,
            y + h,
            x - w * 0.12,
            y + h * 0.15,
        ],
        c
    );
const arc = (r, start, length, c, width, op = 1) => {
    const a = start * tau,
        b = (start + length) * tau;
    return line(
        `M${50 + r * cos(a)} ${50 + r * sin(a)}A${r} ${r} 0 0 1 ${50 + r * cos(b)} ${50 + r * sin(b)}`,
        c,
        width,
        op
    );
};
function segments(n, r, spin, ratio, c, w, op = 1) {
    return repeat(n, i => arc(r, i / n + spin, ratio / n, c, w, op));
}
// A deterministic sequence of sparks with different launch velocities.
function sparks(t, n, c, extent = 43, offset = 0) {
    return repeat(n, i => {
        const j = i * 78.73 + offset,
            v = 0.69 + 0.29 * sin(j * 3.4);
        const r = extent * (0.18 + 0.77 * (1 - (1 - t) ** 2) * v);
        const tail = Math.max(2, r - (1 - t) * 13 * v);
        const thick = (2 + sin(i * 8)) * Math.sqrt(1 - t) + 0.3;
        return around(
            poly([50 + tail, 50, 50 + r, 50 - thick, 52 + r, 50, 50 + r, 50 + thick], c[(i % 2) + 1], 1 - t * 0.65),
            j
        );
    });
}

function muzzle(t, id) {
    const c = palettes[id],
        k = 1 - t * 0.87;
    return (
        glow(34, 50, 56 * k, 54 * k, id) +
        glow(54, 50, 88 * k, 33 * k, id, 0.76) +
        poly([26, 50, 41, 50 - 16 * k, 46, 50 - 8 * k, 37 + 60 * k, 50, 48, 50 + 9 * k, 34, 50 + 15 * k], c[1], 0.88) +
        star(38, 50, 29 * k, 38 * k, c[2]) +
        star(44, 50, 31 * k, 10 * k, pale) +
        repeat(6, i => {
            const a = i * 0.91 - 2.4,
                s = 13 + 17 * t + 9 * sin(i);
            return dot(37 + s * cos(a), 50 + s * sin(a), 1.1 + k, c[(i % 2) + 1]);
        })
    );
}

function impact(t, id, shock) {
    const c = palettes[id],
        r = 8 + 37 * (1 - (1 - t) ** 2),
        w = 1 - t;
    return (
        glow(50, 50, 2 * r, 2 * r, id, 0.37 + w * 0.5) +
        (shock
            ? ring(50, 50, r, c[1], w * 4 + 0.7, w * 0.9) + segments(6, r * 0.84, t * 0.25, 0.59, c[2], w * 2 + 1)
            : '') +
        repeat(9, i => {
            const angle = i * 40,
                rad = r * (0.58 + 0.18 * sin(i * 43));
            const s = w * (6 + 5 * (1 + sin(i * 11)));
            return around(
                dot(50 + rad, 50, s, c[0], 'none', 0, 0.8) + dot(50 + rad * 0.88, 50, s * 0.64, c[1], 'none', 0, 0.8),
                angle
            );
        }) +
        sparks(t, 15, c) +
        glow(50, 50, 64 * w, 61 * w, id) +
        star(50, 50, 42 * w, 31 * w, c[2])
    );
}
function stream(t, id, travel) {
    const c = palettes[id],
        flicker = sin(t * tau);
    const y = 50 + flicker * 2;
    const flare = travel ? 67 : 94;
    const length = 27 + 8 * sin(t * tau - 0.32);
    const ribbon = `M${flare - 1} 36L${flare - length * 0.9} 42L${flare - length * 0.56} 45L${flare - 2 * length} ${y}L${flare - length} 56L${flare - length * 1.3} 61L${flare} 64Z`;
    return (
        glow(50, 50, 98, 69, id, 0.65) +
        p(ribbon, 'url(#' + id + 'Line)') +
        poly([flare - length * 1.45, y, flare, 43, flare, 57], c[2]) +
        star(flare - 5, 50, 9, 15, pale) +
        (travel
            ? p('M63 39L75 44H86L98 50L86 56H75L63 61L66 50Z', '#263449') +
              p('M68 45H86L98 50L84 55H69Z', '#ffe6ba') +
              p('M85 45L98 50L85 55Z', '#ff6b35')
            : '')
    );
}
function flame(t, id, cone) {
    const c = palettes[id],
        h = t * tau;
    if (!cone)
        return (
            glow(50, 50, 92, 77, id) +
            repeat(5, i => {
                const a = i * 1.23 + h,
                    x = 54 + 17 * cos(a),
                    y = 50 + 16 * sin(a);
                return (
                    dot(x, y, 6 + 2 * cos(h * 2 + i), c[i % 2], 'none', 0, 0.91) +
                    poly([x, y - 6, x - 28 + 10 * sin(h), y - 9 * cos(3 * a), x, y + 7], c[0], 0.76)
                );
            }) +
            dot(55, 50, 13, c[2]) +
            star(60, 46, 25, 16, pale)
        );
    // Thin the edges of the fan so multiple streams can share one target.
    const tongue = (j, depth, color, alpha) => {
        const k = 1 - 0.32 * j * j,
            r = (45 + 49 * depth) * k;
        const drift = sin(4.7 * j + h * 2) * 4,
            spread = j * 38 * (0.35 + depth * 0.65);
        const x = 2 + r,
            y = 50 + spread + drift;
        const half = (1 - Math.abs(j) * 0.4) * (9 - 5 * depth);
        return p(
            `M3 50 Q${r * 0.41} ${50 + spread * 0.28 - half} ${x * 0.8} ${y - half}L${x * 0.71} ${y - half * 0.25}L${x} ${y}L${x * 0.8} ${y + half * 0.6}Q${r * 0.4} ${50 + spread * 0.38 + half} 3 50Z`,
            color,
            'none',
            0,
            alpha
        );
    };
    let out = glow(48, 50, 90, 72, 'solar', 0.46) + p('M1 50L69 3Q115 50 69 97Z', '#ff7533', 'none', 0, 0.086);
    for (let i = 0; i < 9; i++) {
        const lane = (i - 4) / 4,
            f = 0.8 + 0.2 * sin(h + i * 2.77);
        out += tongue(lane, f, '#ff6a22', 0.42) + tongue(lane * 0.76, f * 0.64, '#ffb143', 0.56);
    }
    for (let i = 0; i < 19; i++) {
        const s = (t + i * 0.382) % 1,
            j = sin(i * 7.7 + h);
        const x = (17 + 77 * s) * (1 - 0.26 * j * j),
            y = 50 + j * (5 + 35 * s);
        out += poly([x - 4, y - j * 2, x, y - 0.7, x + 3, y + j, x, y + 0.8], c[(i % 2) + 1], 1 - s * 0.58);
    }
    return out + glow(19, 50, 38, 19, id) + tongue(0.1, 0.28 + 0.16 * sin(h), c[2], 0.84);
}

function wave(t, id, kind) {
    const c = palettes[id],
        q = 1 - t,
        r = 8 + 37 * Math.sqrt(t),
        wide = kind === 'pulse';
    const n = kind === 'echo' ? 3 : kind === 'shock' ? 8 : 5;
    return (
        glow(50, 50, 84, 84, id, 0.38 * q) +
        ring(50, 50, r, c[0], q * 5 + 1, q * 0.71) +
        ring(50, 50, r - 1, c[2], 1.2 + q, q + 0.1) +
        segments(n, r * 0.76, t * 0.32, 0.68, c[1], q * 4 + 0.6) +
        repeat(n, i =>
            around(
                wide
                    ? poly([49, 48 - r, 51, 44 - r, 53, 50 - r, 51, 55 - r], c[2])
                    : poly([45, 54 - r, 50, 47 - r, 55, 54 - r, 50, 51 - r], c[1]),
                (360 * i) / n + 43 * t
            )
        ) +
        (wide ? arcs(t, 'ice', r) : sparks(t, n + 3, c, r, 15))
    );
}
function arcs(t, id, r = 40) {
    const c = palettes[id];
    const points = Array.from({ length: 22 }, (_, i) => {
        const f = (i / 21) * tau + t,
            d = r * (0.84 + 0.13 * sin(12 * i + t * 47));
        return [50 + d * cos(f), 50 + d * sin(f)];
    });
    const data = 'M' + points.map(k => k.join(' ')).join('L') + 'Z';
    return line(data, c[0], 4, 0.59) + line(data, c[2], 1.55);
}
function electric(t, chain) {
    const a = t * tau,
        c = palettes.ice;
    let main = 'M1 50',
        fork = '';
    for (let i = 1; i < 9; i++) {
        const x = (100 * i) / 9 + 3 * cos(i * 9 + a),
            y = 50 + (chain ? 24 : 10) * sin(i * 17 + a * 3) * (0.92 + 0.32 * cos(i * 4 - a));
        main += 'L' + x + ' ' + y;
        if (i % 3 === 1) fork += `M${x} ${y}l6 ${i % 2 ? -14 : 12}l5 4l7 -10`;
    }
    main += 'L99 50';
    return (
        glow(50, 50, 98, 78, 'ice', 0.37) +
        line(main, c[0], 14, 0.38) +
        line(fork, c[1], 3.2) +
        line(main, c[1], 7) +
        line(main, c[2], 2.6) +
        star(89, 50, 9, 21, pale)
    );
}
function orbital(t) {
    const q = 1 - t,
        r = 22 + 21 * sin(t * Math.PI * 0.79);
    return (
        glow(50, 50, r * 2, r * 2, 'ice') +
        ring(50, 50, r, '#38cafa', 4 * q + 1) +
        segments(3, r * 0.9, t * 0.82, 0.83, '#f5fffd', 2) +
        segments(12, r * 0.74, -t * 0.5, 0.61, '#a3fbff', 4) +
        repeat(4, i => around(p(`M44 4L50 ${14 + q * 15}L56 4L50 8Z`, '#ddffff'), i * 90)) +
        star(50, 50, r, r, '#d8ffff') +
        sparks(t, 18, palettes.ice)
    );
}
function lock(t, execute) {
    const r = 42 - 16 * Math.sqrt(t),
        c = palettes.violet;
    return (
        glow(50, 50, 90, 90, 'violet', 0.28) +
        segments(4, r, t * 0.25 + 0.037, 0.72, c[1], 2) +
        repeat(4, i =>
            around(
                line(`M${63 - r} ${52 - r}L${52 - r} ${52 - r}V${62 - r}`, c[2], 4) +
                    poly([46, 50 - r, 50, 57 - r, 54, 50 - r], c[1]),
                i * 90
            )
        ) +
        (execute ? around(star(50, 50, 49, 36, c[1]) + star(50, 50, 48, 34, c[2]), -45) : dot(50, 50, 3, c[2]))
    );
}
function column(t) {
    const drift = sin(t * tau - 0.32) * 5;
    return (
        group(
            box(0, 0, 100, 100, 0, 'url(#iceLine)') +
                repeat(6, i => box(16 + i * 7 + drift, 0, 0.8 + (i % 3), 100, 0, '#72ffff', 'none', 0, 0.86)),
            'scale(0.5 1)'
        ) +
        group(
            box(0, 0, 100, 100, 0, 'url(#iceLine)') +
                repeat(5, i => box(14 + i * 10 - drift, 0, 1 + (i % 3), 100, 0, '#72ffff', 'none', 0, 0.8)),
            'translate(100 0) scale(-0.5 1)'
        ) +
        box(44 - drift * 0.45, 0, 12 + drift, 100, 0, pale)
    );
}
function bite(t) {
    const c = palettes.ruby,
        gap = 4 + 19 * (1 - Math.sin((Math.min(1, t * 1.9) * Math.PI) / 2));
    const fang =
        poly([15, 0, 31, -8, 50, -9, 80, 0, 66, -1, 62, 11, 55, -3, 42, -4, 38, 8, 32, -3], c[1], 1 - 0.45 * t) +
        p('M32 -3L38 8L42 -4L37 1ZM55 -3L62 11L66 -1L62 4Z', c[2]);
    return (
        glow(50, 50, 70, 62, 'ruby', 0.48) +
        move(fang, 0, 50 - gap) +
        move(group(fang, 'scale(1 -1)'), 4, 50 + gap) +
        (t > 0.15 ? sparks(t, 8, c, 35) + star(52, 50, 28 * (1 - t), 21 * (1 - t), c[2]) : '')
    );
}
function venom(t) {
    const c = palettes.acid,
        splash = Math.max(0, 2 * t - 0.68);
    const tail = 13 + 15 * t;
    return (
        glow(48, 50, 91, 72, 'acid', 0.7) +
        poly([tail, 47, 52, 36, 66, 49, 56, 62], c[0], 0.87) +
        dot(56, 50, 13 - 5 * splash, c[1]) +
        dot(58, 46, 6, c[2]) +
        repeat(7, i => {
            const a = i * 2.4,
                d = (12 + 22 * splash) * (1 + 0.21 * sin(i));
            const x = 48 + d * cos(a),
                y = 50 + d * sin(a) + 5 * splash * splash;
            return dot(x, y, 5 - 2 * splash, c[1]) + dot(x + 0.8, y - 1.3, 2.3 - splash, c[2]);
        })
    );
}
function slash(t, id, count) {
    const c = palettes[id];
    return (
        glow(50, 50, 90, 85, id, 0.42) +
        repeat(count, i => {
            const x = 6 + i * 7,
                y = 16 + (count - i) * 8;
            const d = `M${x} ${y + 35 * t}Q${44 + 2 * i} ${y - 40 * t} ${94 - i * 5} ${y + 17}Q${39 + i * 3} ${y - 21 * t + 13} ${x} ${y + 35 * t}Z`;
            return p(d, c[i % 2], c[2], 1.2, 1 - 0.58 * t);
        }) +
        sparks(t, 7, c, 38)
    );
}
function split(t, id, eggs) {
    const c = palettes[id];
    return (
        glow(50, 50, 94, 91, id, 0.5 * (1 - t)) +
        repeat(eggs ? 4 : 7, i => {
            const h = 28 - 24 * t;
            const s = 1 - 0.4 * t;
            const shard = eggs
                ? dot(50, h, 8 * s, c[0]) + dot(49, h - 1, 6 * s, c[1]) + dot(46, h, 2.3 * s, c[2])
                : poly([44, h + 9, 47, h, 56, h + 6, 55, h + 18, 48, h + 15], c[0]) +
                  line(`M47 ${h + 1}L54 ${h + 6}`, c[2], 2.3);
            return around(shard, i * (eggs ? 90 : 51) + 15 * t);
        }) +
        sparks(t, 12, c)
    );
}
function effect(name, i, n) {
    const t = i / n,
        phase = t * tau;
    switch (name) {
        case 'brass':
            return muzzle(t, 'amber');
        case 'plasma':
            return muzzle(t, 'ice');
        case 'cinder':
            return flame(t, 'solar', false);
        case 'napalm':
            return impact(t, 'solar', false) + sparks(t, 18, palettes.ruby, 39);
        case 'cone':
            return flame(t, 'solar', true);
        case 'heatwave':
            return repeat(3, i => {
                const r = 14 + i * 26 + 20 * t;
                return line(
                    `M${r} ${50 - r * 0.45} Q${r * 1.4} 50 ${r} ${50 + r * 0.45}`,
                    i === 2 ? '#ff6554' : '#ffec9e',
                    4 - i,
                    0.85
                );
            });
        case 'fracture':
            return split(t, 'solar', false);
        case 'missile':
            return stream(t, 'solar', true);
        case 'cluster':
            return repeat(5, i =>
                around(group(impact(t, 'amber', false), 'translate(34 ' + (27 - 19 * t) + ') scale(.32)'), i * 72 + 17)
            );
        case 'flak':
            return wave(t, 'frost', 'flak') + star(50, 50, 40 * (1 - t), 30 * (1 - t), '#e4ffff');
        case 'pulse':
            return wave(t, 'ice', name);
        case 'siege':
            return impact(t, 'amber', true);
        case 'shock':
            return wave(t, 'amber', name);
        case 'echo':
            return wave(t, 'solar', name) + impact(t, 'solar', false);
        case 'bolt':
            return electric(t, false);
        case 'chain':
            return electric(t, true);
        case 'surge':
            return (
                arcs(t, 'ice', 45) +
                repeat(3, j => move(p('M14 14L46 50L14 86L68 50Z', j === 1 ? pale : '#72efff'), j * 10, 0))
            );
        case 'scope':
            return lock(t, false);
        case 'rupture':
            return impact(t, 'violet', false) + around(star(50, 50, 47, 19, pale), -35);
        case 'finish':
            return lock(t, true) + sparks(t, 9, palettes.violet);
        case 'orbital':
            return orbital(t);
        case 'column':
            return column(t);
        case 'rail':
            return (
                glow(50, 50, 100, 100, 'violet') +
                box(0, 32, 100, 36, 0, '#dd69ff', 'none', 0, 0.55) +
                box(0, 44, 100, 12, 0, '#fff3fb') +
                repeat(4, j => box(96 * ((t + j * 0.25) % 1), 19, 4, 62, 0, '#ffdafa')) +
                star(12 + 76 * t, 50, 10, 30, pale)
            );
        case 'beacon':
            return (
                segments(3, 34 + 4 * cos(phase), t / 3, 0.75, pale, 4) +
                ring(50, 50, 44, '#53d8ff', 4) +
                glow(50, 50, 86, 86, 'ice', 0.35)
            );
        case 'wingShot':
            return muzzle(t, 'emerald');
        case 'exhaust':
            return stream(t, 'ice', false);
        case 'dust':
            return repeat(6, j =>
                glow(27 + j * 9 - t * 8, 50 - (j % 3) * 6 - t * 9, 23 + 15 * t, 21 + 21 * t, 'haze', 0.77 * (1 - t))
            );
        case 'bite':
            return bite(t);
        case 'cleave':
            return slash(t, 'ruby', 3);
        case 'crush':
            return wave(t, 'ruby', 'shock') + sparks(t, 9, palettes.solar);
        case 'venom':
            return venom(t);
        case 'shell':
            return split(t, 'amber', false);
        case 'rage':
            return around(slash(t, 'ruby', 2), 70) + around(slash(t, 'ruby', 2), -70);
        case 'hatch':
            return split(t, 'ruby', true);
        case 'dissolve':
            return sparks(t, 10, palettes.ruby, 44) + split(t, 'ruby', false);
        default:
            throw Error('Missing effect ' + name);
    }
}
module.exports = { effect, lights };
