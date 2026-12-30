// Keep the middle of each nine-slice quiet. Edge details fit inside the insets in Visuals.ts.
const {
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
    compass,
} = require('./vector.cjs');

const panels = {
    frame: ['#14273b', '#395169', 24],
    card: ['#20384d', '#304a60', 15],
    slot: ['#0e1d30', '#253f56', 13],
    titleBar: ['#243e53', '#243e53', 13],
    dock: ['#102034', '#293d51', 0],
    shortcut: ['#122338', '#314559', 26],
    steel: ['#2a4359', '#36536a', 16],
    silverReward: ['#1e394f', '#7291a5', 22],
    goldReward: ['#413832', '#b18656', 22],
    portrait: ['#243d53', '#49677d', 48],
    disabled: ['#142336', '#203349', 14],
};
const actions = {
    amber: ['#ffaf60', '#ff8749'],
    jade: ['#36d3b0', '#14b69b'],
    blue: ['#3c9feb', '#2880d5'],
    red: ['#ec6f62', '#d7534f'],
    deploy: ['#ffaf60', '#ff8749'],
};
const gauges = { health: mint, wave: amber, progress: '#59c9ec', track: '#091626' };
const chevron = path('M0 0H13L30 25L13 50H0L17 25Z', ink);

// Two clipped corners on the larger housings echo the slash in the title.
function housing(w, h, r, inset, fill) {
    const a = inset, b = w - inset, c = h - inset;
    const cut = r + a * (Math.SQRT2 - 1);
    return path(`M${cut} ${a} H${w-r} Q${b} ${a} ${b} ${r} V${h-cut} L${w-cut} ${c}
        H${r} Q${a} ${c} ${a} ${h-r} V${cut}Z`, fill);
}

function panel(key, w, h) {
    const [inside, edge, r] = panels[key];
    const border = key === 'frame' || key === 'portrait' ? 3 : 2;
    const clipped = key === 'frame' || key === 'shortcut';
    const face = (d, fill) => clipped ? housing(w, h, r, d, fill)
        : rect(d, d, w - 2 * d, h - 2 * d, Math.max(0, r - d), fill);
    let body = face(0, edge) + face(border, inside);
    if (key === 'disabled' || key === 'silverReward' || key === 'goldReward') return svg(w, h, body);
    // Shallow inset for list rows, cool light along the raised surfaces.
    const inset = key === 'slot';
    const sheen = inset ? ['#04132254', '#04132200', '#04132200', '#96cfff08']
        : ['#b1e2ff15', '#b1e2ff00', '#07152300', '#07152322'];
    body += face(border, 'url(#sheen)');
    if (!inset) {
        body += line(`M${r} 1H${w-r}`, '#b0ddf3', 2, 0.24);
    }
    if (clipped) {
        body += line(`M3 ${r-1}L${r-1} 3H${r+15}`, aqua, 3, 0.78);
        body += line(`M${w-r-11} ${h-3}H${w-r+1}L${w-3} ${h-r+1}`, dim, 3, 0.64);
    }
    if (key === 'dock') {
        const marks = path('M24 4H30L25 12H19Z M35 4H41L36 12H30Z M46 4H52L47 12H41Z', dim, 'none', 0, 0.54);
        body += marks + group(marks, `translate(${w} 0) scale(-1 1)`);
    }
    return svg(w, h, body, grad('sheen', sheen));
}

function action(key, w, h) {
    const main = key === 'deploy';
    const r = main ? 26 : 16;
    const lip = main ? 7 : 4;
    const [top, bottom] = actions[key];
    const defs = grad('face', [top, bottom], 0.24, 1);
    let body = rect(0, 0, w, h, r, bottom) + rect(0, 0, w, h, r, ink, 'none', 0, 0.19)
        + rect(0, 0, w, h - lip, r, 'url(#face)');
    if (main) {
        body += path('M8 101L45 6H75L18 151Q8 146 8 134Z M28 151L85 6H97L40 151Z', '#fff0bf', 'none', 0, 0.24);
        body += group(chevron, 'translate(417 54)', 0.35) + group(chevron, 'translate(440 54)', 0.85);
    }
    const a = r - 2;
    body += line(`M2 ${r}A${a} ${a} 0 0 1 ${r} 2H${w-r}A${a} ${a} 0 0 1 ${w-2} ${r}`, '#fff8e7', main ? 4 : 2, 0.34);
    return svg(w, h, body, defs);
}

