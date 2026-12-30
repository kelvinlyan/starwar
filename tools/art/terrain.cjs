// Low-contrast, fixed scenery baked into the moon texture. Keep the central deployment area clear.
const { svg, path, line, rect, circle, ring, grad, group, repeat } = require('./vector.cjs');
const mapSize = { width: 1536, height: 2048 };

function scree(x, y, size, chips) {
    // Light from the upper left, matching the rocks on the original rim.
    const rock =
        path('M-9 4L5 -7L30 17L2 9Z', '#23374b', 'none', 0, 0.46) +
        path('M-9 4L-7 -3L1 -8L9 -3L6 5L-1 7Z', '#43596d') +
        path('M-9 4L-7 -3L1 -8L9 -3L-3 0Z', '#a8bdce') +
        path('M-3 0L9 -3L6 5L-1 7Z', '#31465a');
    const debris = chips.map(([dx, dy, s]) => group(rock, `translate(${dx} ${dy}) scale(${s})`)).join('');
    return group(rock + debris, `translate(${x} ${y}) scale(${size})`, 0.68);
}

function crater(x, y, r) {
    const dust = repeat(31, i => {
        const length = 6 + (i * 13 + x) % 23;
        return group(path(`M-7 -46L1 -${length + 48}L6 -47Z`, '#c3d9df'),
            `rotate(${i * 137.5})`, i % 5 === 0 ? 0.21 : 0.09);
    });
    const bowl = path('M-53 3L-47 -22L-31 -41L-9 -50L19 -48L39 -34L51 -13L52 8L40 34L17 47L-3 50L-26 44L-47 23Z',
        'url(#rim)')
        + path('M-45 5L-41 -18L-28 -35L-5 -44L18 -41L35 -28L44 -8L42 13L32 28L13 41L-9 42L-26 35L-41 18Z',
            'url(#hollow)')
        + path('M-40 18L-45 5L-41 -18L-28 -35L-5 -44L18 -41L35 -28L10 -33L-8 -31L-26 -23L-36 -7Z', '#31485e', 'none', 0, 0.69)
        + path('M-26 35L-9 42L13 41L32 28L42 13L44 -8L43 17L29 34L12 44L-7 45Z', '#c2d7df')
        + path('M-51 -2L-47 -22L-31 -41L-9 -50L-26 -38L-44 -20Z', '#d0e0e3')
        + path('M-2 26L16 20L33 8L27 22L15 29Z', '#a2b8c5', 'none', 0, 0.48);
    const chips = scree(-41, 28, 0.7, [[-14, -25, 0.57], [13, 19, 0.36], [23, 28, 0.28]])
        + scree(26, -44, 0.52, [[28, 13, 0.66], [37, 44, 0.36]]);
    return group(dust + bowl + (r > 18 ? chips : ''), `translate(${x} ${y}) scale(${r / 50})`, 0.8);
}

// A fractured ridge with a thin band of ochre in the sunlit faces.
function ridge(x, y, scale, angle) {
    const shadow = path('M-71 9L20 -35L64 -7L110 40L61 27L25 43L-14 35L-19 42Z', '#263c51', 'none', 0, 0.44);
    const ledge = path('M-71 9L-55 -16L-13 -29L9 -47L33 -45L65 -9L53 13L18 27L-1 22L-22 32L-48 24Z', '#3e5368')
        + path('M-71 9L-55 -16L-13 -29L9 -47L33 -45L17 -27L-21 -9L-45 -3Z', '#a5bac9')
        + path('M-71 9L-28 -9L-6 -5L-22 18L-48 24Z', '#748c9e')
        + path('M-28 -9L-13 -29L33 -45L6 -17L-6 -5Z', '#8099ae')
        + path('M-48 24L-22 18L-6 -5L-1 22L-22 32Z', '#304759')
        + path('M33 -45L65 -9L35 -5L6 -17Z', '#60798f')
        + path('M-1 22L35 -5L65 -9L53 13L18 27Z', '#273d53')
        + path('M-1 22L18 8L35 -5L18 27Z', '#415970')
        + path('M-55 -16L-25 -24L-40 -17L-60 -9ZM-14 -28L9 -47L21 -46L6 -39Z', '#cee0e4');
    const vein = path('M-44 -10L-23 -15L-10 -26L4 -29L-8 -21L-19 -12Z', '#e4aa62');
    const rocks = scree(62, -23, 1.3, [[19, -7, 0.42], [-38, -27, 0.36]])
        + scree(-26, 46, 0.75, [[-23, -10, 0.65], [22, 15, 0.32], [63, -14, 0.6]]);
    const rock = angle < 0 ? ledge + vein : group(ledge, 'scale(1 .66)') + scree(12, -27, 1.87, [[-16, 7, 0.52]]);
    return group(shadow + rock + rocks, `translate(${x} ${y}) rotate(${angle}) scale(${scale})`, 0.87);
}

