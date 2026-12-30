const { p, dot, box, repeat, poly, sin, cos, shade, move, led, pale, dark, cyan, black, glass } = require('./rig.cjs');

// Project a swept wing in local fore/aft, span and elevation coordinates.
// Banking changes the visible wing area, the pylons, and the light on each facet.
function jet(kind, m) {
    const red = kind === 'fighter2';
    const { phase, kick, drive, step, breath } = m;
    const bank = 0.1 + 0.08 * breath + (drive ? 0.53 * step : 0) + kick * 0.32;
    const sweep = drive ? 5 + 2 * cos(phase) : m.fire ? kick * 6 : cos(phase) - 1;
    const project = (x, y, z) => [
        x + z * 0.15,
        50 + y * cos(bank) - z * sin(bank) - (y * sin(bank) + z * cos(bank)) * 0.52,
    ];
    const face = (pts, color) =>
        poly(
            pts.flatMap(pt => project(...pt)),
            color
        );
    const shell = red ? '#f15532' : '#eeeae3',
        light = red ? '#ff8453' : '#fffcf1';
    const fin = side => {
        const s = side,
            lum = 0.94 + s * sin(bank) * 0.19,
            tip = (red ? 7 : 13) - sweep;
        const y = (red ? 29 : 26) * s;
        return (
            face(
                [
                    [61, 6 * s, 2],
                    [tip + 13, y, 1],
                    [tip, y, 1],
                    [25, 4 * s, 0],
                ],
                shade(shell, lum)
            ) +
            face(
                [
                    [61, 6 * s, 2],
                    [tip + 13, y, 1],
                    [tip + 9, y, 1],
                    [47, 7 * s, 3],
                ],
                shade(light, lum)
            ) +
            face(
                [
                    [22, 7 * s, 2],
                    [tip, y, 1],
                    [tip + 5, y, 1],
                    [34, 8 * s, 2],
                ],
                red ? '#992d2b' : '#a0a6a7'
            ) +
            face(
                [
                    [40, 11 * s, 2],
                    [27, 13 * s, 2],
                    [42, 6 * s, 3],
                ],
                red ? '#ff9662' : '#c1bdb9'
            ) +
            (red
                ? face(
                      [
                          [56, 7 * s, 1],
                          [32, 23 * s, 2],
                          [30, 23 * s, 2],
                          [39, 7 * s, 4],
                      ],
                      '#ba3a2a'
                  )
                : '')
        );
    };
    const engine = s => {
        const q = s * 8;
        return (
            face(
                [
                    [15, q - 5, 0],
                    [26, q - 6, 4],
                    [47, q, 3],
                    [26, q + 5, 2],
                    [15, q + 4, -1],
                ],
                dark
            ) +
            face(
                [
                    [13, q - 3, 0],
                    [22, q - 5, 1],
                    [22, q + 4, 1],
                    [13, q + 3, 1],
                ],
                black
            ) +
            face(
                [
                    [4 + sin(phase) * 2, q, 0],
                    [17, q - 2, 1],
                    [17, q + 2, 1],
                ],
                cyan
            )
        );
    };
    const spine =
        face(
            [
                [25, -9, 0],
                [56, -9, 2],
                [73, -7, 8],
                [98, 0, 0],
                [74, 8, 0],
                [33, 9, -1],
                [20, 5, 1],
            ],
            black
        ) +
        face(
            [
                [22, -6, 1],
                [57, -7, 3],
                [72, -3, 4],
                [96, 0, 0],
                [64, 0, 0],
                [25, 2, 4],
            ],
            shell
        ) +
        face(
            [
                [22, -6, 1],
                [62, -6, 3],
                [71, -3, 3],
                [38, -3, 6],
            ],
            light
        ) +
        face(
            [
                [22, -4, 3],
                [59, -1, 5],
                [95, 0, 0],
                [53, 7, 1],
                [25, 4, 1],
            ],
            shell
        ) +
        face(
            [
                [45, 3, 1],
                [95, 0, 0],
                [67, 6, 1],
                [55, 8, 1],
            ],
            red ? '#852a2a' : '#a1a6ad'
        ) +
        face(
            [
                [57, -5, 4],
                [61, -9, 5],
                [75, -6, 7],
                [84, -1, 3],
                [69, 0, 4],
            ],
            glass
        ) +
        face(
            [
                [62, -7, 6],
                [73, -5, 8],
                [80, -2, 4],
                [66, -3, 5],
            ],
            red ? '#566079' : '#27dce7'
        ) +
        face(
            [
                [29, -3, 4],
                [14, -7, 19],
                [20, -6, 19],
                [40, -1, 5],
            ],
            red ? '#df4326' : '#d1ccc8'
        );
    return move(fin(-1) + engine(-1) + engine(1) + spine + fin(1), -2 * kick, 0);
}

function carrier(m) {
    const { phase, kick, drive, breath } = m;
    const mast = 26 + sin(phase) * 3;
    const lift = -3 * kick;
    const hull =
        p('M2 52L14 44H79L97 49L82 67L68 70L53 76H22L17 67L4 64Z', '#222f43') +
        p('M19 62L52 62L48 76H23Z', '#2c4157') +
        p('M52 62L90 58L82 67L68 70L53 76Z', '#172334') +
        p('M48 76L58 69H68L59 75Z', '#89929e') +
        led(16, 63, 6, 2.5) +
        led(25, 63, 5, 2.5) +
        led(61, 65, 12, 2);
    const deck =
        p('M2 52L25 42H79L98 48L90 58L13 60L2 57Z', '#486380') +
        p('M3 54L25 46H76L96 49L87 55L20 57Z', '#3c506c') +
        p('M4 54L37 52L52 47H59L46 53L89 53L94 49H97L90 56L14 57Z', pale) +
        repeat(4, i =>
            box(56 + i * 8, 48, 5, 1.4, 0, i === Math.floor((phase / Math.PI + 2) * 2) % 4 ? cyan : '#8ba2b7')
        ) +
        led(78, 45, 7, 1.7, '#ffa752');
    const bridge =
        p('M11 48V37L16 32L37 31L40 43L48 48L33 51Z', '#253448') +
        p('M17 33L20 29H38L42 32L36 36Z', '#a9b1b9') +
        p('M14 36H41L39 43L18 44Z', dark) +
        repeat(3, i => led(21 + i * 6, 36, 4.5, 3.4)) +
        p('M23 43H39L47 48H26Z', pale) +
        box(26, 20, 2, 11, 0, black) +
        box(mast - 6, 23, 12, 2, 0, dark) +
        dot(27, 19, 1.55, '#ff8353');
    const hatch = move(p('M51 49L61 44H74L69 49Z', '#102536') + led(58, 44, 8, 2), 0, lift);
    return move(hull + deck + bridge + (kick ? hatch : ''), -2 * kick, breath * 1.3 + (drive ? sin(phase) * 2 : 0));
}
module.exports = { jet, carrier };