function plate(key, w, h) {
    if (key in panels) return panel(key, w, h);
    if (key in actions) return action(key, w, h);
    if (key in gauges) return svg(w, h, rect(0, 0, w, h, 8, gauges[key]));
}
function perimeter(w, h) {
    const r = h * 0.445;
    let body =
        circle(0, 0, r, '#6cc8d8', 'none', 0, 0.045) +
        ring(0, 0, r, '#b5e1e9', 2, 0.63) +
        '<circle cx="0" cy="0" r="' +
        (r - 11) +
        '" stroke="#98cadc" stroke-width="2" stroke-dasharray="2 13.5" fill="none" opacity=".65"/>';
    body += repeat(4, (i) =>
        group(path('M-7 -218H7L0 -207Z', aqua) + line('M-15 -208H15', white, 3), 'rotate(' + 90 * i + ')')
    );
    return svg(w, h, group(body, 'translate(' + w / 2 + ' ' + h / 2 + ')'));
}

// Solid silhouettes and cutouts stay legible at 16 UI units.
const drop =
    path('M50 4C43 19 17 48 17 64A33 33 0 0 0 83 64C83 47 57 19 50 4Z', aqua) +
    path('M50 26V85Q73 83 73 63Q73 52 50 26', '#2481b1');
const gem =
    path('M7 37L26 15H74L93 37L50 89Z', '#54dcff') +
    path('M7 37H93L50 89Z', '#379fee') +
    path('M26 15L34 37L50 15L66 37L74 15Z', '#c2faff') +
    path('M34 37H66L50 89Z', '#79eeff');
const ore =
    path('M4 74L16 40L39 34L48 9L74 24L79 50L95 58L89 80L44 92Z', '#ffb14f') +
    path('M4 74L30 69L44 92L89 80L95 58L63 65L48 9L39 34L16 40L30 69Z', '#e57936') +
    path('M48 9L74 24L58 44Z M16 40L39 34L30 69Z M79 50L95 58L63 65Z', '#ffdb8c');
const plan =
    rect(13, 10, 73, 80, 7, '#488ee9') +
    rect(13, 10, 12, 80, 5, '#8dd7ff') +
    line('M38 29H58L71 42V62H38Z M39 78H70 M52 29V43H71', white, 5);
const bolt = path('M57 2L14 59H45L39 98L87 37H56L69 2Z', amber);
const shield = path('M50 6L87 21V49Q87 74 50 94Q13 74 13 49V21Z', aqua) + path('M50 17V81Q77 65 77 46V29Z', '#358bbb');
const cross = path('M38 11H62V38H89V62H62V89H38V62H11V38H38Z', mint);
const target = ring(50, 50, 31, white, 7) + circle(50, 50, 9, red) + line('M50 6V24M50 76V94M6 50H24M76 50H94', red, 7);
const trophy =
    path('M21 24H9Q9 56 37 54 M79 24H91Q91 56 63 54', 'none', '#ffbf61', 7) +
    path('M23 11H77V37Q77 62 56 65V77L74 81V89H26V81L44 77V65Q23 62 23 37Z', '#ffc263') +
    path('M43 17H31V39Q31 49 41 54L43 17Z', '#ffebac');
const mineral =
    path('M12 36L35 13H65L88 36V65L65 88H35L12 65Z', '#ffcb69') +
    circle(50, 50, 28, '#e18a30') +
    path('M50 30L66 50L50 70L34 50Z', '#ffe290');
const hub =
    path('M9 26H29L38 40H62L71 26H91L85 61L63 81H37L15 61Z', white) +
    rect(22, 43, 56, 20, 7, ink) +
    rect(34, 48, 32, 9, 4, aqua) +
    circle(50, 22, 9, aqua);