function gravel() {
    // Repeatable terrain. Vary the density in patches, leaving the deployment zone quiet.
    let seed = 347;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    return repeat(185, () => {
        const x = Math.round(random() * 1080), y = Math.round(random() * 1440);
        if (Math.hypot(x - 540, y - 744) < 125) return '';
        const patch = repeat(8, () => {
            const dx = (random() - 0.5) * 62, dy = (random() - 0.5) * 31 - dx * 0.36;
            const size = random() * 1.7 + 0.55;
            return circle(dx, dy, size, '#b7ccd5') + circle(dx, dy - 0.9, size, '#364f63');
        });
        return group(patch, `translate(${x} ${y})`, 0.09 + random() * 0.2);
    });
}

function tread(x, y, rotation, count) {
    // Two broken lines of chevrons fading into the dust.
    const stamp = path('M-3 -16L0 -11L-3 -6H2L5 -11L2 -16Z M-3 6L0 11L-3 16H2L5 11L2 6Z', '#324d63')
        + line('M3 -16L6 -11L3 -6M3 6L6 11L3 16', '#c8deed', 1.6);
    const tracks = repeat(count + 27, j => {
        const i = j - 27;
        const angle = i * 0.016;
        const dx = 690 * Math.sin(angle), dy = 690 * (1 - Math.cos(angle));
        return group(stamp, `translate(${dx} ${dy}) rotate(${angle * 180 / Math.PI})`,
            (0.23 + 0.05 * Math.cos(i * 2)) * Math.min(1, j / 12, (count - i) / 13));
    });
    return group(tracks, `translate(${x} ${y}) rotate(${rotation})`);
}

function seam(d) {
    return group(line(d, '#b4cbd9', 2.2, 0.29), 'translate(1.6 2)') + line(d, '#334e62', 2, 0.34);
}

function solarFarm() {
    const wing = path('M0 0H53L69 51H19L0 35Z', '#263d51', 'none', 0, 0.44)
        + rect(0, 0, 53, 36, 2, '#30475d')
        + rect(0, -3, 53, 35, 2, '#47698d', '#aec2cf', 2)
        + line('M13 -2V32M26 -2V32M39 -2V32M1 8H52M1 20H52', '#87a7bc', 1.2)
        + path('M0 -3H48L25 32H0Z', '#8abcda', 'none', 0, 0.17);
    const cables = line('M25 14H85M25 67H85M53 13V66M54 42Q73 93 143 73', '#364e60', 3);
    const box = path('M127 60L150 61L171 94L136 85Z', '#324a5b', 'none', 0, 0.55)
        + rect(126, 60, 25, 26, 4, '#31475a') + rect(126, 57, 25, 22, 4, '#94a9b7')
        + line('M131 62H146M131 67H146', '#485f73', 3) + line('M131 75H136', '#f4b86c', 3);
    return group(cables + repeat(4, i => group(wing, `translate(${i % 2 * 61} ${i < 2 ? 0 : 52})`)) + box,
        'translate(107 446) rotate(-14)', 0.85);
}

