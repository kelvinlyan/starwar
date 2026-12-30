const { p, dot, group, repeat, tau, sin, cos, mix, shade, move, turn, poly, joint, link, gait } = require('./rig.cjs');

const obsidian = '#211e32',
    carapace = '#363348',
    plum = '#4b445b',
    deep = '#151726';
const scarlet = '#eb4350',
    red = '#ff6361',
    wine = '#8b263e',
    ember = '#ffa447';
const plate = 'url(#plate)',
    core = 'url(#core)';
const fang = (s, x, y, a) => move(turn(s, 0, 0, a), x, y);
function action(clip, index, count) {
    const t = index / count,
        phase = t * tau;
    const move = clip === 'move',
        idle = clip === 'idle',
        attack = clip === 'attack';
    const swing = attack ? [-0.18, -0.56, -0.86, 1, 0.74, 0.36, 0.12, 0][index] : 0;
    const pain = clip === 'hurt' ? [0.55, 1, 0.56, 0.1][index] : 0;
    const dead = clip === 'fall' ? index / (count - 1) : 0;
    const crouch = Math.min(1, dead * 1.47);
    const dx = (move ? sin(phase) * 1.2 : idle ? (cos(phase) - 1) * 0.92 : 0) + swing * 7 - pain * 6 - dead * 3;
    const dy =
        (idle ? sin(phase) * 2 : move ? cos(phase * 2) * 2.2 : swing < 0 ? -swing * 3 : -swing * 4) -
        pain * 3 +
        crouch * 20;
    return { phase, t, move, idle, attack, swing, pain, dead, crouch, dx, dy, breath: idle ? sin(phase) : 0 };
}
// Alternating tripods for the six-legged families. Far feet land slightly
// higher on the ground plane. A pair of bent links controls each needle foot.
function legs(m, close, n, span, root, h, stride, width, color, style = 'spider') {
    const { dx, dy, move: walking, crouch, dead, breath, swing, t, pain } = m;
    const far = close ? 0 : 1,
        lit = close ? color : shade(color, 0.63);
    return repeat(n, i => {
        const slot = n > 1 ? i / (n - 1) - 0.5 : 0;
        const phase = t + (i % 2) * 0.5 + far * 0.5 + (n === 4 && i > 1 ? 0.23 : 0);
        const f = gait(phase);
        const base = [root[0] + dx + slot * 26 + far * 6, root[1] + dy + (close ? 3 : -4)];
        const fore = i === n - 1,
            offset = walking ? f.x * stride : breath * (fore ? 0.8 : 0.3);
        const foot = [
            mix(root[0] + slot * span + offset + far * 9 + (fore ? swing * 5 : -swing * 2), base[0] + slot * 12, dead),
            h -
                far * 6 -
                3 * Math.abs(slot) -
                (walking ? f.lift * stride * 1.14 : 0) -
                pain * (fore ? 7 : 1) -
                crouch * 3 -
                dead * 11,
        ];
        foot[0] = Math.max(-4, Math.min(104, foot[0]));
        const knee = joint(base, foot, style === 'runner' ? 17 : 21, style === 'runner' ? 20 : 28, slot < 0 ? -1 : 1);
        knee[0] = Math.max(-7 + width, Math.min(107 - width, knee[0]));
        knee[1] -= crouch * 4;
        const tibia = link(base, knee, width * 0.73, width * 0.89, lit);
        const tipX = foot[0] + (slot < 0 ? -1 : 1) * (style === 'runner' ? 2 : 1);
        const shin =
            poly(
                [
                    knee[0] - width,
                    knee[1] - 1,
                    knee[0],
                    knee[1] - width,
                    knee[0] + width,
                    knee[1],
                    tipX,
                    foot[1],
                    foot[0] - 1,
                    foot[1],
                ],
                lit
            ) +
            poly([knee[0] - width * 0.92, knee[1], knee[0], knee[1] - width * 0.9, foot[0], foot[1]], shade(lit, 1.23));
        if (style === 'runner')
            return (
                tibia +
                link(knee, foot, width * 0.88, width * 0.48, obsidian) +
                link(knee, [mix(knee[0], foot[0], 0.6), mix(knee[1], foot[1], 0.6)], width, width * 0.73, lit) +
                move(p('M-2 -3L8 3H-5Z', obsidian), ...foot)
            );
        return tibia + shin;
    });
}
function eye(x, y, size, lit) {
    return move(
        group(
            p('M-11 -7H11L1 10Z', wine) +
                p('M-9 -6H9L1 8Z', scarlet) +
                p('M-6 -4H7L1 4Z', lit > 0.56 ? '#ffceb0' : red) +
                p('M-8 -6H7L2 -4Z', '#fff5e7'),
            'scale(' + size + ')'
        ),
        x,
        y
    );
}
function crawler(m) {
    const { dx, dy, swing, breath, dead, pain } = m;
    const spines = legs(m, false, 2, 60, [45, 51], 88, 12, 6, carapace);
    const jaw = p('M-6 0L7 -4L6 5L2 14L-1 5Z', obsidian);
    const body =
        p('M18 32L36 13H53L82 24L87 36L72 62L53 66L34 54Z', carapace) +
        p('M18 32L35 13L53 13L72 19L82 25L60 26L51 39Z', plum) +
        p('M22 32L51 39L67 62L52 66L34 54Z', '#2d2b42') +
        p('M51 39L60 25L82 25L87 36L70 61Z', obsidian) +
        p('M34 16L53 13L68 19L48 17Z', '#67617a') +
        eye(69, 42, 1.15, swing + breath * 0.57) +
        fang(jaw, 57, 56, 10 + swing * 28) +
        fang(jaw, 70, 55, -16 - swing * 30);
    return (
        spines +
        move(turn(body, 48, 48, dead * 27 - pain * 8 + swing * 7), dx, dy) +
        legs(m, true, 2, 54, [36, 56], 91, 12, 6, carapace)
    );
}
function larva(m) {
    // Segments telescope in sequence as the hatchling pulls itself forward.
    const { dx, dy, move: travel, phase, swing, dead } = m;
    return (
        legs(m, false, 3, 51, [44, 57], 79, 11, 4, plum) +
        repeat(4, i => {
            const t = travel ? sin(phase - i * 1.4) : sin(phase) * 0.45;
            const x = 20 + 16 * i + dx + t * 2,
                y = 50 + dy + Math.max(0, 2 - i) * 3 - t * 4;
            const r = (12 + i * 2) * (1 - dead * 0.16);
            return (
                dot(x, y, r, obsidian) +
                dot(x, y - 3, r * 0.96, i === 3 ? carapace : plate) +
                p(`M${x - r} ${y}l${r} ${-r}l${r} ${r * 0.3}l${-r * 0.8} 0Z`, i === 3 ? plum : '#ff7864') +
                (i === 3 ? eye(x + 6, y, 0.97, swing) : '')
            );
        }) +
        legs(m, true, 3, 48, [38, 56], 84, 11, 3.7, carapace) +
        fang(p('M-3 -3L14 -1L8 9L5 4Z', wine), 76 + dx, 61 + dy, 12 + swing * 32)
    );
}
function runner(m) {
    const { phase, breath, dx, dy, swing, move: travel, dead } = m;
    const blade =
        p('M0 2Q-17 -17 -58 -16Q-29 -8 -12 11L2 13Z', plate) +
        p('M-58 -16Q-17 -17 0 2L-10 2Q-25 -9 -58 -16Z', red) +
        p('M-52 -14L-7 2L-11 8Z', '#a53344');
    const head =
        p('M33 45L53 28L72 31Q87 33 98 54L79 49L71 55L43 64Z', obsidian) +
        p('M44 40Q59 16 87 37L98 54L78 44L64 45Z', plate) +
        p('M51 34Q66 23 84 36L67 33Z', red) +
        p('M72 41L89 48L77 48Z', swing > 0 ? '#ffdb99' : '#ff803f');
    const abdomen =
        p('M20 48L5 59L19 42L38 36L59 39L40 65L21 68L30 57Z', carapace) +
        p('M2 55Q13 37 40 39L35 47L19 46Z', plate) +
        p('M24 58Q29 41 43 43L53 49L36 66L28 66Z', plate);
    const pace = travel ? sin(phase) : breath * 0.5;
    return (
        legs(m, false, 2, 47, [47, 53], 85, 16, 5.4, scarlet, 'runner') +
        move(
            turn(
                fang(blade, 76, 31, 8 + pace * 7 - swing * 14) +
                    abdomen +
                    head +
                    fang(blade, 63, 42, -2 - pace * 9 - swing * 22),
                44,
                46,
                swing * 9 + dead * 42
            ),
            dx,
            dy
        ) +
        legs(m, true, 2, 50, [38, 56], 86, 14, 5.2, '#bd3949', 'runner')
    );
}
const mantisClaw =
    p('M-7 1Q4 -12 13 -2C23 8 19 28 8 42Q10 22 -8 11Z', plate) +
    p('M-6 1Q7 -10 13 0Q6 -1 4 6L-4 12Z', red) +
    p('M-6 11Q10 19 8 42Q4 27 -12 15Z', wine);
