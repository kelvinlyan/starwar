const {
    p,
    dot,
    box,
    repeat,
    tau,
    sin,
    cos,
    shade,
    move,
    turn,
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
} = require('./rig.cjs');

// A track circulates around two sprockets. The bottom run travels against the hull.
function track(offset, big, wheels = 5) {
    const radius = big ? 8 : 6,
        d = big ? 71 : 57,
        y = big ? 71 : 72;
    const arc = Math.PI * radius,
        length = 2 * (d + arc),
        n = big ? 26 : 24;
    const edge = i => {
        let s = (((i + offset) * length) / n) % length;
        if (s < d) return [s, -radius, 0];
        s -= d;
        if (s < arc) return [d + radius * sin(s / radius), -radius * cos(s / radius), ((s / radius) * 180) / Math.PI];
        s -= arc;
        if (s < d) return [d - s, radius, 180];
        s -= d;
        return [-radius * sin(s / radius), radius * cos(s / radius), ((s / radius) * 180) / Math.PI + 180];
    };
    return move(
        box(-radius, -radius, d + 2 * radius, 2 * radius, radius, black) +
            repeat(n, i => {
                const [x, v, a] = edge(i);
                return move(turn(box(-3, -1, 6.4, 2.65, 0.4, '#506072'), 0, 0, a), x, v);
            }) +
            repeat(wheels, i => {
                const x = (i * d) / (wheels - 1),
                    r = radius * 0.78;
                return (
                    dot(x, 0, r, steel) +
                    turn(
                        p(`M${x - r} 0l${r * 0.75} ${-r}h${r * 0.44}L${x + r} 0Z`, i < 3 ? '#768294' : '#455062'),
                        x,
                        0,
                        offset * (big ? 60 : 90)
                    ) +
                    dot(x, 0, r * 0.43, '#263145')
                );
            }),
        big ? 12 : 10,
        y
    );
}
function tank(kind, m) {
    const siege = kind === 'tank2',
        c = siege ? '#455d7e' : '#68b2a2';
    const { dx, dy, phase, kick, drive, breath } = m;
    const tracks = track(drive ? (phase / tau) * 6 : 0, true);
    const hull =
        p('M1 64L10 51L31 47L77 47L91 53L98 66L89 72H68L57 66H4Z', shade(c, 0.75)) +
        p('M1 64L10 51H83L96 64H73L63 67H4Z', c) +
        p('M10 51L29 46H76L83 51Z', shade(c, 1.2)) +
        p(siege ? 'M23 65L36 51H53L60 65Z' : 'M41 51H52L63 65H52Z', pearl) +
        p(siege ? 'M74 51H87L98 64H85Z' : 'M68 50H79L94 64H79Z', pale) +
        p('M14 64L24 52H27L18 64ZM68 65L78 65L70 74H59Z', '#1d3145') +
        p('M81 65H97L88 72H71Z', dark) +
        led(80, 59, 10, 2, siege ? '#ffb362' : cyan);
    const turret =
        box(22, 44, 41, 6, 1, black) +
        p('M12 41L18 28L28 25L52 24L66 34L62 44L53 47H20Z', c) +
        p('M21 28L29 22H50L57 25L41 30Z', shade(c, 1.2)) +
        p('M12 41L22 41L31 30L39 29L32 43H62L53 47H20Z', shade(c, 0.73)) +
        p('M42 28L56 26L66 34L60 43L37 43Z', pearl) +
        p('M27 22H42L47 26L25 27Z', black) +
        p('M17 34L21 28H24L20 34Z', dark) +
        box(33 + breath * 4, 22, 9, 2.6, 0.5, cyan) +
        led(22, 35, 9, 2.2, siege ? '#ffbf76' : cyan);
    return (
        tracks +
        move(turn(hull, 49, 60, 1.7 * kick + 0.38 * dy), 0, dy * 0.55) +
        move(turret, dx, dy + (siege ? -1 : 0))
    );
}

