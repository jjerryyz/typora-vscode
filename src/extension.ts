import * as vscode from 'vscode';
import { MarkdownEditorProvider } from './markdownEditorProvider';

export function activate(context: vscode.ExtensionContext) {
    console.log('Typora Markdown Editor is now active');

    // Register the custom editor provider
    const provider = new MarkdownEditorProvider(context);
    
    context.subscriptions.push(
        vscode.window.registerCustomEditorProvider(
            MarkdownEditorProvider.viewType,
            provider,
            {
                webviewOptions: {
                    retainContextWhenHidden: true
                },
                supportsMultipleEditorsPerDocument: false
            }
        )
    );

    // Register command to open file with Typora editor
    context.subscriptions.push(
        vscode.commands.registerCommand('typora.openWithTypora', async () => {
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.languageId === 'markdown') {
                await vscode.commands.executeCommand(
                    'vscode.openWith',
                    editor.document.uri,
                    MarkdownEditorProvider.viewType
                );
            } else {
                // Open file picker for markdown files
                const uris = await vscode.window.showOpenDialog({
                    canSelectMany: false,
                    filters: {
                        'Markdown': ['md', 'markdown']
                    }
                });
                if (uris && uris[0]) {
                    await vscode.commands.executeCommand(
                        'vscode.openWith',
                        uris[0],
                        MarkdownEditorProvider.viewType
                    );
                }
            }
        })
    );

    // Register formatting commands
    registerFormattingCommands(context, provider);
}

function registerFormattingCommands(context: vscode.ExtensionContext, provider: MarkdownEditorProvider) {
    const commands = [
        { id: 'typora.toggleBold', action: 'bold' },
        { id: 'typora.toggleItalic', action: 'italic' },
        { id: 'typora.toggleStrikethrough', action: 'strikethrough' },
        { id: 'typora.insertLink', action: 'link' },
        { id: 'typora.insertImage', action: 'image' },
        { id: 'typora.insertCodeBlock', action: 'codeblock' },
        { id: 'typora.insertTable', action: 'table' }
    ];

    for (const cmd of commands) {
        context.subscriptions.push(
            vscode.commands.registerCommand(cmd.id, () => {
                provider.executeCommand(cmd.action);
            })
        );
    }
}

export function deactivate() {
    console.log('Typora Markdown Editor is now deactivated');
}