function brute(m) {
    const { dx, dy, swing, breath, dead, phase } = m;
    const back = legs(m, false, 3, 57, [40, 46], 83, 8, 6, carapace);
    const arm = (x, y, rot) => move(turn(mantisClaw, 0, 0, rot), x, y);
    const shell =
        p('M2 52Q3 22 31 15L29 10Q60 9 77 36L59 61L25 66Z', carapace) +
        p('M3 48L14 31L26 34L42 29L47 13L72 26L74 32L56 28L39 43L18 39Z', plate) +
        p('M12 28Q20 14 34 16L29 11L53 14L44 21L24 30Z', plum) +
        p('M43 42L63 27L78 39L65 59L50 57Z', obsidian) +
        p('M53 41L63 31L73 39L64 50Z', plate) +
        p('M58 40L64 35L69 40L64 46Z', core);
    return (
        back +
        move(turn(arm(73, 44, -10 - 22 * swing - breath * 5) + shell, 43, 45, swing * 6 - dead * 22), dx, dy) +
        legs(m, true, 2, 34, [31, 50], 84, 9, 5, carapace) +
        move(arm(40, 49, -21 - 67 * swing + breath * 7 + sin(phase) * 4 + dead * 91), dx, dy)
    );
}
function flyer(m) {
    const { dx, dy, phase, idle, move: flight, swing, dead } = m;
    const wave = sin(phase * (flight ? 2 : 1)),
        lift = wave * (idle ? 13 : 26) + dead * 25;
    const wing = side => {
        const x = 50 + 46 * side,
            y = 42 + lift;
        return (
            poly([50, 33, 50 + 21 * side, 31, x, y, 50 + 26 * side, y + 13, 50, 49], obsidian) +
            poly([50 + 13 * side, 34, x, y, 50 + 23 * side, 58 + lift * 0.78, 50 + 14 * side, 48], plate) +
            poly([50 + 10 * side, 34, 50 + 21 * side, 31, x, y], red)
        );
    };
    const tip = 22 + 12 * wave + 3 * cos(phase);
    const tail =
        p(`M51 53C${53 + 8 * wave} 71 ${tip + 7} 71 ${tip} 86`, 'none', wine, 3.4) +
        move(p('M-4 5L-5 10L5 0V-6Z', scarlet), tip, 84);
    const body =
        tail +
        wing(1) +
        wing(-1) +
        p('M34 41L51 28L66 37L55 67L46 62Z', obsidian) +
        p('M34 41L51 28L66 37L58 44Z', plum) +
        eye(53, 48, 0.85, swing);
    return move(turn(body, 50, 49, -9 * wave + swing * 25 + dead * 90), dx, dy + swing * 10 - dead * 13);
}
function bulwark(m) {
    const { dx, dy, swing, breath, pain, dead, phase } = m;
    const chitin = '#384756',
        gold = '#dfac4f';
    function armorLeg(a, b, close) {
        const c = close ? chitin : '#283345';
        const knee = joint(a, b, 16, 18, a[0] < 43 ? -1 : 1);
        return (
            link(a, knee, 6, 8, c) +
            link(knee, b, 8, 4, c) +
            poly([knee[0] - 3, knee[1] - 3, knee[0] + 2, knee[1] - 4, b[0] + 2, b[1]], close ? gold : '#926f41')
        );
    }
    const limbs = close =>
        repeat(3, i => {
            const g = gait(phase / tau + 0.5 * (i + (close ? 0 : 1)));
            const x = 23 + i * 20 + (close ? 0 : 8);
            const base = [x + dx, 55 + dy * 0.67];
            const foot = [
                mix(x + (i - 1) * 12 + (m.move ? g.x * 7 : 0), x, dead),
                84 - (close ? 0 : 5) - (m.move ? g.lift * 10 : 0) - dead * 8,
            ];
            return armorLeg(base, foot, close);
        });
    const shell =
        p('M11 46L25 26L39 20L42 13L65 17L82 27L91 46L77 69H28Z', '#2e3c4e') +
        p('M11 46L24 26L53 44L49 58L28 62Z', '#394959') +
        p('M23 27L42 16L70 31L79 48L51 46Z', '#435269') +
        p('M41 14L64 17L82 28L90 44L73 40Z', '#52627a') +
        p('M43 13L67 37L79 43L73 43L62 38L40 21Z', gold) +
        p('M32 20L30 27L50 39L50 55L42 63L44 42L25 30Z', '#ffc461') +
        p('M62 42L90 45L80 63L72 59L72 66Z', obsidian) +
        p('M73 47L87 48L81 52Z', swing > 0 ? '#fff8c7' : '#ff6951') +
        p('M20 54L36 63L54 52L65 71H26Z', '#1f2839');
    const horn = p('M-5 2L2 -13L9 -16L13 -4L5 12L6 19L-4 10Z', chitin) + p('M11 -9L5 -3L-1 12L6 18L4 9Z', gold);
    return (
        limbs(false) +
        move(turn(shell, 46, 50, swing * 9 + pain * 8 - dead * 23), dx, dy) +
        limbs(true) +
        move(turn(horn, 0, 0, -swing * 45 + breath * 4), 73 + dx, 60 + dy * 0.6)
    );
}

