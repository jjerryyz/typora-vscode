/**
 * Script to download required third-party libraries for the webview
 * Run with: node scripts/download-libs.js
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const mediaDir = path.join(__dirname, '..', 'media');

// Ensure media directory exists
if (!fs.existsSync(mediaDir)) {
    fs.mkdirSync(mediaDir, { recursive: true });
}

const libraries = [
    {
        name: 'marked.min.js',
        url: 'https://cdn.jsdelivr.net/npm/marked@11.1.0/marked.min.js'
    },
    {
        name: 'highlight.min.js',
        url: 'https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.9.0/build/highlight.min.js'
    },
    {
        name: 'katex.min.js',
        url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js'
    },
    {
        name: 'katex.min.css',
        url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css'
    },
    {
        name: 'mermaid.min.js',
        url: 'https://cdn.jsdelivr.net/npm/mermaid@10.9.0/dist/mermaid.min.js'
    }
];

function download(url, dest) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        https.get(url, (response) => {
            // Handle redirects
            if (response.statusCode === 301 || response.statusCode === 302) {
                download(response.headers.location, dest).then(resolve).catch(reject);
                return;
            }
            
            response.pipe(file);
            file.on('finish', () => {
                file.close();
                resolve();
            });
        }).on('error', (err) => {
            fs.unlink(dest, () => {});
            reject(err);
        });
    });
}

async function main() {
    console.log('Downloading required libraries...\n');
    
    for (const lib of libraries) {
        const dest = path.join(mediaDir, lib.name);
        console.log(`Downloading ${lib.name}...`);
        try {
            await download(lib.url, dest);
            console.log(`  ✓ ${lib.name} downloaded successfully`);
        } catch (err) {
            console.error(`  ✗ Failed to download ${lib.name}: ${err.message}`);
        }
    }
    
    console.log('\nDone! Libraries have been downloaded to the media folder.');
}

main();

