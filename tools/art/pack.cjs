// Each runtime texture is built from project-local sources. No AI calls or downloads at build time.
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { gameLoader } = require('../load-game.cjs');
const { sprites } = require('./sheet.cjs');
const { lunarSurface, mapSize } = require('./terrain.cjs');
const fx = require('./effects.cjs');
const { buildMotion } = require('./motion.cjs');
const { white, amber, ink, svg, rect, grad, circle, ring, line, group, at, icon, repeat } = require('./vector.cjs');
const { skin, wordmark, symbols } = require('./skin.cjs');
const { skills, records, drones, up, explosion, aim, grid, fire } = require('./modules.cjs');
const {
    abilityFrames,
    commandFrames,
    unitFrames,
    sentinelFrames,
    invasionFrames,
    workshopFrames,
    waveEventFrames,
    recordFrames,
    launchFrames,
} = gameLoader()('./SpriteSheet');

const root = path.join(__dirname, '../..');
const source = (name) => path.join(root, 'art', name + '.png');
const dest = (name) => path.join(root, 'assets/resources', name);
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const blank = (width, height) => sharp({ create: { width, height, channels: 4, background: transparent } });
const fit = (input, w, h) => sharp(input).resize(w, h, { fit: 'contain', background: transparent }).png().toBuffer();
const jpg = { quality: 93, chromaSubsampling: '4:4:4' };

async function pack(file, frames, inputs, w, h) {
    const layers = [];
    for (const [name, region] of Object.entries(frames)) {
        const [left, top, width, height] = region;
        const input = inputs[name];
        assert(input, 'Missing source for ' + name);
        const image = await fit(input, width, height);
        layers.push({ input: image, left, top });
    }
    await blank(w, h)
        .composite(layers)
        .png()
        .toFile(dest(file + '.png'));
    console.log(file, w, h, layers.length);
}

function stars(w, h, n) {
    return repeat(n, (i) =>
        circle(
            (73 * i * i + 221 * i + 63) % w,
            (149 * i * i + 137 * i + 31) % h,
            1 + (i % 8 === 0),
            white,
            'none',
            0,
            0.12 + (i % 5) * 0.08
        )
    );
}
function galaxy() {
    const light = grad('sky', ['#0e1d30', '#142b42', '#0b1c2e'], 0.26, 1);
    const space =
        rect(0, 0, 810, 1440, 0, 'url(#sky)') +
        stars(810, 1440, 167) +
        circle(929, 280, 298, '#23506a', 'none', 0, 0.19) +
        ring(930, 278, 344, '#5699b7', 1, 0.18) +
        ring(930, 278, 459, '#5699b7', 1, 0.12) +
        group(ring(175, 960, 275, '#6aabbb', 2, 0.09), 'rotate(-26 175 960) translate(0 655) scale(1.7 .31)');
    return svg(810, 1440, space, light);
}
function strip(i) {
    const color = ['#315f78', '#975949', '#80624d', '#356460'][i];
    const glow = grad('ribbon', ['#112136', color], 1, 0.3);
    const scene =
        rect(0, 0, 1080, 270, 0, 'url(#ribbon)') +
        stars(1080, 270, 53) +
        circle(852, 195, 203, white, 'none', 0, 0.085) +
        ring(852, 195, 228, white, 1, 0.32) +
        line('M473 270L1080 16', white, 2, 0.25) +
        circle(671, 187, 5, white);
    return svg(1080, 270, scene, glow);
}
async function backgrounds(crew, stations) {
    await sharp(source('horizon')).resize(900, 1600).jpeg(jpg).toFile(dest('frontier.jpg'));
    await sharp(source('shelf')).resize({ ...mapSize, fit: 'fill' }).composite([{ input: lunarSurface() }]).jpeg(jpg).toFile(dest('basin.jpg'));
    await sharp(galaxy()).jpeg(jpg).toFile(dest('hangar.jpg'));
    const banners = [];
    for (const [i, subject] of [crew[0], crew[8], stations[12], stations[11]].entries()) {
        const art = await fit(subject, 337, 236);
        banners.push({ input: strip(i), left: 0, top: 270 * i }, { input: art, left: 666, top: 270 * i + 16 });
    }
    await blank(1080, 1080).composite(banners).jpeg(jpg).toFile(dest('dispatches.jpg'));
    const [tx, ty, tw, th] = launchFrames.track;
    const [fx, fy, fw, fh] = launchFrames.fill;
    const scene = await sharp(source('horizon')).resize(720, 1280).png().toBuffer();
    await blank(720, 1328)
        .composite([
            { input: scene, left: 0, top: 0 },
            { input: await fit(wordmark(), 412, 148), left: 154, top: 98 },
            { input: svg(tw, th, rect(0, 0, tw, th, 0, '#405368')), left: tx, top: ty },
            { input: svg(fw, fh, rect(0, 0, fw, fh, 0, amber)), left: fx, top: fy },
        ])
        .jpeg(jpg)
        .toFile(path.join(root, 'assets/launch.jpg'));
}