function mechLeg(close, m) {
    const dir = close ? -1 : 1;
    const { drive, dx, dy, kick, phase } = m;
    const gaitPhase = gait(phase / tau + (close ? 0 : 0.5));
    const socket = [43 + dx + dir * 10, 54 + dy];
    const ankle = [
        41 + dir * (22 + kick * 2) + (drive ? gaitPhase.x * 16 : 0),
        87 - (drive ? gaitPhase.lift * 16 : 0) - (close ? 0 : 2),
    ];
    const bend = joint(socket, ankle, 22, 21, -1);
    const c = close ? '#e67b32' : '#b95529';
    return (
        link(socket, bend, 9, 7, dark) +
        link(bend, ankle, 8, 5, '#343646') +
        link(socket, [bend[0] + 4, bend[1] - 5], 9, 8, c) +
        dot(...bend, 7, black) +
        dot(...bend, 4, '#6a7282') +
        link([bend[0], bend[1] + 3], ankle, 6, 8, c) +
        move(
            turn(
                p('M-9 -4H8L17 3V7H-12Z', c) + p('M-12 4H18L19 8H-12Z', black) + p('M7 -3L14 0L19 5H3Z', '#ff9948'),
                0,
                0,
                gaitPhase.toe * (drive ? 14 : 0)
            ),
            ...ankle
        )
    );
}
function mech(m) {
    const { dx, dy, kick, step } = m;
    const pod =
        p('M0 5L7 0L33 2V23L24 30L2 26Z', '#bb5523') +
        p('M0 5L7 0L19 1V23L1 26Z', '#ef7b2c') +
        p('M18 1L33 2L33 23L18 22Z', '#ff9945') +
        box(20, 4, 12, 16, 1, dark) +
        repeat(4, i => dot(23 + (i % 2) * 6, 8 + Math.floor(i / 2) * 7, 2.4, '#f67b38'));
    const torso =
        p('M15 33L31 24L61 19L78 29L80 49L58 59L31 57L12 47Z', dark) +
        p('M23 29L43 22L61 22L77 30L68 42H41Z', '#f27c2f') +
        p('M39 25L57 19L75 26L80 32H66Z', '#ff9f50') +
        p('M43 27L62 34H77L72 48H54Z', '#a54522') +
        p('M46 33L59 37H77L69 43H52Z', black) +
        led(57, 38, 12, 2.3) +
        p('M13 39L35 34L47 43V49L22 48Z', '#a95124') +
        p('M28 34L33 28H45V39H30Z', '#ee7928') +
        p('M55 46L64 40L77 46V55L67 63H56Z', '#da672b') +
        box(18, 48, 8, 2, 0, '#ffaf50');
    return (
        mechLeg(false, m) +
        mechLeg(true, m) +
        move(move(pod, 49 + step * 2, 9 + kick * 2) + torso + move(pod, 3 - step * 2, 6 + kick * 4), dx, dy)
    );
}

function worker(kind, frame) {
    const t = frame / 8,
        spin = tau * t;
    const wheels = track(t * 4, false, 4);
    if (kind === 'driller') {
        const tank =
            box(13, 25, 34, 6, 1, dark) +
            box(49, 25, 14, 6, 1, dark) +
            box(1, 28, 78, 34, 14, '#57738e') +
            box(4, 29, 71, 14, 6, '#829db4') +
            p('M1 51H70L62 63H17Q4 62 1 51Z', '#394d65') +
            p('M20 29L25 29Q14 47 24 61L19 61Q8 47 20 29Z', pearl) +
            led(22, 45, 37, 4) +
            box(23 + 31 * t, 45, 5, 4, 1, pale);
        const cab =
            p('M62 36H88L98 56V70L93 74L57 69Z', pearl) +
            p('M68 39H86L92 52H72Z', glass) +
            box(85, 60, 13, 4, 0, '#f87b33') +
            dot(83, 72, 9, black) +
            turn(dot(83, 72, 6, steel) + box(80, 70, 6, 4, 1, '#738298'), 83, 72, t * 360) +
            led(72, 54, 7, 2, '#ffbc45');
        return wheels + move(tank, 0, sin(spin) * 0.9) + cab;
    }
    const gems = repeat(4, i => {
        const h = 2 * sin(spin + 1.8 * i);
        return move(
            p('M0 3L6 -9L14 -13L23 -4L20 6Z', '#28b8bc') +
                p('M6 -9L14 -13L10 0L0 3Z', '#64f7ef') +
                p('M14 -13L23 -4L20 6L10 0Z', '#16949f'),
            3 + i * 8,
            39 + h - (i % 2) * 7
        );
    });
    const truck =
        p('M0 41H33L43 30H59L69 45V68H29L20 54H2Z', '#efaa26') +
        p('M1 54H24L36 43L30 68H8Z', '#b86b20') +
        p('M29 68L43 38L55 33L65 40L64 67Z', dark) +
        p('M41 68L51 43H66V68Z', '#ffd15b') +
        box(53, 55, 5, 5, 1, black) +
        box(2, 42, 32, 3, 0, '#ffe67e');
    const drill =
        p('M61 37L99 53L61 70L55 64V42Z', steel) +
        repeat(4, i => {
            const f = (i + ((t * 2) % 1)) / 4,
                x = 61 + 36 * f,
                w = 17 - 16 * f;
            return p(`M${x} ${53 - w}q-5 ${w} 0 ${2 * w}l${5 - f * 3} -2q-4 ${-w + 2} 0 ${-2 * w + 4}Z`, pearl);
        });
    return wheels + gems + truck + move(drill, sin(2 * spin) * 1.4, 0);
}
module.exports = { tank, mech, worker };
