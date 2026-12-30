// Find disconnected sprite islands by opacity rather than assuming even padding in the artwork.
// Keep the original alpha fringe, then let the packer scale each piece with its aspect ratio intact.
const sharp = require('sharp');
const assert = require('node:assert/strict');

async function sprites(file, columns = 4, rows = 4) {
    const {
        data,
        info: { width, height },
    } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const ids = new Int32Array(width * height);
    const queue = new Int32Array(ids.length);
    const parts = [null];
    for (let start = 0; start < ids.length; start++) {
        if (ids[start] || data[4 * start + 3] < 80) continue;
        const id = parts.length;
        ids[start] = id;
        queue[0] = start;
        let size = 1,
            x0 = width,
            x1 = 0,
            y0 = height,
            y1 = 0;
        for (let i = 0; i < size; i++) {
            const n = queue[i],
                x = n % width,
                y = Math.floor(n / width);
            x0 = Math.min(x, x0);
            x1 = Math.max(x, x1);
            y0 = Math.min(y, y0);
            y1 = Math.max(y, y1);
            for (let v = Math.max(y - 1, 0); v <= Math.min(y + 1, height - 1); v++) {
                for (let u = Math.max(x - 1, 0); u <= Math.min(x + 1, width - 1); u++) {
                    const z = v * width + u;
                    if (ids[z] || data[4 * z + 3] < 80) continue;
                    queue[size++] = z;
                    ids[z] = id;
                }
            }
        }
        parts.push({ id, x0, y0, x1, y1, size });
    }
    const cells = Array.from({ length: columns * rows }, () => []);
    for (const box of parts.slice(1)) {
        if (box.size < 150) continue;
        const x = Math.floor((columns * (box.x0 + box.x1)) / (width * 2));
        const y = Math.floor((rows * (box.y0 + box.y1)) / (height * 2));
        cells[x + columns * y].push(box);
    }
    if (require.main === module) {
        console.log(file, width, height);
        cells.forEach((cell, i) =>
            console.log(i, cell.map((b) => [b.x0, b.y0, b.x1, b.y1, b.size].join(',')).join('  '))
        );
        return;
    }
    return Promise.all(
        cells.map((cell, index) => {
            assert(
                cell.some((b) => b.size > 2000),
                'Missing artwork at ' + file + ' #' + index
            );
            const owned = new Set(cell.map((b) => b.id));
            const ox = Math.min(...cell.map((b) => b.x0)) - 2,
                oy = Math.min(...cell.map((b) => b.y0)) - 2;
            const w = Math.max(...cell.map((b) => b.x1)) - ox + 3,
                h = Math.max(...cell.map((b) => b.y1)) - oy + 3;
            const rgba = Buffer.alloc(w * h * 4);
            for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++) {
                    const u = x + ox,
                        v = y + oy;
                    if (u < 0 || v < 0 || u >= width || v >= height) continue;
                    const n = v * width + u;
                    if (!owned.has(ids[n])) {
                        if (ids[n] || !data[n * 4 + 3]) continue;
                        let near = false;
                        for (let i = -1; i <= 1; i++)
                            for (let j = -1; j <= 1; j++) {
                                if (owned.has(ids[n + i * width + j])) near = true;
                            }
                        if (!near) continue;
                    }
                    data.copy(rgba, (y * w + x) * 4, n * 4, n * 4 + 4);
                }
            return sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
                .png()
                .toBuffer();
        })
    );
}
module.exports = { sprites };
if (require.main === module)
    (async () => {
        for (const file of process.argv.slice(2)) await sprites(file);
    })();
