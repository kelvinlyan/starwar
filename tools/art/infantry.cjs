const {
    p,
    box,
    line,
    dot,
    poly,
    turn,
    move,
    repeat,
    led,
    link,
    joint,
    gait,
    shade,
    sin,
    glass,
    steel,
    pearl,
    black,
    cyan,
    pale,
    dark,
} = require('./rig.cjs');

const plating = { rifle: '#eee9e1', flamer: '#eb782c', heavy: '#465d82', elite: '#6ab7ab' };
const heat = '#ff9b45';
function helmet(kind, breath, kick, step, phase) {
    const trim = plating[kind];
    const nod = -4 * kick + 2.8 * breath + step * 3;
    const glint = 0.48 + 0.48 * sin(phase);
    let cap;
    if (kind === 'rifle') {
        cap =
            p('M25 35Q25 17 40 13Q61 7 72 29L73 39L64 48H44L28 44Z', pearl) +
            p('M33 16Q46 6 58 14L64 20H57L50 15Z', '#546479') +
            p('M28 30L37 19L47 31L46 46L28 41Z', '#ccc9c4') +
            p('M36 31H73L73 41L65 47L47 44Z', glass) +
            p('M40 32H72L68 34H42Z', '#415266') +
            led(51, 36, 21, 2.7) +
            box(52 + glint * 15, 35.6, 4, 3.4, 1, pale, 'none', 0, glint) +
            p('M33 39L48 44L65 47L60 50L35 47Z', '#fffaee') +
            dot(31, 37, 9, '#d5d1ca') +
            dot(30, 38, 7, '#a9abb0') +
            p('M23 37Q25 24 37 32L35 35Z', pale);
    } else if (kind === 'flamer') {
        cap =
            p('M23 31L30 18Q40 5 57 11Q66 14 72 28L69 45L64 50H41L23 41Z', trim) +
            p('M23 31L31 17Q40 17 44 31L50 47L36 47L23 40Z', '#c25825') +
            p('M39 12Q52 5 62 15L67 21H61L55 15Z', '#fa9c45') +
            p('M48 13H56L63 19H54Z', pale) +
            p('M39 26L72 28L68 44L50 43L46 36L36 33Z', glass) +
            p('M40 27L72 28L66 31L42 31Z', '#354152') +
            p('M26 32L47 37L51 43L66 45L64 49L42 47L36 41L24 38Z', '#ff9038') +
            led(56, 38, 10, 1.8, '#ff9a42');
    } else if (kind === 'heavy') {
        cap =
            p('M17 31L25 13L34 9L61 10L73 24L71 43L63 48H28L18 43Z', trim) +
            p('M32 10L40 9L48 20L71 22L74 25L44 25Z', '#627da6') +
            p('M19 30L26 13L32 10L40 22L39 39H18Z', '#354869') +
            p('M44 23H73L71 39L47 37Z', glass) +
            p('M48 35L72 38L69 43H49Z', pearl) +
            p('M18 29H34V36H17Z', pale) +
            led(60, 28, 11, 2.3, '#ff9a42');
    } else {
        cap =
            p('M32 24L12 7L45 14L60 21L69 33L66 47L55 55H39L24 41Z', trim) +
            p('M19 8L45 14L57 20L65 30L42 23Z', '#467d79') +
            p('M27 22L38 18L57 22L69 33L65 47L55 54L42 48Z', pearl) +
            p('M42 32L69 34L66 40L62 41L60 51L55 50L54 39L42 36Z', glass) +
            led(50, 34, 15, 2) +
            p('M28 25L38 29L39 48L23 43L25 35L11 25Z', trim) +
            p('M20 33L36 40L33 48L19 42Z', black) +
            p('M18 39L28 45L21 51L5 57Z', pale);
    }
    return turn(cap, 45, 46, nod);
}

