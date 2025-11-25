/**
 * Build highlight.js browser bundle
 */
const fs = require('fs');
const path = require('path');

const hljs = require('highlight.js');

// Create a browser-compatible wrapper
const browserBundle = `
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.hljs = factory();
    }
}(typeof self !== 'undefined' ? self : this, function() {
    ${fs.readFileSync(require.resolve('highlight.js/lib/core'), 'utf8')
        .replace('module.exports = hljs;', '')
        .replace("require('./languages/'", "// require('./languages/'")}
    
    // Register common languages
    ${['javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 
       'rust', 'ruby', 'php', 'swift', 'kotlin', 'sql', 'json', 'xml', 'html', 
       'css', 'scss', 'bash', 'shell', 'yaml', 'markdown', 'diff']
        .map(lang => {
            try {
                const langDef = require(\`highlight.js/lib/languages/\${lang}\`);
                return \`hljs.registerLanguage('\${lang}', \${langDef.toString()});\`;
            } catch (e) {
                return \`// Language \${lang} not found\`;
            }
        }).join('\n')}
    
    return hljs;
}));
`;

const outputPath = path.join(__dirname, '..', 'media', 'highlight.min.js');
fs.writeFileSync(outputPath, browserBundle);
console.log('highlight.js browser bundle created at:', outputPath);



