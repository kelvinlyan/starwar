// Combat FX use directional streaks and expanding rings instead of opaque bursts.
// The existing simulation and pooled draw layers drive their lifetimes.
const {
    white,
    aqua,
    amber,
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
    at,
    icon,
    repeat,
    compass,
} = require('./vector.cjs');
const { symbols: s } = require('./skin.cjs');
const { up, down, fire, dice, duplicate, clock, snow } = require('./modules.cjs');

// Local glow only. The pad and both aircraft already contain the solid cyan parts.
const halo = '<radialGradient id="halo"><stop stop-color="#baffff"/>' +
    '<stop offset=".44" stop-color="#53f5ed" stop-opacity=".5"/>' +
    '<stop offset="1" stop-color="#3af4eb" stop-opacity="0"/></radialGradient>';
function padLights() {
    const lamp = (x, y, angle) =>
        `<g transform="translate(${x} ${y}) rotate(${angle})">` +
        '<ellipse rx="49" ry="26" fill="url(#halo)"/>' + rect(-20, -3, 40, 6, 2, '#ecffff') + '</g>';
    return svg(174, 90, lamp(66, 140, 17) + lamp(208, 158, 0) + lamp(339, 136, -20), halo, '0 0 394 203');
}
function exhaust() {
    const jets = repeat(2, i => {
        const y = 20 + i * 40;
        return `<g transform="translate(0 ${y})">` +
            '<ellipse cx="84" rx="34" ry="19" fill="url(#halo)"/>' +
            path('M0 0L96 -9Q112 0 96 9Z', 'url(#plume)') +
            path('M32 0L100 -3V3Z', '#deffff') + '</g>';
    });
    return svg(112, 80, jets, halo + grad('plume', ['#21e8ff00', '#2cecff', '#aaffff'], 1, 0));
}

function streak(color, tip) {
    return svg(
        196,
        36,
        path('M0 18L170 8L194 18L170 28Z', 'url(#tail)') + rect(111, 15, 80, 6, 3, white) + circle(182, 18, 8, tip),
        grad('tail', [color + '00', color, color], 1, 0)
    );
}
function fragments(n, color, ratio = 1) {
    return repeat(n, (i) =>
        at(
            path('M45 25L50 3L55 24L49 34Z', i % 3 ? color : white),
            50,
            50,
            (0.62 + (i % 4) * 0.1) * ratio,
            (360 * i) / n + ((8 * i) % 17)
        )
    );
}
const flash = path(compass, white) + at(path(compass, amber), 50, 50, 0.58, 45);
const hit = circle(50, 50, 14, white) + fragments(6, amber);
const impact = ring(50, 50, 42, amber, 4) + circle(50, 50, 36, red, 'none', 0, 0.28) + fragments(8, white, 0.8);
const flame = (phase) =>
    svg(
        200,
        120,
        path('M4 60L165 3Q211 60 165 117Z', 'url(#cone)') +
            path('M5 60L141 31L125 47L187 57L102 72L145 91Z', '#ff8e37', 'none', 0, 0.78) +
            path(phase ? 'M4 60L102 47L85 60L117 70L39 67Z' : 'M4 60L75 50L112 53L78 66L96 74Z', '#ffecad') +
            repeat(5, (i) =>
                circle(88 + ((i * 57 + phase * 25) % 105), 36 + ((i * 37 + phase * 8) % 49), 3 + (i % 3), '#ffce79')
            ),
        grad('cone', ['#ff7621', '#ff813e70', '#ff5b1810'], 1, 0)
    );