function reaper(m) {
    if (m.dead) m = { ...m, dy: m.dy * 0.68 };
    const { dx, dy, phase, swing, dead, breath } = m;
    const body =
        p('M24 62L33 39L45 31L58 27L67 36L49 62Z', obsidian) +
        p('M3 64L27 42L41 37L29 56Z', plate) +
        p('M11 77L23 58L45 41L40 60Z', wine) +
        p('M26 55L34 31L47 48L40 63Z', plate) +
        p('M35 31L50 29L58 19L68 26L64 40L52 34L49 45Z', carapace) +
        p('M34 30L48 27L55 40Z', red);
    const head =
        p('M38 9Q53 10 70 25L66 36L55 26Z', plate) +
        p('M38 9L69 25L65 25Z', red) +
        p('M46 15L56 16L71 25L60 21Z', wine) +
        p('M58 26L68 30L64 33Z', ember);
    const blade =
        p('M-7 -7C9 -3 18 18 4 48Q5 19 -11 5Z', plate) +
        p('M-7 -7Q16 5 8 35Q11 8 -4 -1Z', red) +
        p('M-8 4Q6 17 4 48Q0 24 -12 5Z', wine);
    const arm = far => {
        const sw = swing * (far ? 0.87 : 1);
        const x = far ? 67 : 54,
            y = (far ? 38 : 46) + sw * 5;
        const jointPos = [x + sw * 2, y + breath * 2];
        const shoulder = [far ? 51 : 40, 41];
        const rot = -(far ? 9 : 2) - sw * (far ? 23 : 60) + (far ? -1 : 1) * sin(phase) * 7 + dead * 73;
        return link(shoulder, jointPos, 4, 5, carapace) + move(turn(blade, 0, 0, rot), ...jointPos);
    };
    return (
        legs(m, false, 2, 37, [39, 54], 87, 13, 3.6, obsidian) +
        move(
            arm(true) + turn(body + turn(head, 55, 29, swing * 11 + breath * 6), 47, 41, swing * 12 - dead * 24),
            dx,
            dy
        ) +
        legs(m, true, 2, 38, [35, 54], 91, 13, 3.5, '#693244') +
        move(arm(false), dx, dy)
    );
}

