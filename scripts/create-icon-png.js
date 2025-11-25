/**
 * Create a 128x128 PNG icon using pure JavaScript (no dependencies)
 * This creates a simple gradient icon with "T" letter
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// PNG creation helpers
function createPNG(width, height, pixels) {
    const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    
    // IHDR chunk
    const ihdrData = Buffer.alloc(13);
    ihdrData.writeUInt32BE(width, 0);
    ihdrData.writeUInt32BE(height, 4);
    ihdrData[8] = 8;  // bit depth
    ihdrData[9] = 6;  // color type (RGBA)
    ihdrData[10] = 0; // compression
    ihdrData[11] = 0; // filter
    ihdrData[12] = 0; // interlace
    const ihdr = createChunk('IHDR', ihdrData);
    
    // IDAT chunk (compressed pixel data)
    const rawData = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
        rawData[y * (width * 4 + 1)] = 0; // filter byte
        for (let x = 0; x < width; x++) {
            const idx = y * (width * 4 + 1) + 1 + x * 4;
            const pIdx = (y * width + x) * 4;
            rawData[idx] = pixels[pIdx];     // R
            rawData[idx + 1] = pixels[pIdx + 1]; // G
            rawData[idx + 2] = pixels[pIdx + 2]; // B
            rawData[idx + 3] = pixels[pIdx + 3]; // A
        }
    }
    const compressed = zlib.deflateSync(rawData, { level: 9 });
    const idat = createChunk('IDAT', compressed);
    
    // IEND chunk
    const iend = createChunk('IEND', Buffer.alloc(0));
    
    return Buffer.concat([signature, ihdr, idat, iend]);
}

function createChunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    
    const typeBuffer = Buffer.from(type);
    const crcData = Buffer.concat([typeBuffer, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(crcData), 0);
    
    return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buffer) {
    let crc = 0xFFFFFFFF;
    const table = new Uint32Array(256);
    
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let j = 0; j < 8; j++) {
            c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[i] = c;
    }
    
    for (let i = 0; i < buffer.length; i++) {
        crc = table[(crc ^ buffer[i]) & 0xFF] ^ (crc >>> 8);
    }
    
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Create 128x128 icon
const size = 128;
const pixels = new Uint8Array(size * size * 4);

// Helper functions
function setPixel(x, y, r, g, b, a = 255) {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    pixels[idx] = r;
    pixels[idx + 1] = g;
    pixels[idx + 2] = b;
    pixels[idx + 3] = a;
}

function drawRoundedRect(x, y, w, h, radius, r, g, b, a = 255) {
    for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
            // Check corners
            let inRect = true;
            
            // Top-left
            if (px < x + radius && py < y + radius) {
                const dx = px - (x + radius);
                const dy = py - (y + radius);
                if (dx * dx + dy * dy > radius * radius) inRect = false;
            }
            // Top-right
            if (px >= x + w - radius && py < y + radius) {
                const dx = px - (x + w - radius - 1);
                const dy = py - (y + radius);
                if (dx * dx + dy * dy > radius * radius) inRect = false;
            }
            // Bottom-left
            if (px < x + radius && py >= y + h - radius) {
                const dx = px - (x + radius);
                const dy = py - (y + h - radius - 1);
                if (dx * dx + dy * dy > radius * radius) inRect = false;
            }
            // Bottom-right
            if (px >= x + w - radius && py >= y + h - radius) {
                const dx = px - (x + w - radius - 1);
                const dy = py - (y + h - radius - 1);
                if (dx * dx + dy * dy > radius * radius) inRect = false;
            }
            
            if (inRect) setPixel(px, py, r, g, b, a);
        }
    }
}

// Draw background with gradient
for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
        const t = (x + y) / (size * 2);
        const r = Math.round(79 + (124 - 79) * t);  // #4f46e5 to #7c3aed
        const g = Math.round(70 + (58 - 70) * t);
        const b = Math.round(229 + (237 - 229) * t);
        setPixel(x, y, r, g, b, 255);
    }
}

// Apply rounded corners to background
const cornerRadius = 24;
for (let y = 0; y < cornerRadius; y++) {
    for (let x = 0; x < cornerRadius; x++) {
        const dx = x - cornerRadius;
        const dy = y - cornerRadius;
        if (dx * dx + dy * dy > cornerRadius * cornerRadius) {
            setPixel(x, y, 0, 0, 0, 0);
            setPixel(size - 1 - x, y, 0, 0, 0, 0);
            setPixel(x, size - 1 - y, 0, 0, 0, 0);
            setPixel(size - 1 - x, size - 1 - y, 0, 0, 0, 0);
        }
    }
}

// Draw "T" letter
// Horizontal bar
drawRoundedRect(24, 28, 80, 12, 4, 255, 255, 255);
// Vertical bar
drawRoundedRect(58, 28, 12, 72, 4, 255, 255, 255);

// Draw decorative dots
function drawCircle(cx, cy, radius, r, g, b, a = 255) {
    for (let y = cy - radius; y <= cy + radius; y++) {
        for (let x = cx - radius; x <= cx + radius; x++) {
            const dx = x - cx;
            const dy = y - cy;
            if (dx * dx + dy * dy <= radius * radius) {
                setPixel(x, y, r, g, b, a);
            }
        }
    }
}

drawCircle(36, 88, 6, 255, 255, 255, 150);
drawCircle(92, 88, 6, 255, 255, 255, 150);

// Create PNG
const png = createPNG(size, size, pixels);
const outputPath = path.join(__dirname, '..', 'media', 'icon.png');
fs.writeFileSync(outputPath, png);

console.log('Icon PNG created at:', outputPath);
console.log('Size:', png.length, 'bytes');