const command = {
    padLights: padLights(),
    exhaust: exhaust(),
    visor: svg(56, 24, '<ellipse cx="28" cy="12" rx="28" ry="12" fill="url(#halo)"/>' +
        rect(21, 9, 14, 6, 3, white), halo),
    shadow: svg(110, 17, '<ellipse cx="55" cy="8.5" rx="54" ry="8.3" fill="white" opacity=".63"/>'),
    flash: icon(flash),
    tracer: streak('#ffad48', '#fff1b9'),
    beam: streak('#5de7ff', white),
    rocket: svg(
        110,
        44,
        path('M0 22L47 13V31Z', amber) +
            path('M38 5L54 11H87L107 22L87 33H54L38 39Z', white, ink, 3) +
            rect(64, 12, 10, 20, 0, red)
    ),
    fireball: svg(110, 50, path('M2 24L82 4L107 23L85 46Z', '#ff6b37') + path('M33 25L83 12L99 25L83 36Z', '#ffde70')),
    fireA: flame(0),
    fireB: flame(1),
    claws: icon(repeat(3, (i) => at(path('M28 75L61 15L57 39Z', i === 1 ? white : red), 33 + 20 * i, 50, 1.16))),
    hit: icon(hit),
    blast: icon(fragments(9, amber) + circle(50, 50, 21, '#fff1ac')),
    explosion: icon(impact),
    splat: icon(
        repeat(7, (i) => at(path('M42 28L50 7L56 31Z', i % 2 ? red : '#4e455b'), 50, 50, 0.62 + 0.11 * (i % 4), i * 53))
    ),
};
const brackets = repeat(4, (i) => at(line('M9 30V10H30', red, 9), 50, 50, 1, i * 90));
const pulse = ring(50, 50, 41, aqua, 4) + ring(50, 50, 33, white, 2) + circle(50, 50, 30, aqua, 'none', 0, 0.21);
const arc = 'M3 35L54 27L68 42L116 13L134 39L211 31';
const abilities = {
    arcFX: svg(214, 68, line(arc, '#259bd4', 12, 0.8) + line(arc, '#afffff', 5)),
    igniteFX: icon(fire),
    impactFX: icon(impact),
    lockFX: icon(brackets),
    orbitalFX: svg(
        142,
        258,
        rect(20, 0, 102, 251, 0, 'url(#shaft)') +
            path('M53 0H87L82 254H59Z', white) +
            path('M5 251L56 224L71 184L86 224L137 251Z', aqua, 'none', 0, 0.7),
        grad('shaft', ['#47c5fc00', '#27bffc', '#65ecff', '#27bffc', '#47c5fc00'], 1, 0)
    ),
    pulseFX: icon(pulse),
    slowFX: icon(down),
    warningFX: icon(
        ring(50, 50, 43, red, 4) +
            circle(50, 50, 39, red, 'none', 0, 0.19) +
            repeat(4, (i) => at(path('M41 2H59L50 19Z', amber), 50, 50, 1, i * 90))
    ),
};
function dome() {
    return svg(
        192,
        108,
        path('M6 90A90 85 0 0 1 186 90Q96 116 6 90Z', 'url(#shield)', aqua, 4) +
            path('M18 59Q40 7 99 11', 'none', white, 3, 0.8),
        '<radialGradient id="shield" cx=".5" cy=".8" r=".75"><stop stop-color="#50eaff" stop-opacity=".03"/><stop offset=".78" stop-color="#38cdec" stop-opacity=".22"/><stop offset="1" stop-color="#47daf4" stop-opacity=".93"/></radialGradient>'
    );
}
const node = path('M9 45L28 17H72L91 45V72L66 87H34L9 72Z', '#263b4b', ink, 3);
const sentinels = {
    armedMine: icon(node + ring(50, 47, 21, dim, 6) + circle(50, 47, 13, red) + circle(46, 43, 4, white)),
    barricade: icon(
        rect(6, 29, 88, 44, 6, ink, dim, 3) +
            rect(10, 36, 80, 30, 1, amber) +
            repeat(3, (i) => at(path('M36 66L53 36H65L48 66Z', ink), 26 + 24 * i))
    ),
    shieldDome: dome(),
    captureNet: icon(
        repeat(2, (i) =>
            at(
                repeat(4, (j) => line('M' + (16 + j * 22) + ' 15V85', aqua, 3)),
                50,
                50,
                1,
                45 + 90 * i
            )
        ) + ring(50, 50, 45, white, 2)
    ),
    frostField: icon(
        circle(50, 50, 45, blue, 'none', 0, 0.38) +
            ring(50, 50, 44, aqua, 3) +
            repeat(6, (i) => at(at(snow, 50, 12, 0.18), 50, 50, 1, i * 60))
    ),
    vortex: icon(
        repeat(3, (i) => at(path('M33 91C-2 62 15 18 68 20C21 37 24 62 33 91Z', '#a994ed'), 50, 50, 1, i * 120)) +
            circle(50, 50, 16, '#312b5a')
    ),
    projector: icon(pulse),
    stunStars: icon(
        ring(50, 50, 35, amber, 4) + repeat(3, (i) => at(at(path(compass, '#ffe080'), 50, 16, 0.28), 50, 50, 1, 120 * i))
    ),
    iceShards: icon(snow),
    netBurst: icon(fragments(9, aqua)),
    oreBurst: icon(s.ore),
    healBurst: icon(s.repair),
    overclock: icon(s.rate),
    hologram: icon(at(duplicate, 50, 50, 0.85)),
    replicate: icon(duplicate),
    dice: icon(dice),
    discovery: icon(s.research),
    commandStar: icon(s.rank),
    hourglass: icon(clock),
    shieldHit: icon(fragments(7, aqua)),
    ignition: icon(path(compass, white) + circle(50, 50, 9, aqua)),
    debuff: icon(down),
    buff: icon(up),
    comet: icon(at(flash, 50, 50, 1, 22)),
};
for (let i = 0; i < 4; i++) {
    sentinels['cast' + i] = icon(
        at(fragments(6, amber), 50, 50, 0.58 + 0.12 * i, 12 * i) + ring(50, 50, 9 + 8 * i, white, 4 - i)
    );
    sentinels['emp' + i] = icon(
        ring(50, 50, 12 + 11 * i, aqua, 5 - i) +
            ring(50, 50, 7 + 10 * i, white, 3 - i * 0.5) +
            at(fragments(8, aqua), 50, 50, 0.35 + 0.2 * i, i * 18)
    );
    sentinels['shatter' + i] = icon(
        repeat(10, (k) =>
            at(
                path('M43 7L54 12L52 25Z', k % 2 ? aqua : white),
                50,
                50,
                0.38 + 0.17 * i + 0.03 * (k % 3),
                36 * k + i * 10
            )
        )
    );
}
module.exports = { command, abilities, sentinels };
