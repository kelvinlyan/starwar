// Check the same texture names and regions that Creator will use, without opening the editor.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gameLoader } = require('./load-game.cjs');

const assets = path.join(__dirname, '..', 'assets');
const { textures, commandFrames, unitFrames, launchFrames, abilityFrames, invasionFrames, waveEventFrames, sentinelFrames, recordFrames } = gameLoader()('./SpriteSheet');
const { archiveKeys, archiveSpec } = gameLoader()('./Archives');
for (const key of archiveKeys) assert(recordFrames[archiveSpec(key, 1).icon], 'Missing archive artwork for ' + key);
const { accessoryKeys } = gameLoader()('./Accessories');
for (const key of accessoryKeys) {
    assert(sentinelFrames['sentry_' + key] && sentinelFrames['mini_' + key], 'Missing sentinel art for ' + key);
}
for (const name of ['cast', 'emp', 'shatter']) {
    for (let i = 0; i < 4; i++) assert(sentinelFrames[name + i], 'Missing animation frame ' + name + i);
}
const folder = path.join(assets, 'resources');
const seen = new Set();

function checkTexture(image) {
    const name = path.basename(image);
    const meta = JSON.parse(fs.readFileSync(image + '.meta', 'utf8'));
    const texture = Object.values(meta.subMetas).find(sub => sub.importer === 'texture');
    assert(texture && texture.name === 'texture', 'Missing /texture subasset for ' + name);
    assert(meta.files.includes(path.extname(name)), 'Missing source extension for ' + name);
    assert.equal(texture.userData.imageUuidOrDatabaseUri, meta.uuid, name + ' has a stale texture reference');
    assert.equal(meta.userData.redirect, texture.uuid, 'Invalid redirect for ' + name);
    assert(!seen.has(meta.uuid), 'Duplicate image UUID for ' + name);
    seen.add(meta.uuid);
    return texture.uuid;
}

function imageSize(file) {
    const bytes = fs.readFileSync(file);
    if (file.endsWith('.png')) {
        assert.equal(bytes.readUInt32BE(0), 0x89504e47, file + ' is not a PNG');
        return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    }
    assert.equal(bytes.readUInt16BE(0), 0xffd8, file + ' is not a JPEG');
    for (let i = 2; i + 9 < bytes.length && bytes[i] === 0xff;) {
        const marker = bytes[i + 1];
        if ([0xc0, 0xc1, 0xc2].includes(marker)) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
        if (marker === 0xda) break;
        i += 2 + bytes.readUInt16BE(i + 2);
    }
    assert.fail('Missing JPEG frame for ' + file);
}

function checkAtlas(file, frames) {
    const [width, height] = imageSize(file);
    const regions = Object.entries(frames);
    for (const [index, [key, [x, y, w, h]]] of regions.entries()) {
        assert([x, y, w, h].every(Number.isInteger) && x >= 0 && y >= 0 && w > 0 && h > 0
            && x + w <= width && y + h <= height, 'Invalid bounds for ' + key);
        for (let j = 0; j < index; j++) {
            const [other, [a, b, c, d]] = regions[j];
            assert(x + w <= a || a + c <= x || y + h <= b || b + d <= y, key + ' overlaps ' + other);
        }
    }
    console.log(path.basename(file) + '  ' + width + ' × ' + height + '  ' + regions.length + ' sprites');
}

