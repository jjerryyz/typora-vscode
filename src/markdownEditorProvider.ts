import * as vscode from 'vscode';
import * as path from 'path';

export class MarkdownEditorProvider implements vscode.CustomTextEditorProvider {
    public static readonly viewType = 'typora.markdownEditor';
    private activeWebview: vscode.WebviewPanel | undefined;
    private isUpdatingFromWebview: boolean = false;

    constructor(private readonly context: vscode.ExtensionContext) {}

    public async resolveCustomTextEditor(
        document: vscode.TextDocument,
        webviewPanel: vscode.WebviewPanel,
        _token: vscode.CancellationToken
    ): Promise<void> {
        this.activeWebview = webviewPanel;

        // Setup webview options
        webviewPanel.webview.options = {
            enableScripts: true,
            localResourceRoots: [
                vscode.Uri.joinPath(this.context.extensionUri, 'media'),
                vscode.Uri.joinPath(this.context.extensionUri, 'node_modules')
            ]
        };

        // Set initial HTML content
        webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview, document);

        // Handle messages from the webview
        webviewPanel.webview.onDidReceiveMessage(
            message => this.handleMessage(message, document, webviewPanel),
            undefined,
            this.context.subscriptions
        );

        // Handle document changes from VS Code
        const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument(e => {
            if (e.document.uri.toString() === document.uri.toString()) {
                // Only update if changes came from outside (not from webview)
                if (e.contentChanges.length > 0 && !this.isUpdatingFromWebview) {
                    this.updateWebview(webviewPanel, document);
                }
            }
        });

        // Cleanup on close
        webviewPanel.onDidDispose(() => {
            changeDocumentSubscription.dispose();
            if (this.activeWebview === webviewPanel) {
                this.activeWebview = undefined;
            }
        });
    }

    private async handleMessage(
        message: { type: string; content?: string; [key: string]: unknown },
        document: vscode.TextDocument,
        webviewPanel: vscode.WebviewPanel
    ) {
        switch (message.type) {
            case 'update':
                // Set flag to prevent echo back to webview
                this.isUpdatingFromWebview = true;
                await this.updateDocument(document, message.content || '');
                // Reset flag after a short delay to ensure the change event has processed
                setTimeout(() => {
                    this.isUpdatingFromWebview = false;
                }, 50);
                break;
            case 'ready':
                this.updateWebview(webviewPanel, document);
                break;
            case 'requestConfig':
                this.sendConfig(webviewPanel);
                break;
            case 'log':
                console.log('[Typora Webview]', message.content);
                break;
        }
    }

    private async updateDocument(document: vscode.TextDocument, content: string) {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(
            document.uri,
            new vscode.Range(0, 0, document.lineCount, 0),
            content
        );
        await vscode.workspace.applyEdit(edit);
    }

    private updateWebview(webviewPanel: vscode.WebviewPanel, document: vscode.TextDocument) {
        webviewPanel.webview.postMessage({
            type: 'update',
            content: document.getText()
        });
    }

    private sendConfig(webviewPanel: vscode.WebviewPanel) {
        const config = vscode.workspace.getConfiguration('typora');
        webviewPanel.webview.postMessage({
            type: 'config',
            config: {
                theme: config.get('theme', 'auto'),
                fontSize: config.get('fontSize', 16),
                lineHeight: config.get('lineHeight', 1.6),
                enableMath: config.get('enableMath', true),
                enableMermaid: config.get('enableMermaid', true)
            }
        });
    }

    public executeCommand(action: string) {
        if (this.activeWebview) {
            this.activeWebview.webview.postMessage({
                type: 'command',
                action: action
            });
        }
    }

    private getHtmlForWebview(webview: vscode.Webview, document: vscode.TextDocument): string {
        // Get URIs for resources
        const styleUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'editor.css')
        );
        const scriptUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'editor.js')
        );
        const markedUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'marked.min.js')
        );
        const highlightJsUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'highlight.min.js')
        );
        const highlightCssUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'highlight.css')
        );
        const katexCssUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'katex.min.css')
        );
        const katexJsUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'katex.min.js')
        );
        const mermaidJsUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.context.extensionUri, 'media', 'mermaid.min.js')
        );

        const nonce = getNonce();
        const initialContent = document.getText();

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource}; img-src ${webview.cspSource} data: https:;">
    <link href="${styleUri}" rel="stylesheet">
    <link href="${highlightCssUri}" rel="stylesheet">
    <link href="${katexCssUri}" rel="stylesheet">
    <title>Typora Markdown Editor</title>
</head>
<body>
    <div id="toolbar">
        <button data-action="heading1" title="Heading 1 (Ctrl+1)">H1</button>
        <button data-action="heading2" title="Heading 2 (Ctrl+2)">H2</button>
        <button data-action="heading3" title="Heading 3 (Ctrl+3)">H3</button>
        <span class="separator"></span>
        <button data-action="bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
        <button data-action="italic" title="Italic (Ctrl+I)"><em>I</em></button>
        <button data-action="strikethrough" title="Strikethrough (Ctrl+Shift+S)"><s>S</s></button>
        <span class="separator"></span>
        <button data-action="link" title="Link (Ctrl+K)">🔗</button>
        <button data-action="image" title="Image">🖼</button>
        <button data-action="codeblock" title="Code Block (Ctrl+Shift+K)">{ }</button>
        <button data-action="quote" title="Quote">❝</button>
        <span class="separator"></span>
        <button data-action="bullet" title="Bullet List">•</button>
        <button data-action="numbered" title="Numbered List">1.</button>
        <button data-action="task" title="Task List">☑</button>
        <span class="separator"></span>
        <button data-action="table" title="Table">▦</button>
        <button data-action="hr" title="Horizontal Rule">—</button>
        <span class="separator"></span>
        <button data-action="toggleView" title="Toggle Source/Preview" id="toggleViewBtn">👁</button>
    </div>
    <div id="editor-container">
        <div id="editor" contenteditable="true" spellcheck="true"></div>
        <textarea id="source-editor" style="display: none;"></textarea>
    </div>
    <script nonce="${nonce}" src="${markedUri}"></script>
    <script nonce="${nonce}" src="${highlightJsUri}"></script>
    <script nonce="${nonce}" src="${katexJsUri}"></script>
    <script nonce="${nonce}" src="${mermaidJsUri}"></script>
    <script nonce="${nonce}">
        window.initialContent = ${JSON.stringify(initialContent)};
    </script>
    <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
    }
}

function getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}