function boot(kind, near, motion) {
    const { drive, phase, dx, dy, kick } = motion;
    const step = gait(phase / (2 * Math.PI) + (near ? 0 : 0.5));
    const s = near ? -1 : 1,
        color = shade(plating[kind], near ? 0.96 : 0.73);
    const hip = [45 + dx + s * 6, 69 + dy];
    const ankle = [
        45 + s * 7 + (drive ? step.x * 16 : s * (6 + kick * 2)),
        85 - (drive ? step.lift * 10 : 0) - (near ? 0 : 2),
    ];
    const knee = joint(hip, ankle, 13.5, 13, 1);
    const toe = drive ? step.toe * 22 : 0;
    return (
        link(hip, knee, 7.4, 6.2, '#273242') +
        dot(...knee, 5, black) +
        link(knee, ankle, 6.6, 5.1, color) +
        dot(knee[0] - 2, knee[1], 3.1, shade(color, 0.86)) +
        move(
            turn(
                p('M-6 -3L4 -3L11 3L11 6H-7Z', near ? dark : black) +
                    p('M-5 -3L4 -3L8 1L-3 0Z', near ? '#425164' : '#344056') +
                    p('M-7 4H11V6H-7Z', '#101b2b'),
                0,
                0,
                toe
            ),
            ...ankle
        )
    );
}

function soldier(kind, m) {
    const { drive, phase, breath, dx, dy, kick, step } = m,
        c = plating[kind];
    const white = kind === 'rifle',
        fuel = kind === 'flamer',
        heavy = kind === 'heavy',
        vanguard = kind === 'elite';
    const ripple = sin(phase + 1.3) * (drive ? 7 : 3);
    let pack = '';
    if (white) {
        // The free end lags the knot and lifts when the runner accelerates.
        const y = 64 + (drive ? -15 : 0) + ripple,
            mid = 54 + sin(phase - 1.3) * 4;
        pack =
            p(
                `M33 45Q23 ${mid} 12 ${y - 6}L${drive ? -5 : 1} ${y + 6}L9 ${y + 4}L16 ${y + 8}Q27 ${mid + 12} 38 48Z`,
                '#ed7624'
            ) + p(`M9 ${y + 4}L24 ${mid - 1}L38 46Q22 ${mid + 15} 16 ${y + 8}Z`, '#c35424');
    } else if (fuel) {
        pack = repeat(2, i =>
            move(
                box(4, 21, 10, 6, 1, black) +
                    box(2, 23, 15, 42, 6, steel) +
                    box(2, 26, 14, 30, 5, pearl) +
                    box(2, 41, 14, 4, 0, cyan) +
                    box(2, 56, 15, 5, 1, dark),
                1 + i * 13,
                0
            )
        );
    } else if (heavy) {
        pack =
            p('M3 32L11 23L32 22V80L9 78L4 73Z', '#263753') +
            p('M3 32L11 23L18 23L13 34V56L3 52Z', '#506584') +
            p('M4 59H17V78L4 73Z', '#394f72') +
            box(5, 29, 8, 3, 0, '#f18b49');
    } else {
        pack =
            p('M27 42L19 39L10 54L6 77L26 59Z', '#36796f') +
            p('M19 39L27 44L13 56L6 61Z', c) +
            p('M13 53L6 77L14 65L26 59Z', '#264055');
    }
    const armor =
        p('M35 41L57 42L68 54L62 69L51 78L31 75L23 59Z', black) +
        p('M29 43L52 43L61 54L54 69H29L23 56Z', c) +
        p('M24 52L42 49L51 63L36 70L23 65Z', shade(c, 0.7)) +
        p('M42 44L55 43L65 51L47 53Z', white ? pale : shade(c, 1.15)) +
        p('M28 67L42 70H59L56 75H33Z', dark) +
        (heavy ? box(21, 40, 23, 16, 4, c) : '') +
        (vanguard ? poly([24, 46, 35, 42, 45, 51, 31, 61, 20, 57], pale) : '');
    const scarf = white
        ? p('M26 43L49 47L63 47L60 54L44 53L30 50Z', '#f98731') + p('M25 46L45 51L61 52L57 55L30 52Z', '#cb5421')
        : '';
    const elbow = [29 + step * 2, 64 + (drive ? step * 3 : 0)];
    const arm =
        link([33, 51], elbow, 8, 6.5, white || vanguard ? '#e6e5e0' : c) +
        link(elbow, [46, heavy ? 57 : 63], 6.5, 5.5, white || vanguard ? '#edebe5' : c) +
        dot(45, heavy ? 57 : 63, 5.7, dark) +
        p('M24 49L29 45H38L42 49L30 54L22 55Z', shade(c, 1.1)) +
        (fuel ? line('M10 60C4 81 35 82 47 66', dark, 5) : '');
    return (
        boot(kind, false, m) +
        boot(kind, true, m) +
        move(pack + armor + helmet(kind, breath, kick, step, phase) + scarf + arm, dx, dy)
    );
}