for (const name of textures) {
    const files = fs.readdirSync(folder).filter(file => file.startsWith(name + '.') && /\.(jpg|png)$/.test(file));
    assert.equal(files.length, 1, name + ' must resolve to one texture');
    const file = path.join(folder, files[0]);
    checkTexture(file);
    const [width, height] = imageSize(file);
    assert(width && height, 'Empty texture ' + name);
    if (name === 'dispatches') assert.equal(height % 4, 0, 'Four banners must have equal heights');
}
const launch = path.join(assets, 'launch.jpg');
const scene = JSON.parse(fs.readFileSync(path.join(assets, 'scenes', 'Outpost.scene'), 'utf8'));
const ref = scene.find(node => node.launchArt)?.launchArt;
assert.equal(ref?.__expectedType__, 'cc.Texture2D', 'Missing launch texture in Outpost.scene');
assert.equal(ref.__uuid__, checkTexture(launch), 'Stale launch texture in Outpost.scene');
checkAtlas(launch, launchFrames);
const keys = new Set();
const { motionSheets } = gameLoader()('./MotionSheet');
for (const [file, atlas] of Object.entries({
    army: unitFrames, command: commandFrames, abilities: abilityFrames, invasion: invasionFrames, 'wave-events': waveEventFrames,
    sentinels: sentinelFrames, workshop: gameLoader()('./SpriteSheet').workshopFrames, records: recordFrames,
    ...Object.fromEntries(Object.entries(motionSheets).map(([key, value]) => [key, value.frames])),
})) {
    assert(textures.includes(file), 'Atlas not in the loader: ' + file);
    for (const key of Object.keys(atlas)) {
        assert(!keys.has(key), 'Duplicate key ' + key);
        keys.add(key);
    }
    checkAtlas(path.join(folder, file + '.png'), atlas);
}
console.log('Verified ' + seen.size + ' Cocos texture references.');

function checkMeta(file, importer) {
    const meta = JSON.parse(fs.readFileSync(file + '.meta', 'utf8'));
    assert.equal(meta.importer, importer, file);
    assert(meta.uuid && !seen.has(meta.uuid), 'Duplicate or missing UUID: ' + file);
    seen.add(meta.uuid);
    return meta;
}
for (const file of fs.readdirSync(path.join(assets, 'scripts')).filter(file => file.endsWith('.ts'))) {
    checkMeta(path.join(assets, 'scripts', file), 'typescript');
}
checkMeta(path.join(folder, 'sfx'), 'directory');
checkMeta(path.join(folder, 'music'), 'directory');
const audio = new Set();
const { Feedback } = gameLoader({ resources: { load: key => audio.add(key) } })('./Feedback');
new Feedback().load({ addComponent: () => ({}) });
const sounds = [...audio].filter(key => key.startsWith('sfx/'));
assert.deepEqual(sounds.map(key => key.slice(4) + '.wav').sort(),
    fs.readdirSync(path.join(folder, 'sfx')).filter(file => file.endsWith('.wav')).sort());
assert.deepEqual([...audio].filter(key => !key.startsWith('sfx/')).sort(), ['music/battle', 'music/home']);
for (const cue of audio) {
    const music = cue.startsWith('music/');
    const file = path.join(folder, cue + '.wav');
    assert(checkMeta(file, 'audio-clip').files.includes('.wav'), file);
    const data = fs.readFileSync(file);
    assert.equal(data.toString('ascii', 0, 4), 'RIFF', cue);
    assert.equal(data.toString('ascii', 8, 16), 'WAVEfmt ', cue);
    assert.equal(data.readUInt32LE(4) + 8, data.length, cue);
    assert.equal(data.readUInt16LE(20), 1, 'Expected PCM: ' + cue);
    assert.equal(data.readUInt16LE(22), music ? 2 : 1, cue);
    assert.equal(data.readUInt32LE(24), music ? 48000 : 24000, cue);
    assert.equal(data.readUInt16LE(34), 16, cue);
    assert.equal(data.toString('ascii', 36, 40), 'data', cue);
    assert.equal(data.readUInt32LE(40) + 44, data.length, cue);
    if (music) {
        assert.equal(data.readUInt32LE(40) / (48000 * 4), cue === 'music/home' ? 40 : 32, cue);
        assert.equal(data.readUInt32LE(44), 0, 'Nonzero loop start: ' + cue);
        assert.equal(data.readUInt32LE(data.length - 4), 0, 'Nonzero loop end: ' + cue);
    }
    let peak = 0;
    for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)));
    assert(peak > 500 && peak < 32767, 'Silent or clipped cue: ' + cue);
}
console.log(`Verified script metadata, ${sounds.length} in-game sound effects and 2 background music loops.`);
