// Typora-style Markdown Editor JavaScript

(function() {
    'use strict';

    // Get VS Code API
    const vscode = acquireVsCodeApi();

    // State management
    let state = {
        content: window.initialContent || '',
        isSourceMode: false,
        isLocalChange: false, // Track if change originated from user input
        config: {
            theme: 'auto',
            fontSize: 16,
            lineHeight: 1.6,
            enableMath: true,
            enableMermaid: true
        }
    };

    // DOM elements
    const editor = document.getElementById('editor');
    const sourceEditor = document.getElementById('source-editor');
    const toggleViewBtn = document.getElementById('toggleViewBtn');
    const toolbar = document.getElementById('toolbar');

    // Initialize marked with options
    function initMarked() {
        if (typeof marked !== 'undefined') {
            marked.setOptions({
                highlight: function(code, lang) {
                    if (typeof hljs !== 'undefined' && lang && hljs.getLanguage(lang)) {
                        try {
                            return hljs.highlight(code, { language: lang }).value;
                        } catch (e) {
                            console.error('Highlight error:', e);
                        }
                    }
                    return code;
                },
                breaks: true,
                gfm: true,
                headerIds: true,
                mangle: false
            });
        }

        // Initialize mermaid (handle different export formats)
        const mermaidLib = typeof mermaid !== 'undefined' ? mermaid : 
                          (typeof __esbuild_esm_mermaid_nm !== 'undefined' ? __esbuild_esm_mermaid_nm.mermaid : null);
        
        if (mermaidLib) {
            window.mermaid = mermaidLib; // Ensure global access
            mermaidLib.initialize({
                startOnLoad: false,
                theme: document.body.classList.contains('dark') ? 'dark' : 'default',
                securityLevel: 'loose',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'
            });
        }
    }

    // Convert markdown to HTML
    function markdownToHtml(markdown) {
        if (typeof marked === 'undefined') {
            return escapeHtml(markdown);
        }

        let html = marked.parse(markdown);

        // Process math if enabled
        if (state.config.enableMath && typeof katex !== 'undefined') {
            html = renderMath(html);
        }

        // Process task lists
        html = processTaskLists(html);

        // Process mermaid diagrams
        if (state.config.enableMermaid && window.mermaid) {
            html = processMermaidBlocks(html);
        }

        return html;
    }

    // Process mermaid code blocks
    function processMermaidBlocks(html) {
        // Find code blocks with mermaid language
        const mermaidRegex = /<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g;
        
        let mermaidId = 0;
        html = html.replace(mermaidRegex, (match, code) => {
            const id = `mermaid-${Date.now()}-${mermaidId++}`;
            // Decode HTML entities properly
            const decodedCode = decodeHtmlEntities(code.trim());
            // Store original source for markdown conversion
            return `<div class="mermaid-wrapper" data-mermaid-id="${id}" contenteditable="false">
                <div class="mermaid-toolbar">
                    <button data-mermaid-action="edit" title="Edit diagram (double-click)">✏️</button>
                    <button data-mermaid-action="delete" title="Delete diagram">🗑️</button>
                </div>
                <div class="mermaid-source" style="display:none;">${escapeHtml(decodedCode)}</div>
                <div class="mermaid-diagram" id="${id}"></div>
                <div class="mermaid-editor">
                    <textarea placeholder="Enter mermaid diagram code...">${escapeHtml(decodedCode)}</textarea>
                    <div class="mermaid-editor-actions">
                        <button class="btn-cancel" data-mermaid-action="cancel">Cancel</button>
                        <button class="btn-save" data-mermaid-action="save">Save & Render</button>
                    </div>
                </div>
                <pre class="mermaid-code-fallback" style="display:none;"><code>${escapeHtml(decodedCode)}</code></pre>
            </div>`;
        });

        // Schedule mermaid rendering and event setup after DOM update
        setTimeout(() => {
            renderMermaidDiagrams();
            setupMermaidEventListeners();
        }, 10);

        return html;
    }

    // Setup mermaid event listeners
    function setupMermaidEventListeners() {
        // Handle clicks on mermaid toolbar and diagram
        editor.querySelectorAll('.mermaid-wrapper').forEach(wrapper => {
            // Double-click to edit
            const diagram = wrapper.querySelector('.mermaid-diagram');
            if (diagram && !diagram.dataset.listenerAdded) {
                diagram.addEventListener('dblclick', () => {
                    enterMermaidEditMode(wrapper);
                });
                diagram.dataset.listenerAdded = 'true';
            }
        });

        // Handle toolbar button clicks (use event delegation)
        if (!editor.dataset.mermaidListenerAdded) {
            editor.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-mermaid-action]');
                if (btn) {
                    e.preventDefault();
                    e.stopPropagation();
                    const action = btn.dataset.mermaidAction;
                    const wrapper = btn.closest('.mermaid-wrapper');
                    
                    if (wrapper) {
                        handleMermaidAction(action, wrapper);
                    }
                }
            });
            editor.dataset.mermaidListenerAdded = 'true';
        }
    }

    // Handle mermaid actions
    function handleMermaidAction(action, wrapper) {
        switch (action) {
            case 'edit':
                enterMermaidEditMode(wrapper);
                break;
            case 'delete':
                deleteMermaidDiagram(wrapper);
                break;
            case 'save':
                saveMermaidEdit(wrapper);
                break;
            case 'cancel':
                cancelMermaidEdit(wrapper);
                break;
        }
    }

    // Enter edit mode for mermaid diagram
    function enterMermaidEditMode(wrapper) {
        const sourceEl = wrapper.querySelector('.mermaid-source');
        const textarea = wrapper.querySelector('.mermaid-editor textarea');
        
        if (sourceEl && textarea) {
            textarea.value = sourceEl.textContent || '';
            wrapper.classList.add('editing');
            textarea.focus();
            // Select all text for easy editing
            textarea.select();
        }
    }

    // Save mermaid edit and re-render
    async function saveMermaidEdit(wrapper) {
        const textarea = wrapper.querySelector('.mermaid-editor textarea');
        const sourceEl = wrapper.querySelector('.mermaid-source');
        const diagram = wrapper.querySelector('.mermaid-diagram');
        
        if (!textarea || !sourceEl || !diagram) return;

        const newSource = textarea.value.trim();
        
        if (!newSource) {
            // If empty, delete the diagram
            deleteMermaidDiagram(wrapper);
            return;
        }

        // Update source
        sourceEl.textContent = newSource;
        
        // Exit edit mode
        wrapper.classList.remove('editing');
        
        // Clear rendered state and re-render
        diagram.classList.remove('rendered', 'error');
        diagram.innerHTML = '';
        
        // Re-render this specific diagram
        await renderSingleMermaidDiagram(wrapper);
        
        // Notify content change
        notifyContentChange();
    }

    // Cancel mermaid edit
    function cancelMermaidEdit(wrapper) {
        wrapper.classList.remove('editing');
    }

    // Delete mermaid diagram
    function deleteMermaidDiagram(wrapper) {
        if (confirm('Delete this diagram?')) {
            wrapper.remove();
            notifyContentChange();
        }
    }

    // Render a single mermaid diagram
    async function renderSingleMermaidDiagram(wrapper) {
        if (!window.mermaid) return;

        const diagram = wrapper.querySelector('.mermaid-diagram');
        const sourceEl = wrapper.querySelector('.mermaid-source');
        
        if (!diagram || !sourceEl) return;

        let source = sourceEl.textContent || '';
        source = source.trim();
        source = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        source = fixMermaidC4Syntax(source);

        if (!source) return;

        const id = diagram.id || `mermaid-${Date.now()}`;
        diagram.id = id;

        try {
            window.mermaid.initialize({
                startOnLoad: false,
                theme: document.body.classList.contains('dark') ? 'dark' : 'default',
                securityLevel: 'loose',
                flowchart: { useMaxWidth: true },
                sequence: { useMaxWidth: true },
                c4: { useMaxWidth: true }
            });

            const { svg } = await window.mermaid.render(id + '-svg-' + Date.now(), source);
            diagram.innerHTML = svg;
            diagram.classList.add('rendered');
            diagram.classList.remove('error');
        } catch (e) {
            console.error('Mermaid render error:', e);
            diagram.innerHTML = `<div class="mermaid-error">
                <strong>Mermaid Syntax Error</strong>
                <pre>${escapeHtml(String(e.message || e || 'Failed to render diagram'))}</pre>
                <details open>
                    <summary>View Source (check for syntax issues)</summary>
                    <pre>${escapeHtml(source)}</pre>
                </details>
            </div>`;
            diagram.classList.add('rendered', 'error');
        }
    }

    // Decode HTML entities thoroughly
    function decodeHtmlEntities(text) {
        // First pass: use textarea for basic entities
        const textarea = document.createElement('textarea');
        textarea.innerHTML = text;
        let decoded = textarea.value;
        
        // Second pass: handle any remaining encoded entities
        decoded = decoded
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&#x27;/g, "'")
            .replace(/&#x2F;/g, '/')
            .replace(/&nbsp;/g, ' ');
        
        return decoded;
    }

    // Fix common C4 diagram syntax issues for mermaid 10.x compatibility
    function fixMermaidC4Syntax(source) {
        // Check if it's a C4 diagram
        if (!source.match(/^C4(Context|Container|Component|Dynamic|Deployment)/m)) {
            return source;
        }

        // Remove UpdateLayoutConfig line entirely - it causes parse errors in mermaid 10.x
        // This is optional config and diagram will render without it
        source = source.replace(/^\s*UpdateLayoutConfig\s*\([^)]*\)\s*$/gm, '');
        
        // Remove any empty lines that might have been left
        source = source.split('\n').filter(line => line.trim() !== '').join('\n');

        return source;
    }

    // Render all mermaid diagrams
    async function renderMermaidDiagrams() {
        if (!window.mermaid || !state.config.enableMermaid) return;

        const wrappers = editor.querySelectorAll('.mermaid-wrapper');
        
        for (const wrapper of wrappers) {
            const diagram = wrapper.querySelector('.mermaid-diagram');
            if (!diagram || diagram.classList.contains('rendered')) continue;

            const id = diagram.id;
            // Get source from the hidden source element
            const sourceEl = wrapper.querySelector('.mermaid-source');
            let source = sourceEl ? sourceEl.textContent || '' : '';
            
            // Clean up the source - remove extra whitespace and decode entities
            source = decodeHtmlEntities(source);
            source = source.trim();
            
            // Remove any problematic characters
            source = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
            
            // Fix common C4 diagram issues
            source = fixMermaidC4Syntax(source);
            
            if (!source) continue;

            // Log for debugging
            console.log('Mermaid source:', source);

            try {
                // Update mermaid theme based on current theme
                window.mermaid.initialize({
                    startOnLoad: false,
                    theme: document.body.classList.contains('dark') ? 'dark' : 'default',
                    securityLevel: 'loose',
                    flowchart: { useMaxWidth: true },
                    sequence: { useMaxWidth: true },
                    c4: { useMaxWidth: true }
                });

                const { svg } = await window.mermaid.render(id + '-svg', source);
                diagram.innerHTML = svg;
                diagram.classList.add('rendered');
            } catch (e) {
                console.error('Mermaid render error:', e);
                console.error('Source was:', source);
                // Show error with source code for debugging
                diagram.innerHTML = `<div class="mermaid-error">
                    <strong>Mermaid Syntax Error</strong>
                    <pre>${escapeHtml(String(e.message || e || 'Failed to render diagram'))}</pre>
                    <details open>
                        <summary>View Source (check for syntax issues)</summary>
                        <pre>${escapeHtml(source)}</pre>
                    </details>
                </div>`;
                diagram.classList.add('rendered', 'error');
            }
        }
    }

    // Render LaTeX math
    function renderMath(html) {
        // Block math: $$...$$
        html = html.replace(/\$\$([^$]+)\$\$/g, (match, math) => {
            try {
                return katex.renderToString(math.trim(), {
                    displayMode: true,
                    throwOnError: false
                });
            } catch (e) {
                return `<span class="math-error">${escapeHtml(match)}</span>`;
            }
        });

        // Inline math: $...$
        html = html.replace(/\$([^$\n]+)\$/g, (match, math) => {
            try {
                return katex.renderToString(math.trim(), {
                    displayMode: false,
                    throwOnError: false
                });
            } catch (e) {
                return `<span class="math-error">${escapeHtml(match)}</span>`;
            }
        });

        return html;
    }

    // Process task list checkboxes
    function processTaskLists(html) {
        // Convert GitHub-style task lists
        html = html.replace(/<li>\s*\[ \]/g, '<li class="task-list-item"><input type="checkbox" disabled>');
        html = html.replace(/<li>\s*\[x\]/gi, '<li class="task-list-item"><input type="checkbox" checked disabled>');
        
        // Add task-list class to parent ul
        html = html.replace(/<ul>(\s*<li class="task-list-item">)/g, '<ul class="task-list">$1');
        
        return html;
    }

    // Escape HTML
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Convert HTML back to Markdown
    function htmlToMarkdown(html) {
        // Create a temporary element
        const temp = document.createElement('div');
        temp.innerHTML = html;
        
        return nodeToMarkdown(temp);
    }

    function nodeToMarkdown(node, indent = '') {
        let result = '';
        
        for (const child of node.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) {
                result += child.textContent;
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                const tag = child.tagName.toLowerCase();
                
                switch (tag) {
                    case 'h1':
                        result += `# ${getTextContent(child)}\n\n`;
                        break;
                    case 'h2':
                        result += `## ${getTextContent(child)}\n\n`;
                        break;
                    case 'h3':
                        result += `### ${getTextContent(child)}\n\n`;
                        break;
                    case 'h4':
                        result += `#### ${getTextContent(child)}\n\n`;
                        break;
                    case 'h5':
                        result += `##### ${getTextContent(child)}\n\n`;
                        break;
                    case 'h6':
                        result += `###### ${getTextContent(child)}\n\n`;
                        break;
                    case 'p':
                        result += `${nodeToMarkdown(child)}\n\n`;
                        break;
                    case 'br':
                        result += '  \n';
                        break;
                    case 'strong':
                    case 'b':
                        result += `**${nodeToMarkdown(child)}**`;
                        break;
                    case 'em':
                    case 'i':
                        result += `*${nodeToMarkdown(child)}*`;
                        break;
                    case 'del':
                    case 's':
                        result += `~~${nodeToMarkdown(child)}~~`;
                        break;
                    case 'code':
                        if (child.parentElement?.tagName.toLowerCase() !== 'pre') {
                            result += `\`${getTextContent(child)}\``;
                        } else {
                            result += getTextContent(child);
                        }
                        break;
                    case 'pre':
                        const codeEl = child.querySelector('code');
                        const lang = codeEl?.className.match(/language-(\w+)/)?.[1] || '';
                        const code = codeEl ? getTextContent(codeEl) : getTextContent(child);
                        result += `\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
                        break;
                    case 'blockquote':
                        const quoteContent = nodeToMarkdown(child).trim().split('\n').map(line => `> ${line}`).join('\n');
                        result += `${quoteContent}\n\n`;
                        break;
                    case 'ul':
                        result += processListToMarkdown(child, false, indent) + '\n';
                        break;
                    case 'ol':
                        result += processListToMarkdown(child, true, indent) + '\n';
                        break;
                    case 'li':
                        // Handled by ul/ol
                        result += nodeToMarkdown(child);
                        break;
                    case 'a':
                        const href = child.getAttribute('href') || '';
                        const title = child.getAttribute('title');
                        const linkText = nodeToMarkdown(child);
                        if (title) {
                            result += `[${linkText}](${href} "${title}")`;
                        } else {
                            result += `[${linkText}](${href})`;
                        }
                        break;
                    case 'img':
                        const src = child.getAttribute('src') || '';
                        const alt = child.getAttribute('alt') || '';
                        const imgTitle = child.getAttribute('title');
                        if (imgTitle) {
                            result += `![${alt}](${src} "${imgTitle}")`;
                        } else {
                            result += `![${alt}](${src})`;
                        }
                        break;
                    case 'hr':
                        result += '---\n\n';
                        break;
                    case 'table':
                        result += tableToMarkdown(child) + '\n\n';
                        break;
                    case 'input':
                        if (child.type === 'checkbox') {
                            result += child.checked ? '[x] ' : '[ ] ';
                        }
                        break;
                    case 'div':
                        // Handle table outer wrapper
                        if (child.classList.contains('table-outer-wrapper')) {
                            const innerTable = child.querySelector('table');
                            if (innerTable) {
                                result += tableToMarkdown(innerTable) + '\n\n';
                            }
                        } else if (child.classList.contains('table-wrapper')) {
                            // Handle inner table wrapper (scroll container)
                            const innerTable = child.querySelector('table');
                            if (innerTable) {
                                result += tableToMarkdown(innerTable) + '\n\n';
                            }
                        } else if (child.classList.contains('table-toolbar') || child.classList.contains('table-side-buttons')) {
                            // Skip toolbar and side buttons
                        } else if (child.classList.contains('mermaid-wrapper')) {
                            // Handle mermaid wrapper - get original source
                            const sourceEl = child.querySelector('.mermaid-source');
                            if (sourceEl) {
                                const source = sourceEl.textContent?.trim() || '';
                                result += '```mermaid\n' + source + '\n```\n\n';
                            }
                        } else {
                            result += nodeToMarkdown(child);
                        }
                        break;
                    case 'span':
                        result += nodeToMarkdown(child);
                        break;
                    case 'button':
                        // Skip buttons
                        break;
                    default:
                        result += nodeToMarkdown(child);
                }
            }
        }
        
        return result;
    }

    function getTextContent(node) {
        return node.textContent || '';
    }

    function processListToMarkdown(ul, isOrdered, indent = '') {
        let result = '';
        let index = 1;
        
        for (const li of ul.children) {
            if (li.tagName.toLowerCase() === 'li') {
                const bullet = isOrdered ? `${index}. ` : '- ';
                const isTask = li.classList.contains('task-list-item');
                const checkbox = li.querySelector('input[type="checkbox"]');
                
                let liContent = '';
                for (const child of li.childNodes) {
                    if (child.nodeType === Node.TEXT_NODE) {
                        liContent += child.textContent;
                    } else if (child.nodeType === Node.ELEMENT_NODE) {
                        const tag = child.tagName.toLowerCase();
                        if (tag === 'ul' || tag === 'ol') {
                            liContent += '\n' + processListToMarkdown(child, tag === 'ol', indent + '  ');
                        } else if (tag !== 'input') {
                            liContent += nodeToMarkdown(child);
                        }
                    }
                }
                
                if (isTask && checkbox) {
                    const checked = checkbox.checked ? '[x]' : '[ ]';
                    result += `${indent}- ${checked} ${liContent.trim()}\n`;
                } else {
                    result += `${indent}${bullet}${liContent.trim()}\n`;
                }
                
                index++;
            }
        }
        
        return result;
    }

    function tableToMarkdown(table) {
        let result = '';
        const rows = table.querySelectorAll('tr');
        
        rows.forEach((row, rowIndex) => {
            const cells = row.querySelectorAll('th, td');
            const cellTexts = Array.from(cells).map(cell => getTextContent(cell).trim());
            result += '| ' + cellTexts.join(' | ') + ' |\n';
            
            // Add header separator after first row
            if (rowIndex === 0) {
                result += '| ' + cellTexts.map(() => '---').join(' | ') + ' |\n';
            }
        });
        
        return result;
    }

    // Update editor content
    function updateEditor(markdown) {
        state.content = markdown;
        
        if (state.isSourceMode) {
            sourceEditor.value = markdown;
        } else {
            editor.innerHTML = markdownToHtml(markdown);
            wrapExistingTables();
        }
    }

    // Update editor content while preserving cursor position
    function updateEditorWithCursor(markdown) {
        state.content = markdown;
        
        if (state.isSourceMode) {
            // Save cursor position for textarea
            const start = sourceEditor.selectionStart;
            const end = sourceEditor.selectionEnd;
            sourceEditor.value = markdown;
            // Restore cursor position
            sourceEditor.setSelectionRange(
                Math.min(start, markdown.length),
                Math.min(end, markdown.length)
            );
        } else {
            // Save cursor position for contenteditable
            const savedSelection = saveSelection();
            editor.innerHTML = markdownToHtml(markdown);
            wrapExistingTables();
            // Restore cursor position
            if (savedSelection) {
                restoreSelection(savedSelection);
            }
        }
    }

    // Save selection/cursor position in contenteditable
    function saveSelection() {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) {
            return null;
        }
        
        const range = selection.getRangeAt(0);
        
        // Calculate text offset from start of editor
        const preCaretRange = range.cloneRange();
        preCaretRange.selectNodeContents(editor);
        preCaretRange.setEnd(range.startContainer, range.startOffset);
        const startOffset = preCaretRange.toString().length;
        
        preCaretRange.setEnd(range.endContainer, range.endOffset);
        const endOffset = preCaretRange.toString().length;
        
        return { startOffset, endOffset };
    }

    // Restore selection/cursor position in contenteditable
    function restoreSelection(saved) {
        if (!saved) return;
        
        const selection = window.getSelection();
        if (!selection) return;
        
        // Find the text node and offset for the saved position
        const result = findTextPosition(editor, saved.startOffset);
        if (!result) return;
        
        try {
            const range = document.createRange();
            range.setStart(result.node, result.offset);
            
            if (saved.startOffset === saved.endOffset) {
                range.collapse(true);
            } else {
                const endResult = findTextPosition(editor, saved.endOffset);
                if (endResult) {
                    range.setEnd(endResult.node, endResult.offset);
                }
            }
            
            selection.removeAllRanges();
            selection.addRange(range);
        } catch (e) {
            // If restoration fails, just focus the editor
            editor.focus();
        }
    }

    // Find text node and offset for a given character position
    function findTextPosition(root, targetOffset) {
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );
        
        let currentOffset = 0;
        let node;
        
        while ((node = walker.nextNode())) {
            const nodeLength = node.textContent?.length || 0;
            if (currentOffset + nodeLength >= targetOffset) {
                return {
                    node: node,
                    offset: targetOffset - currentOffset
                };
            }
            currentOffset += nodeLength;
        }
        
        // If we reached the end, return the last position
        if (node) {
            return {
                node: node,
                offset: node.textContent?.length || 0
            };
        }
        
        return null;
    }

    // Get current markdown content
    function getCurrentMarkdown() {
        if (state.isSourceMode) {
            return sourceEditor.value;
        } else {
            return htmlToMarkdown(editor.innerHTML);
        }
    }

    // Toggle between source and preview mode
    function toggleViewMode() {
        if (state.isSourceMode) {
            // Switch to WYSIWYG
            state.content = sourceEditor.value;
            editor.innerHTML = markdownToHtml(state.content);
            sourceEditor.style.display = 'none';
            editor.style.display = 'block';
            toggleViewBtn.textContent = '👁';
            toggleViewBtn.title = 'Switch to Source Mode';
        } else {
            // Switch to source
            state.content = getCurrentMarkdown();
            sourceEditor.value = state.content;
            editor.style.display = 'none';
            sourceEditor.style.display = 'block';
            toggleViewBtn.textContent = '✏';
            toggleViewBtn.title = 'Switch to Preview Mode';
        }
        state.isSourceMode = !state.isSourceMode;
    }

    // Apply formatting
    function applyFormatting(action) {
        if (state.isSourceMode) {
            applySourceFormatting(action);
        } else {
            applyWysiwygFormatting(action);
        }
        
        // Notify VS Code of changes
        notifyContentChange();
    }

    function applySourceFormatting(action) {
        const start = sourceEditor.selectionStart;
        const end = sourceEditor.selectionEnd;
        const text = sourceEditor.value;
        const selected = text.substring(start, end);
        
        let replacement = '';
        let cursorOffset = 0;
        
        switch (action) {
            case 'bold':
                replacement = `**${selected || 'bold text'}**`;
                cursorOffset = selected ? 0 : 2;
                break;
            case 'italic':
                replacement = `*${selected || 'italic text'}*`;
                cursorOffset = selected ? 0 : 1;
                break;
            case 'strikethrough':
                replacement = `~~${selected || 'strikethrough'}~~`;
                cursorOffset = selected ? 0 : 2;
                break;
            case 'heading1':
                replacement = `# ${selected || 'Heading 1'}\n`;
                break;
            case 'heading2':
                replacement = `## ${selected || 'Heading 2'}\n`;
                break;
            case 'heading3':
                replacement = `### ${selected || 'Heading 3'}\n`;
                break;
            case 'link':
                replacement = `[${selected || 'link text'}](url)`;
                break;
            case 'image':
                replacement = `![${selected || 'alt text'}](image-url)`;
                break;
            case 'codeblock':
                replacement = `\`\`\`\n${selected || 'code'}\n\`\`\``;
                break;
            case 'quote':
                replacement = selected ? selected.split('\n').map(l => `> ${l}`).join('\n') : '> quote';
                break;
            case 'bullet':
                replacement = selected ? selected.split('\n').map(l => `- ${l}`).join('\n') : '- item';
                break;
            case 'numbered':
                replacement = selected 
                    ? selected.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n') 
                    : '1. item';
                break;
            case 'task':
                replacement = selected 
                    ? selected.split('\n').map(l => `- [ ] ${l}`).join('\n') 
                    : '- [ ] task';
                break;
            case 'table':
                replacement = `| Header 1 | Header 2 | Header 3 |\n| --- | --- | --- |\n| Cell 1 | Cell 2 | Cell 3 |`;
                break;
            case 'hr':
                replacement = '\n---\n';
                break;
        }
        
        sourceEditor.value = text.substring(0, start) + replacement + text.substring(end);
        sourceEditor.focus();
        
        // Set cursor position
        const newPos = start + replacement.length - cursorOffset;
        sourceEditor.setSelectionRange(newPos, newPos);
    }

    function applyWysiwygFormatting(action) {
        const selection = window.getSelection();
        const range = selection?.rangeCount > 0 ? selection.getRangeAt(0) : null;
        
        switch (action) {
            case 'bold':
                document.execCommand('bold', false);
                break;
            case 'italic':
                document.execCommand('italic', false);
                break;
            case 'strikethrough':
                document.execCommand('strikeThrough', false);
                break;
            case 'heading1':
                document.execCommand('formatBlock', false, 'h1');
                break;
            case 'heading2':
                document.execCommand('formatBlock', false, 'h2');
                break;
            case 'heading3':
                document.execCommand('formatBlock', false, 'h3');
                break;
            case 'link':
                const url = prompt('Enter URL:');
                if (url) {
                    document.execCommand('createLink', false, url);
                }
                break;
            case 'image':
                const imgUrl = prompt('Enter image URL:');
                if (imgUrl) {
                    document.execCommand('insertImage', false, imgUrl);
                }
                break;
            case 'codeblock':
                insertCodeBlock();
                break;
            case 'quote':
                document.execCommand('formatBlock', false, 'blockquote');
                break;
            case 'bullet':
                document.execCommand('insertUnorderedList', false);
                break;
            case 'numbered':
                document.execCommand('insertOrderedList', false);
                break;
            case 'task':
                insertTaskItem();
                break;
            case 'table':
                insertTable();
                break;
            case 'hr':
                document.execCommand('insertHorizontalRule', false);
                break;
        }
        
        editor.focus();
    }

    function insertCodeBlock() {
        const selection = window.getSelection();
        const selectedText = selection?.toString() || 'code';
        
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = selectedText;
        pre.appendChild(code);
        
        document.execCommand('insertHTML', false, pre.outerHTML);
    }

    function insertTaskItem() {
        const html = '<ul class="task-list"><li class="task-list-item"><input type="checkbox"> Task item</li></ul>';
        document.execCommand('insertHTML', false, html);
    }

    function insertTable() {
        const wrapper = createTableWrapper(`
            <table>
                <tr><th style="width: 120px;">Header 1</th><th style="width: 120px;">Header 2</th><th style="width: 120px;">Header 3</th></tr>
                <tr><td>Cell 1</td><td>Cell 2</td><td>Cell 3</td></tr>
                <tr><td>Cell 4</td><td>Cell 5</td><td>Cell 6</td></tr>
            </table>
        `);
        document.execCommand('insertHTML', false, wrapper);
        
        // Setup newly created tables
        setTimeout(() => {
            const wrappers = editor.querySelectorAll('.table-outer-wrapper');
            wrappers.forEach(w => {
                const table = w.querySelector('table');
                if (table && !table.dataset.resizeSetup) {
                    addColumnResizeHandles(table);
                }
                if (!w.dataset.delayedHideSetup) {
                    setupTableButtonsDelayedHide(w);
                }
            });
        }, 10);
    }

    // Create table wrapper with toolbar
    function createTableWrapper(tableHtml) {
        return `
            <div class="table-outer-wrapper" contenteditable="false">
                <div class="table-toolbar">
                    <button data-table-action="addRowAbove" title="Insert row above">↑+</button>
                    <button data-table-action="addRowBelow" title="Insert row below">↓+</button>
                    <span class="separator"></span>
                    <button data-table-action="addColLeft" title="Insert column left">←+</button>
                    <button data-table-action="addColRight" title="Insert column right">→+</button>
                    <span class="separator"></span>
                    <button data-table-action="deleteRow" title="Delete row">⊖R</button>
                    <button data-table-action="deleteCol" title="Delete column">⊖C</button>
                    <span class="separator"></span>
                    <button data-table-action="deleteTable" title="Delete table">🗑</button>
                </div>
                <div class="table-wrapper">
                    <div contenteditable="true">${tableHtml}</div>
                </div>
                <div class="table-side-buttons right">
                    <button class="table-side-btn add" data-table-action="addColRight" title="Add column">+</button>
                    <button class="table-side-btn delete" data-table-action="deleteCol" title="Delete column">−</button>
                </div>
                <div class="table-side-buttons bottom">
                    <button class="table-side-btn add" data-table-action="addRowBelow" title="Add row">+</button>
                    <button class="table-side-btn delete" data-table-action="deleteRow" title="Delete row">−</button>
                </div>
            </div>
        `;
    }

    // Track currently selected cell
    let selectedCell = null;

    // Setup table event listeners (only once)
    let tableListenersInitialized = false;
    
    function setupTableEventListeners() {
        if (tableListenersInitialized) return;
        tableListenersInitialized = true;

        // Handle clicks on table cells to track selection
        editor.addEventListener('click', (e) => {
            const cell = e.target.closest('td, th');
            if (cell && !e.target.closest('[data-table-action]')) {
                // Clear previous selection
                document.querySelectorAll('#editor td.selected, #editor th.selected').forEach(c => {
                    c.classList.remove('selected');
                });
                cell.classList.add('selected');
                selectedCell = cell;
            }
        });

        // Handle table toolbar actions (single listener with delegation)
        editor.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-table-action]');
            if (btn) {
                e.preventDefault();
                e.stopPropagation();
                
                // Prevent double-firing
                if (btn.dataset.processing === 'true') return;
                btn.dataset.processing = 'true';
                setTimeout(() => { btn.dataset.processing = 'false'; }, 100);
                
                const action = btn.dataset.tableAction;
                const wrapper = btn.closest('.table-outer-wrapper');
                const table = wrapper?.querySelector('table');
                
                if (table) {
                    handleTableAction(action, table, wrapper);
                }
            }
        });
    }

    // Handle table actions
    function handleTableAction(action, table, wrapper) {
        const cell = selectedCell || table.querySelector('td, th');
        if (!cell && action !== 'deleteTable') {
            // Select first cell if none selected
            const firstCell = table.querySelector('td');
            if (firstCell) {
                firstCell.classList.add('selected');
                selectedCell = firstCell;
            }
            return;
        }

        const row = cell?.parentElement;
        const rowIndex = row ? Array.from(table.rows).indexOf(row) : -1;
        const cellIndex = cell ? Array.from(row.cells).indexOf(cell) : -1;

        switch (action) {
            case 'addRowAbove':
                addTableRow(table, rowIndex, 'above');
                break;
            case 'addRowBelow':
                addTableRow(table, rowIndex >= 0 ? rowIndex : table.rows.length - 1, 'below');
                break;
            case 'addColLeft':
                addTableColumn(table, cellIndex, 'left');
                refreshTableResizeHandles(table);
                break;
            case 'addColRight':
                addTableColumn(table, cellIndex >= 0 ? cellIndex : (table.rows[0]?.cells.length - 1 || 0), 'right');
                refreshTableResizeHandles(table);
                break;
            case 'deleteRow':
                deleteTableRow(table, rowIndex);
                break;
            case 'deleteCol':
                deleteTableColumn(table, cellIndex);
                refreshTableResizeHandles(table);
                break;
            case 'deleteTable':
                deleteTable(wrapper);
                break;
        }

        notifyContentChange();
    }

    // Add a row to table
    function addTableRow(table, index, position) {
        if (index < 0) index = 0;
        const colCount = table.rows[0]?.cells.length || 3;
        const newRow = table.insertRow(position === 'above' ? index : index + 1);
        
        for (let i = 0; i < colCount; i++) {
            const cell = newRow.insertCell();
            cell.textContent = 'New';
            cell.contentEditable = 'true';
        }
    }

    // Add a column to table
    function addTableColumn(table, index, position) {
        if (index < 0) index = 0;
        const insertIndex = position === 'left' ? index : index + 1;
        
        for (const row of table.rows) {
            const isHeader = row.parentElement.tagName.toLowerCase() === 'thead' || 
                           row.rowIndex === 0;
            const cell = isHeader ? 
                document.createElement('th') : 
                document.createElement('td');
            cell.textContent = isHeader ? 'Header' : 'New';
            cell.contentEditable = 'true';
            
            if (insertIndex >= row.cells.length) {
                row.appendChild(cell);
            } else {
                row.insertBefore(cell, row.cells[insertIndex]);
            }
        }
    }

    // Delete a row from table
    function deleteTableRow(table, index) {
        if (index < 0 || table.rows.length <= 1) return;
        
        // Don't delete the header row if it's the only one with headers
        if (index === 0 && table.rows[0].querySelector('th')) {
            if (table.rows.length <= 1) return;
        }
        
        table.deleteRow(index);
        selectedCell = null;
    }

    // Delete a column from table
    function deleteTableColumn(table, index) {
        if (index < 0) return;
        const colCount = table.rows[0]?.cells.length || 0;
        if (colCount <= 1) return;
        
        for (const row of table.rows) {
            if (row.cells[index]) {
                row.deleteCell(index);
            }
        }
        selectedCell = null;
    }

    // Delete entire table
    function deleteTable(wrapper) {
        if (wrapper) {
            wrapper.remove();
            selectedCell = null;
        }
    }

    // Wrap existing tables with toolbar on load
    function wrapExistingTables() {
        const tables = editor.querySelectorAll('table:not(.table-outer-wrapper table)');
        tables.forEach(table => {
            // Check if already wrapped
            if (table.closest('.table-outer-wrapper')) return;
            
            const outerWrapper = document.createElement('div');
            outerWrapper.className = 'table-outer-wrapper';
            outerWrapper.contentEditable = 'false';
            
            outerWrapper.innerHTML = `
                <div class="table-toolbar">
                    <button data-table-action="addRowAbove" title="Insert row above">↑+</button>
                    <button data-table-action="addRowBelow" title="Insert row below">↓+</button>
                    <span class="separator"></span>
                    <button data-table-action="addColLeft" title="Insert column left">←+</button>
                    <button data-table-action="addColRight" title="Insert column right">→+</button>
                    <span class="separator"></span>
                    <button data-table-action="deleteRow" title="Delete row">⊖R</button>
                    <button data-table-action="deleteCol" title="Delete column">⊖C</button>
                    <span class="separator"></span>
                    <button data-table-action="deleteTable" title="Delete table">🗑</button>
                </div>
                <div class="table-wrapper">
                    <div contenteditable="true"></div>
                </div>
                <div class="table-side-buttons right">
                    <button class="table-side-btn add" data-table-action="addColRight" title="Add column">+</button>
                    <button class="table-side-btn delete" data-table-action="deleteCol" title="Delete column">−</button>
                </div>
                <div class="table-side-buttons bottom">
                    <button class="table-side-btn add" data-table-action="addRowBelow" title="Add row">+</button>
                    <button class="table-side-btn delete" data-table-action="deleteRow" title="Delete row">−</button>
                </div>
            `;
            
            table.parentNode.insertBefore(outerWrapper, table);
            outerWrapper.querySelector('div[contenteditable="true"]').appendChild(table);
            
            // Add column resize handles
            addColumnResizeHandles(table);
            
            // Setup delayed hide for buttons
            setupTableButtonsDelayedHide(outerWrapper);
        });
    }

    // Setup delayed hide for table side buttons
    function setupTableButtonsDelayedHide(wrapper) {
        if (wrapper.dataset.delayedHideSetup) return;
        wrapper.dataset.delayedHideSetup = 'true';
        
        let hideTimeout = null;
        
        wrapper.addEventListener('mouseenter', () => {
            if (hideTimeout) {
                clearTimeout(hideTimeout);
                hideTimeout = null;
            }
            wrapper.classList.add('buttons-visible');
        });
        
        wrapper.addEventListener('mouseleave', () => {
            // Delay hiding buttons by 800ms
            hideTimeout = setTimeout(() => {
                wrapper.classList.remove('buttons-visible');
            }, 800);
        });
        
        // Keep buttons visible when hovering over them
        const sideButtons = wrapper.querySelectorAll('.table-side-buttons');
        sideButtons.forEach(btnContainer => {
            btnContainer.addEventListener('mouseenter', () => {
                if (hideTimeout) {
                    clearTimeout(hideTimeout);
                    hideTimeout = null;
                }
                wrapper.classList.add('buttons-visible');
            });
        });
    }

    // Add resize handles to table columns
    function addColumnResizeHandles(table) {
        // Remove existing handles
        table.querySelectorAll('.col-resize-handle').forEach(h => h.remove());
        
        const headerRow = table.querySelector('tr');
        if (!headerRow) return;

        const cells = headerRow.querySelectorAll('th, td');
        
        // Set initial column widths if not set
        cells.forEach(cell => {
            if (!cell.style.width) {
                cell.style.width = cell.offsetWidth + 'px';
            }
        });

        // Add resize handles to each cell except the last one
        cells.forEach((cell, index) => {
            if (index < cells.length - 1) {
                const handle = document.createElement('div');
                handle.className = 'col-resize-handle';
                handle.dataset.colIndex = index;
                cell.appendChild(handle);
            }
        });

        // Setup resize event listeners
        setupColumnResize(table);
    }

    // Column resize state
    let resizeState = {
        isResizing: false,
        table: null,
        colIndex: -1,
        startX: 0,
        startWidth: 0,
        nextStartWidth: 0
    };

    // Setup column resize functionality
    function setupColumnResize(table) {
        if (table.dataset.resizeSetup) return;
        table.dataset.resizeSetup = 'true';

        table.addEventListener('mousedown', (e) => {
            const handle = e.target.closest('.col-resize-handle');
            if (!handle) return;

            e.preventDefault();
            e.stopPropagation();

            const colIndex = parseInt(handle.dataset.colIndex);
            const headerRow = table.querySelector('tr');
            const cells = headerRow.querySelectorAll('th, td');
            const cell = cells[colIndex];
            const nextCell = cells[colIndex + 1];

            if (!cell) return;

            resizeState = {
                isResizing: true,
                table: table,
                colIndex: colIndex,
                startX: e.clientX,
                startWidth: cell.offsetWidth,
                nextStartWidth: nextCell ? nextCell.offsetWidth : 0
            };

            table.classList.add('resizing');
            handle.classList.add('resizing');

            // Add document-level listeners
            document.addEventListener('mousemove', handleColumnResize);
            document.addEventListener('mouseup', stopColumnResize);
        });
    }

    // Handle column resize movement
    function handleColumnResize(e) {
        if (!resizeState.isResizing) return;

        const diff = e.clientX - resizeState.startX;
        const headerRow = resizeState.table.querySelector('tr');
        const cells = headerRow.querySelectorAll('th, td');
        const cell = cells[resizeState.colIndex];
        const nextCell = cells[resizeState.colIndex + 1];

        if (!cell) return;

        // Calculate new widths
        const newWidth = Math.max(60, resizeState.startWidth + diff);
        
        // Update all cells in this column
        const allRows = resizeState.table.querySelectorAll('tr');
        allRows.forEach(row => {
            const rowCells = row.querySelectorAll('th, td');
            if (rowCells[resizeState.colIndex]) {
                rowCells[resizeState.colIndex].style.width = newWidth + 'px';
            }
        });
    }

    // Stop column resize
    function stopColumnResize(e) {
        if (!resizeState.isResizing) return;

        resizeState.table.classList.remove('resizing');
        resizeState.table.querySelectorAll('.col-resize-handle.resizing').forEach(h => {
            h.classList.remove('resizing');
        });

        document.removeEventListener('mousemove', handleColumnResize);
        document.removeEventListener('mouseup', stopColumnResize);

        // Notify content change
        notifyContentChange();

        resizeState = {
            isResizing: false,
            table: null,
            colIndex: -1,
            startX: 0,
            startWidth: 0,
            nextStartWidth: 0
        };
    }

    // Re-add resize handles after table operations
    function refreshTableResizeHandles(table) {
        if (table) {
            addColumnResizeHandles(table);
        }
    }

    // Notify VS Code of content changes
    let changeTimeout = null;
    function notifyContentChange() {
        clearTimeout(changeTimeout);
        changeTimeout = setTimeout(() => {
            const markdown = getCurrentMarkdown();
            if (markdown !== state.content) {
                state.content = markdown;
                state.isLocalChange = true; // Mark as local change
                vscode.postMessage({
                    type: 'update',
                    content: markdown
                });
                // Reset flag after a short delay
                setTimeout(() => {
                    state.isLocalChange = false;
                }, 100);
            }
        }, 300);
    }

    // Apply theme
    function applyTheme(theme) {
        let isDark;
        if (theme === 'auto') {
            // Check VS Code theme
            isDark = document.body.classList.contains('vscode-dark') ||
                     window.matchMedia('(prefers-color-scheme: dark)').matches;
            document.body.classList.toggle('dark', isDark);
        } else {
            isDark = theme === 'dark';
            document.body.classList.toggle('dark', isDark);
        }

        // Update mermaid theme
        if (window.mermaid) {
            window.mermaid.initialize({
                startOnLoad: false,
                theme: isDark ? 'dark' : 'default',
                securityLevel: 'loose'
            });
            // Re-render mermaid diagrams with new theme
            rerenderMermaidDiagrams();
        }
    }

    // Re-render all mermaid diagrams (for theme changes)
    function rerenderMermaidDiagrams() {
        const wrappers = editor.querySelectorAll('.mermaid-wrapper');
        wrappers.forEach(wrapper => {
            const diagram = wrapper.querySelector('.mermaid-diagram');
            const sourceEl = wrapper.querySelector('.mermaid-source');
            if (diagram && sourceEl) {
                const source = sourceEl.textContent?.trim();
                if (source) {
                    diagram.classList.remove('rendered');
                    diagram.textContent = source;
                }
            }
        });
        renderMermaidDiagrams();
    }

    // Apply configuration
    function applyConfig(config) {
        state.config = { ...state.config, ...config };
        
        applyTheme(config.theme);
        
        document.documentElement.style.setProperty('--font-size', `${config.fontSize}px`);
        document.documentElement.style.setProperty('--line-height', config.lineHeight);
    }

    // Event listeners
    function setupEventListeners() {
        // Toolbar buttons
        toolbar.addEventListener('click', (e) => {
            const button = e.target.closest('button');
            if (button) {
                const action = button.dataset.action;
                if (action === 'toggleView') {
                    toggleViewMode();
                } else if (action) {
                    applyFormatting(action);
                }
            }
        });

        // Editor input
        editor.addEventListener('input', () => {
            notifyContentChange();
        });

        // Source editor input
        sourceEditor.addEventListener('input', () => {
            notifyContentChange();
        });

        // Keyboard shortcuts
        editor.addEventListener('keydown', handleKeydown);
        sourceEditor.addEventListener('keydown', handleKeydown);

        // Handle paste
        editor.addEventListener('paste', handlePaste);

        // Handle messages from VS Code
        window.addEventListener('message', (event) => {
            const message = event.data;
            
            switch (message.type) {
                case 'update':
                    // Skip if this is our own change echoing back
                    if (state.isLocalChange) {
                        return;
                    }
                    // Only update if content actually changed from external source
                    if (message.content !== state.content) {
                        updateEditorWithCursor(message.content);
                    }
                    break;
                case 'config':
                    applyConfig(message.config);
                    break;
                case 'command':
                    applyFormatting(message.action);
                    break;
            }
        });

        // Theme change detection
        const observer = new MutationObserver(() => {
            if (state.config.theme === 'auto') {
                applyTheme('auto');
            }
        });
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    function handleKeydown(e) {
        // Ctrl/Cmd + key shortcuts
        if (e.ctrlKey || e.metaKey) {
            switch (e.key.toLowerCase()) {
                case 'b':
                    e.preventDefault();
                    applyFormatting('bold');
                    break;
                case 'i':
                    e.preventDefault();
                    applyFormatting('italic');
                    break;
                case 'k':
                    if (e.shiftKey) {
                        e.preventDefault();
                        applyFormatting('codeblock');
                    } else {
                        e.preventDefault();
                        applyFormatting('link');
                    }
                    break;
                case '1':
                    e.preventDefault();
                    applyFormatting('heading1');
                    break;
                case '2':
                    e.preventDefault();
                    applyFormatting('heading2');
                    break;
                case '3':
                    e.preventDefault();
                    applyFormatting('heading3');
                    break;
                case 's':
                    if (e.shiftKey) {
                        e.preventDefault();
                        applyFormatting('strikethrough');
                    }
                    break;
            }
        }

        // Tab for indentation
        if (e.key === 'Tab') {
            e.preventDefault();
            if (state.isSourceMode) {
                const start = sourceEditor.selectionStart;
                const end = sourceEditor.selectionEnd;
                sourceEditor.value = sourceEditor.value.substring(0, start) + '  ' + sourceEditor.value.substring(end);
                sourceEditor.selectionStart = sourceEditor.selectionEnd = start + 2;
            } else {
                document.execCommand('insertText', false, '  ');
            }
        }
    }

    function handlePaste(e) {
        // Get plain text from clipboard
        const text = e.clipboardData?.getData('text/plain');
        
        if (text) {
            e.preventDefault();
            
            // Check if it looks like markdown
            const isMarkdown = /^#{1,6}\s|^\*\s|^-\s|^\d+\.\s|```|^\|/.test(text);
            
            if (isMarkdown && !state.isSourceMode) {
                // Convert markdown to HTML and insert
                const html = markdownToHtml(text);
                document.execCommand('insertHTML', false, html);
            } else {
                // Insert as plain text
                document.execCommand('insertText', false, text);
            }
            
            notifyContentChange();
        }
    }

    // Initialize
    function init() {
        initMarked();
        setupEventListeners();
        setupTableEventListeners();
        applyConfig(state.config);
        updateEditor(state.content);
        
        // Setup mermaid listeners after initial render
        setTimeout(() => setupMermaidEventListeners(), 100);
        
        // Request config from VS Code
        vscode.postMessage({ type: 'requestConfig' });
        
        // Notify VS Code that we're ready
        vscode.postMessage({ type: 'ready' });
    }

    // Start
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