async function events(crew, stations) {
    const badge = (body) => icon(circle(50, 50, 49, ink) + at(body, 50, 50, 0.82));
    const plus = badge(symbols.plus);
    const paired = [
        [stations[11]],
        [icon(symbols.ore), plus],
        [icon(symbols.oil), plus],
        [crew[13], badge(up)],
        [crew[12], badge(symbols.heart)],
        [crew[14], badge(explosion)],
        [crew[14], plus],
        [crew[12], crew[12]],
        [icon(symbols.capacity), plus],
        [crew[0], crew[0]],
        [crew[0], badge(symbols.check)],
        [icon(symbols.research), badge(symbols.check)],
    ];
    const inputs = {};
    for (const [i, key] of Object.keys(waveEventFrames).entries()) {
        const [art, tag] = paired[i];
        const layers = [{ input: await fit(art, 86, 86), left: tag ? 0 : 5, top: tag ? 0 : 5 }];
        if (tag) layers.push({ input: await fit(tag, 44, 44), left: 51, top: 51 });
        inputs[key] = await blank(96, 96).composite(layers).png().toBuffer();
    }
    await pack('wave-events', waveEventFrames, inputs, 384, 288);
}

async function build() {
    const [crew, stations] = await Promise.all(['vanguard', 'stations'].map((name) => sprites(source(name))));
    await backgrounds(crew, stations);
    const team = Object.fromEntries(Object.entries(unitFrames).map(([key, [x, y]]) =>
        [key, crew[Math.floor(y / 272) * 4 + Math.floor(x / 272)]]));
    await pack('army', unitFrames, team, 1088, 1088);
    await pack('records', recordFrames, records, 640, 640);

    const commandArt = {};
    for (const [name, frame] of Object.entries(commandFrames)) commandArt[name] = skin(name, frame);
    Object.assign(commandArt, {
        barracks: stations[0],
        tankCamp: stations[1],
        airCamp: stations[2],
        hq: crew[7],
        driller: stations[7],
        pad: stations[15],
        supplies: stations[13],
        chest: stations[12],
        drone: stations[11],
        goldMine: stations[3],
        oilRefinery: stations[4],
        goldWorks: stations[5],
        bountyCenter: stations[6],
    });
    await pack('command', commandFrames, { ...commandArt, ...fx.command }, 1728, 1736);
    await pack(
        'invasion',
        invasionFrames,
        {
            bulwark: stations[8],
            reaper: stations[9],
            brood: stations[10],
            carapace: icon(symbols.armor),
            frenzy: icon(fire),
            hatch: icon(aim),
            gear: icon(grid),
            manual: icon(symbols.manual),
            speaker: icon(symbols.speaker),
        },
        720,
        324
    );
    await pack('workshop', workshopFrames, { fabricator: stations[14], chip: icon(symbols.chip) }, 512, 384);
    fs.writeFileSync(dest('diamond.png'), await fit(icon(symbols.diamond), 128, 128));
    const botArt = {};
    for (const [name, sprite] of Object.entries(drones)) {
        botArt['sentry_' + name] = sprite;
        botArt['mini_' + name] = sprite;
    }
    await pack('sentinels', sentinelFrames, { ...botArt, ...fx.sentinels }, 1024, 1024);
    await pack('abilities', abilityFrames, { ...skills, ...fx.abilities, wingFX: crew[8] }, 896, 752);
    await events(crew, stations);
    await buildMotion();
}

build().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