// Gun coordinates start at the shoulder pivot. The barrel is drawn independently
// so it can follow the actual aim vector, even between two walk frames.
function gun(kind) {
    const grip = p('M0 -5H13L9 12H1L3 3Z', black) + box(-4, -4, 9, 11, 3, dark);
    if (kind === 'rifle')
        return (
            grip +
            p('M-3 -5L8 -8H42L46 -4V2L39 6H18L14 3H-2Z', steel) +
            p('M-3 -5L8 -8H42L36 -5H12L9 -1H-3Z', '#83909d') +
            box(9, -11, 11, 4, 1, dark) +
            box(42, -5, 9, 7, 1, black) +
            box(47, -5, 4, 7, 1, '#455870') +
            led(22, -5, 13, 2.3) +
            p('M17 5L30 5L27 11L19 10Z', black)
        );
    if (kind === 'flamer')
        return (
            grip +
            box(0, -5, 18, 10, 3, pearl) +
            box(7, -7, 24, 14, 2, dark) +
            box(26, -3, 19, 6, 2, steel) +
            repeat(3, i => box(32 + i * 3, -5, 2, 10, 1, black)) +
            box(40, -7, 10, 14, 2, steel) +
            led(46, -5, 3, 10, heat) +
            led(14, -2, 12, 2.7, '#ff7826')
        );
    if (kind === 'heavy')
        return (
            grip +
            p('M0 -10L9 -15L43 -15L53 -9V8L46 12H0Z', steel) +
            p('M-1 -9L13 -15H42L34 -9Z', '#6982a5') +
            box(7, -9, 2, 20, 0, '#293d57') +
            box(31, -14, 23, 28, 5, '#3e516f') +
            box(34, -12, 19, 25, 4, black) +
            repeat(
                4,
                i =>
                    dot(39 + (i % 2) * 9, Math.floor(i / 2) * 11 - 5, 4.1, '#b4491d') +
                    dot(39 + (i % 2) * 9, Math.floor(i / 2) * 11 - 5, 2.6, '#ff9c47')
            )
        );
    if (kind === 'elite')
        return (
            grip +
            p('M-1 -6H19L26 -10H47L51 -6V5L43 10H20L12 6H1Z', pearl) +
            p('M8 -2L17 -8H49L51 -3V6H16Z', glass) +
            led(22, -4, 22, 4) +
            p('M-1 -1L9 -3L17 6L12 10L3 9Z', '#6ab7ab')
        );
    if (kind === 'tank3')
        return (
            box(-5, -9, 18, 18, 3, '#a95125') +
            box(1, -8, 32, 16, 3, steel) +
            repeat(3, i => box(8, -6 + i * 5, 22, 2, 0, '#1d293c')) +
            box(22, -7, 14, 15, 3, '#536579') +
            repeat(4, i => dot(26 + (i % 2) * 7, -3 + Math.floor(i / 2) * 7, 2.9, black))
        );
    const dual = kind === 'tank2';
    const tube = (y, w) =>
        move(
            box(0, -3.4, w, 6.8, 1, steel) +
                box(2, -3.5, w - 10, 1.6, 0, dual ? pale : '#748d9a') +
                box(w - 13, -4.3, 13, 9, 1.5, '#304357') +
                dot(w - 2.5, 0, 2.5, black),
            0,
            y
        );
    return (
        box(-5, -8, 15, 16, 3, dark) +
        (dual ? tube(-5.5, 47) + tube(6, 48) : tube(0, 50)) +
        box(-3, -6, 8, 12, 2, steel)
    );
}
module.exports = { soldier, gun };
