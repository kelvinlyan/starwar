// Local preview for the Web Mobile build. Only the compiled game is served.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '../build/web-mobile');
const port = 7862;
const address = 'http://127.0.0.1:' + port + '/';
const mime = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.wasm': 'application/wasm',
    '.wav': 'audio/wav',
    '.svg': 'image/svg+xml',
};
if (!fs.existsSync(path.join(root, 'index.html'))) {
    console.error('请先使用 Cocos Creator 构建 Web Mobile，配置见 tools/cute-web.json。');
    process.exit(1);
}
const server = http.createServer((request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end();
    let name;
    try {
        name = decodeURIComponent(new URL(request.url, address).pathname);
    } catch {
        return response.writeHead(400).end();
    }
    if (name === '/favicon.ico') return response.writeHead(204).end();
    if (name.includes('\0') || name.includes(':')) return response.writeHead(400).end();
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + path.sep)) return response.writeHead(404).end();
    fs.stat(file, (error, stat) => {
        if (error || !stat.isFile()) return response.writeHead(404).end();
        response.writeHead(200, {
            'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control': 'no-store',
            'X-Preview-Game': 'cute',
        });
        if (request.method === 'HEAD') return response.end();
        const data = fs.createReadStream(file);
        data.on('error', () => response.destroy());
        data.pipe(response);
    });
});
function openBrowser() {
    if (process.platform === 'win32' && process.argv.includes('--open')) {
        const opener = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
            windowsHide: true,
            detached: true,
            stdio: 'ignore',
        });
        opener.on('error', () => console.log('请在浏览器中打开 ' + address));
        opener.unref();
    }
}
server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    const occupied = () => {
        console.error('本机端口 7862 已被占用。');
        process.exitCode = 1;
    };
    http.get(address, { timeout: 1500 }, (response) => {
        response.resume();
        if (response.headers['x-preview-game'] === 'cute') openBrowser();
        else occupied();
    })
        .on('timeout', function () {
            this.destroy();
        })
        .on('error', occupied);
});
server.listen(port, '127.0.0.1', () => {
    console.log('cute · 无限冲锋  ' + address);
    console.log('试玩时请保留这个窗口，结束后可关闭窗口或按 Ctrl+C。');
    openBrowser();
});
