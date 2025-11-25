# Welcome to Typora VS Code Editor

This is a **WYSIWYG** Markdown editor for Visual Studio Code, inspired by [Typora](https://typora.io/).

## Features

### Text Formatting

You can use **bold**, *italic*, ~~strikethrough~~, and `inline code`.

### Code Blocks

```javascript
function hello() {
    console.log("Hello, Typora VS Code!");
}

hello();
```

```python
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)

print(fibonacci(10))
```

### Lists

#### Unordered List

- Item 1
- Item 2
  - Nested item 2.1
  - Nested item 2.2
- Item 3

#### Ordered List

1. First item
2. Second item
3. Third item

#### Task List

- [x] Task completed
- [ ] Task pending
- [ ] Another task

### Blockquotes

> This is a blockquote.
> 
> It can span multiple lines.

### Tables

| Name | Age | City |
| --- | --- | --- |
| Alice | 25 | New York |
| Bob | 30 | San Francisco |
| Charlie | 35 | Seattle |

### Math Support

Inline math: $E = mc^2$

Block math:

$$
\int_{-\infty}^{\infty} e^{-x^2} dx = \sqrt{\pi}
$$

### Mermaid Diagrams

#### Flowchart

```mermaid
graph TD
    A[Start] --> B{Is it working?}
    B -->|Yes| C[Great!]
    B -->|No| D[Debug]
    D --> B
    C --> E[End]
```

#### Sequence Diagram

```mermaid
sequenceDiagram
    User->>Editor: Type markdown
    Editor->>Editor: Render preview
    Editor->>VSCode: Sync content
    VSCode-->>User: Save file
```

#### Class Diagram

```mermaid
classDiagram
    class Editor {
        +String content
        +render()
        +save()
    }
    class Document {
        +String text
        +update()
    }
    Editor --> Document
```

### Links and Images

[Visit GitHub](https://github.com)

![VS Code Logo](https://code.visualstudio.com/assets/favicon.ico)

---

## Getting Started

1. Open this file with the Typora editor
2. Try editing in WYSIWYG mode
3. Toggle to source mode with the 👁 button
4. Use keyboard shortcuts for quick formatting

Enjoy writing!

