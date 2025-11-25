/**
 * Create a simple icon for the extension
 * This creates a base64 encoded PNG from an SVG
 */

const fs = require('fs');
const path = require('path');

// SVG icon design - a stylized "T" representing Typora
const svgIcon = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#4f46e5;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#7c3aed;stop-opacity:1" />
    </linearGradient>
  </defs>
  <!-- Background -->
  <rect width="128" height="128" rx="24" fill="url(#grad)"/>
  <!-- T letter stylized -->
  <rect x="24" y="28" width="80" height="12" rx="4" fill="white"/>
  <rect x="58" y="28" width="12" height="72" rx="4" fill="white"/>
  <!-- Markdown dots -->
  <circle cx="36" cy="88" r="6" fill="rgba(255,255,255,0.6)"/>
  <circle cx="92" cy="88" r="6" fill="rgba(255,255,255,0.6)"/>
</svg>`;

const outputPath = path.join(__dirname, '..', 'media', 'icon.svg');
fs.writeFileSync(outputPath, svgIcon);
console.log('Icon SVG created at:', outputPath);

// Note: For VS Code marketplace, you need a 128x128 PNG
// You can convert the SVG to PNG using online tools or:
// - https://cloudconvert.com/svg-to-png
// - Inkscape: inkscape icon.svg -o icon.png
// - ImageMagick: convert icon.svg icon.png

console.log('\\nTo create PNG icon, convert the SVG using:');
console.log('  - Online: https://cloudconvert.com/svg-to-png');
console.log('  - Or install sharp: pnpm add sharp -D');