function landingSite() {
    const paint = ring(0, 0, 66, '#c0cdd2', 2) + ring(0, 0, 57, '#425d70', 3)
        + repeat(4, i => group(line('M-28 -48Q0 -64 28 -48M0 -75V-55', '#cfdee1', 5)
            + line('M-16 -63L-14 -70M16 -63L14 -70', '#ffc575', 5), `rotate(${90 * i})`))
        + line('M-17 -24V24M17 -24V24M-17 0H17', '#d6e1e3', 8);
    const crate = path('M0 0H25L42 37H20L0 23Z', '#273b50', 'none', 0, 0.5)
        + rect(0, 0, 25, 25, 3, '#394e64') + rect(0, -4, 25, 22, 3, '#ae825b', '#d4b38d', 2)
        + line('M6 -4V18M19 -4V18', '#45586a', 3);
    return group(group(paint, 'rotate(0)', 0.58) + group(crate, 'translate(-95 -41)')
        + group(crate, 'translate(-104 -9) rotate(6)'), 'translate(942 1004) rotate(13)', 0.83);
}

function lunarSurface() {
    const dust = tread(-20, 812, -43, 35) + tread(1042, 223, 140, 25)
        + seam('M-252 259L-191 296L-106 307L-90 338L-4 318L49 339L57 357L99 373L112 398L132 410M99 373L116 363L132 367')
        + seam('M1290 596L1217 641L1144 635L1090 690L1026 694L999 690L967 712L943 712L932 724L896 733M967 712L968 743L958 755')
        + scree(59, 481, 1.15, [[19, -6, 0.36], [-14, -25, 0.21]])
        + scree(241, 776, 0.76, [[-17, -4, 0.6], [-27, 7, 0.3]])
        + scree(832, 690, 1.1, [[-19, -8, 0.22], [-15, 22, 0.66], [-36, 28, 0.24]]);
    // The initial 540-wide view sits inside the larger basin. Keep the deployment ring clear.
    const near = crater(401, 578, 32) + crater(445, 591, 9) + crater(359, 765, 13)
        + crater(725, 733, 27) + crater(589, 895, 17) + crater(383, 931, 23)
        + ridge(274, 556, 0.88, -19) + ridge(786, 893, 0.76, -9)
        + scree(664, 618, 0.89, [[22, -11, 0.43], [34, -6, 0.26]])
        + scree(463, 942, 1.32, [[-18, -13, 0.46], [-37, -27, 0.22]]);
    const rim = solarFarm() + landingSite()
        + ridge(530, 333, 1.23, -16) + ridge(55, 636, 1.17, 21)
        + ridge(1017, 516, 1.53, -27) + ridge(336, 1193, 1.41, -2)
        + crater(153, 1007, 72) + crater(82, 949, 21)
        + crater(815, 360, 51) + crater(756, 323, 16) + crater(996, 742, 25)
        + seam('M-12 1197L85 1170L105 1136L176 1107L193 1065M85 1170L147 1197L154 1216')
        + group(tread(745, 1090, 160, 44), 'translate(186 272) scale(.75)')
        + scree(390, 348, 1.2, [[-28, -13, 0.3], [19, 1, 0.6]])
        + scree(834, 477, 1.7, [[19, -16, 0.6], [-14, 27, 0.34]])
        + scree(963, 656, 2.5, [[-15, 14, 0.7], [-28, 16, 0.33], [10, -19, 0.41]])
        + scree(309, 1023, 2, [[-16, -20, 0.42], [5, -15, 0.3]]);
    const defs = grad('hollow', ['#2e475b', '#587288', '#92abbc'], 0.7, 1)
        + grad('rim', ['#c3d4de', '#809bac', '#455c72'], 0.7, 1);
    return svg(mapSize.width, mapSize.height, gravel() + group(dust, 'translate(270 474) scale(.52734375)')
        + near + rim, defs, '0 0 1080 1440');
}

module.exports = { lunarSurface, mapSize };
