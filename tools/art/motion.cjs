// Bake the articulated rigs at build time. In battle each frame is an ordinary
// atlas region, shared by every actor of the same kind, including mirror copies.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { gameLoader } = require('../load-game.cjs');
const { svg } = require('./vector.cjs');
const { defs } = require('./rig.cjs');
const { soldier, gun } = require('./infantry.cjs');
const { tank, mech, worker } = require('./vehicles.cjs');
const { jet, carrier } = require('./aircraft.cjs');
const { motionSheets, bodyMotion, artSpan, grip, gunLength, gunHeight, fxClips, clipFrames } =
    gameLoader()('./MotionSheet');
const dest = path.join(__dirname, '../../assets/resources');

function draw(name, width, height) {
    const [category, kind, clip, index] = name.split('_');
    const sprite = (ink, view, extra = '') => svg(width * 3, height * 3, ink, defs + extra, view);
    if (category === 'fx') {
        const { effect, lights } = require('./ordnance.cjs');
        return sprite(effect(kind, +clip, fxClips[kind]), '0 0 100 100', lights);
    }
    if (category === 'work') return sprite(worker(kind, +clip), '-3 -3 106 106');
    if (category === 'gun') return sprite(gun(kind), [-grip, -gunHeight / 2, gunLength, gunHeight].join(' '));
    const box = [(100 - artSpan) / 2, (100 - artSpan) / 2, artSpan, artSpan].join(' ');
    const rig = {
        rifle: soldier,
        flamer: soldier,
        heavy: soldier,
        elite: soldier,
        tank,
        tank2: tank,
        tank3: (_, m) => mech(m),
        fighter: jet,
        fighter2: jet,
        carrier: (_, m) => carrier(m),
    }[kind];
    if (rig) return sprite(rig(kind, bodyMotion(kind, clip, +index)), box);
    return sprite(require('./creatures.cjs').creature(kind, clip, +index, clipFrames[clip]), box);
}

async function buildMotion(names = Object.keys(motionSheets)) {
    for (const name of names) {
        const { frames, width, height } = motionSheets[name];
        const layers = [];
        for (const [key, [left, top, w, h]] of Object.entries(frames)) {
            const vector = draw(key, w, h);
            const input = await sharp(vector).resize(w, h, { fit: 'fill' }).png().toBuffer();
            layers.push({ input, left, top });
        }
        const sheet = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
            .composite(layers)
            .png({ compressionLevel: 9 })
            .toBuffer();
        fs.writeFileSync(path.join(dest, name + '.png'), sheet);
        console.log(name, width, height, layers.length, Math.ceil(sheet.length / 1024) + 'KB');
    }
}
if (require.main === module) {
    const names = process.argv.slice(2);
    buildMotion(names.length ? names : undefined).catch(err => {
        console.error(err);
        process.exitCode = 1;
    });
}
module.exports = { buildMotion, draw };