function brood(m) {
    const { dx, dy, swing, dead, phase, breath } = m;
    const egg = (x, y, r, k) => {
        const pulse = sin(phase + 1.4 * k);
        const size = r * (1 + 0.092 * pulse - 0.48 * dead);
        return (
            dot(x, y, size, '#c84349') +
            dot(x, y - 0.7, size * 0.94, '#fa6755') +
            dot(x + 1, y - 1, size * 0.61, '#ff926b') +
            dot(x - 1, y - 3, size * 0.26, '#ffd0a4')
        );
    };
    const sac =
        p('M10 39L16 24L32 12L53 10L72 26L75 44L61 63L31 66Z', carapace) +
        p('M11 38L17 24L31 13L52 11L65 19L73 37L45 54Z', '#544459') +
        p('M11 39L33 57L54 54L72 43L59 65L35 67Z', obsidian) +
        egg(39, 25, 10, 0) +
        egg(26, 37, 7, 1) +
        egg(55, 34, 9, 2) +
        egg(41, 43, 7, 3);
    const head =
        p('M44 54L59 45L71 49L82 62L72 76L49 69Z', obsidian) +
        p('M44 54L59 45L74 52L80 63L64 59Z', plum) +
        p('M54 59L69 65L79 58L70 70Z', '#ff634b') +
        p('M57 62L69 65L67 68Z', '#ffc975');
    return (
        legs(m, false, 4, 67, [49, 54], 85, 9, 3.6, carapace) +
        move(turn(sac, 44, 50, swing * 6 + breath * 2 + dead * 22), dx, dy) +
        legs(m, true, 4, 72, [43, 58], 90, 10, 4.1, carapace) +
        move(turn(head, 55, 54, swing * 26 + breath * 5), dx + swing * 6, dy - swing * 8)
    );
}
function creature(kind, clip, index, count) {
    const m = action(clip, index, count);
    const body = { crawler, larva, runner, brute, flyer, bulwark, reaper, brood }[kind](m);
    return body;
}
module.exports = { creature };
