const fs = require("fs");
const zlib = require("zlib");

const size = 512;
const raw = Buffer.alloc(size * (1 + size * 3));

for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 3);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
        const dx = x - 256;
        const dy = y - 256;
        const d1 = Math.max(Math.abs(dx), Math.abs(dy));
        const d2 = Math.max(Math.abs((dx - dy) / Math.SQRT2), Math.abs((dx + dy) / Math.SQRT2));
        const etoile = Math.min(d1, d2);
        const centre = Math.hypot(dx, dy);

        // Fond bleu nuit (#070d17)
        let r = 7, g = 13, b = 23;

        if (etoile <= 170 && etoile >= 152) {
            // Bordure dorée (#fbbf24)
            r = 251; g = 191; b = 36;
        } else if (etoile < 152) {
            // Intérieur vert émeraude (#0d3b36)
            r = 13; g = 59; b = 54;
            if ((centre <= 46 && centre >= 34) || centre <= 16) {
                r = 251; g = 191; b = 36;
            }
        }

        const p = rowStart + 1 + x * 3;
        raw[p] = r;
        raw[p + 1] = g;
        raw[p + 2] = b;
    }
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c;
}

function chunk(type, data) {
    const typeBuf = Buffer.from(type);
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);

    const combined = Buffer.concat([typeBuf, data]);
    let c = 0xffffffff;
    for (let i = 0; i < combined.length; i++) c = crcTable[(c ^ combined[i]) & 0xff] ^ (c >>> 8);

    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
    return Buffer.concat([lenBuf, combined, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8;
ihdr[9] = 2;

const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
]);

fs.writeFileSync("icon.png", png);
console.log("icon.png créé avec succès !");