const symbols = {
    diamond: gem,
    coin: mineral,
    ore,
    oil: drop,
    plan,
    armor: shield,
    rate: bolt,
    repair: cross,
    target,
    trophy,
    shop:
        path('M12 40H88V87H12Z', white) +
        rect(40, 58, 21, 29, 2, ink) +
        path('M7 43L20 15H80L93 43Z', aqua) +
        line('M14 45H86', ink, 6) +
        path('M41 15H59L64 42H36Z', white),
    build:
        path('M9 83V46L39 27V83Z M47 83V9L89 34V83Z', white) +
        path('M54 41L79 56V68L54 53Z', aqua) +
        line('M19 57V72', ink, 6),
    upgrade: path('M50 8L91 43H66V69H34V43H9Z', white) + rect(34, 77, 32, 11, 2, aqua),
    manual:
        path('M10 24Q31 17 46 29V85Q29 75 10 83Z M54 29Q70 17 90 24V83Q70 75 54 85Z', white) +
        path('M66 23L78 21V55L72 51L66 55Z', '#24adcf'),
    sentry_hub: hub,
    daily: rect(17, 16, 66, 76, 7, white) + rect(34, 7, 32, 20, 5, aqua, ink, 4) + line('M33 55L46 67L68 42', ink, 8),
    pass:
        path('M6 25H94V43Q82 50 94 57V75H6V57Q18 50 6 43Z', '#f5f8ff') +
        line('M65 31V39M65 48V53M65 62V69', ink, 5) +
        at(compassIcon(), 38, 50, 0.47),
    offline: line('M42 12A39 39 0 1 0 85 30L85 12M85 30H68', white, 7) + line('M50 28V52L65 61', aqua, 8),
    clock: ring(50, 51, 38, white, 7) + line('M50 27V52L66 61', aqua, 7),
    capacity:
        circle(50, 32, 19, white) + path('M16 86V77C16 43 84 43 84 77V86Z', white) + line('M79 26V46M69 36H89', mint, 7),
    research:
        line('M31 11H69 M39 11V41L14 81Q10 90 23 90H77Q90 90 86 81L61 41V11', white, 7) +
        path('M24 80L35 64H65L76 80Z', mint) +
        circle(51, 53, 5, aqua),
    damage:
        path('M9 73L18 64L31 76L69 38L56 25L92 8L85 47L77 39L37 79L45 87L36 96Z', amber) +
        line('M18 84L9 93M17 55L47 85', white, 8),
    skull:
        path('M18 66V37A32 30 0 0 1 82 37V66L67 73V89H33V73Z', white) +
        path('M26 42L45 49V59L26 56ZM74 42L55 49V59L74 56Z', ink) +
        rect(46, 77, 8, 13, 2, ink),
    lock:
        line('M28 46V30A22 22 0 1 1 72 30V46', dim, 9) +
        rect(14, 39, 72, 51, 8, dim) +
        circle(50, 60, 7, ink) +
        rect(47, 59, 6, 17, 3, ink),
    video: rect(6, 20, 88, 61, 9, white) + path('M41 33L69 50L41 67Z', ink),
    alert: circle(50, 50, 38, '#ff6857', ink, 8),
    check: line('M14 53L38 77L86 23', mint, 12),
    close: line('M23 23L77 77M77 23L23 77', white, 10),
    back: line('M43 18L12 50L43 82M12 50H88', white, 9),
    arrow: line('M33 18L66 50L33 82', amber, 9),
    pause: rect(19, 17, 22, 66, 5, white) + rect(59, 17, 22, 66, 5, white),
    play: path('M23 13L89 50L23 87Z', mint),
    plus: line('M19 50H81M50 19V81', white, 10),
    minus: line('M19 50H81', white, 10),
    speaker: path('M10 33H29L53 14V86L29 67H10Z', white) + line('M65 32Q83 50 65 68M76 21Q104 50 76 79', aqua, 6),
    musicNote:
        path('M30 22L85 9V65H75V32L40 40V76H30Z', white) +
        circle(25, 75, 15, white) + circle(70, 64, 15, white),
    damageDigits:
        line('M12 42L25 32V79M47 44Q47 31 64 31Q81 31 81 44Q81 54 65 64L48 79H84', white, 10) +
        line('M31 12L36 19M54 6V16M77 12L72 19', aqua, 6),
    medal:
        path('M16 12H35L50 43L65 12H84L60 55H40Z', blue) + circle(50, 67, 25, '#ffbb52') + circle(50, 67, 12, '#ffe6a3'),
    rank: path('M8 27L32 47L50 13L68 47L92 27L80 77H20Z', amber) + rect(21, 82, 58, 7, 1, '#ffe2a1'),
    chip: chip(aqua),
    tech: chip('#ffab86'),
    heart: path('M50 90L12 51C-8 18 33 -2 50 28C67 -2 108 18 88 51Z', red),
    spark: path(compass, '#ffdfa4'),
    compass: ring(50, 50, 40, aqua, 6) + circle(50, 50, 13, white),
    beacon: line('M17 72Q17 25 50 25Q83 25 83 72M9 80H91', white, 9) + circle(50, 55, 15, red),
};
function chip(c) {
    const pins = repeat(4, (i) => at(line('M30 6V20M50 6V20M70 6V20', c, 7), 50, 50, 1, 90 * i));
    return pins + rect(16, 16, 68, 68, 8, c) + rect(29, 29, 42, 42, 4, ink) + path('M50 35L65 50L50 65L35 50Z', c);
}
function compassIcon() {
    return path(compass, '#17aacb');
}
function wordmark() {
    const body =
        '<text x="354" y="187" text-anchor="middle" font-family="Microsoft YaHei, Noto Sans SC, sans-serif" font-size="138" font-weight="900" letter-spacing="12" fill="#f3f7f7">无限冲锋</text>';
    return svg(700, 251, group(body, 'translate(13 0) skewX(-9)') + path('M676 65H690L650 195H636Z', '#ff9755'));
}
function skin(key, [, , w, h]) {
    if (key === 'perimeter') return perimeter(w, h);
    if (key === 'logo') return wordmark();
    if (key in symbols) return icon(symbols[key]);
    return plate(key, w, h);
}
module.exports = { skin, wordmark, symbols };
