# Rendering markdown content

`<MarkdownRenderer content={body} />` parses a markdown string and emits the same components a hand-built page would use (`SectionHeading`, `BulletList`, `CodeBlock`, `TipBox`/`WarningBox`/`InfoBox`, body `<Text>`). It's the bridge for content authored in `.md` rather than TSX.

Source: [`src/components/MarkdownRenderer.tsx`](../../src/components/MarkdownRenderer.tsx). Parser: [`src/utils/markdownParser.ts`](../../src/utils/markdownParser.ts).

## Where it's used today

Two pages — [`01-markdown-automation.tsx`](../../src/pages/14-markdown-automation/01-markdown-automation.tsx) and [`03-supported-elements.tsx`](../../src/pages/14-markdown-automation/03-supported-elements.tsx) — read `content/chapters/12-markdown-demo.md` at build time via the shared loader [`src/utils/markdownDemo.ts`](../../src/utils/markdownDemo.ts), which strips the YAML-style frontmatter, splits on the authored page-break marker (asserting it appears exactly once), and returns the two halves:

```tsx
const [partOne, partTwo] = loadMarkdownDemoParts();

<MarkdownRenderer content={partOne} /> // first page
<MarkdownRenderer content={partTwo} /> // second page
```

The other files in `content/chapters/` are author drafts, not loaded by the build.

## Supported syntax

The parser is intentionally minimal — it covers what this project's chapter format needs and nothing else.

| Markdown | Renders as |
|---|---|
| `# Heading` | `<Text style={styles.h1}>` |
| `## Heading` | `<SectionHeading>` (gold bar + h2) |
| `### Heading` | `<Text style={styles.h3}>` |
| `* item`, `- item`, or `+ item` (consecutive lines) | `<BulletList items={[...]} />` |
| ```` ```lang\ncode\n``` ```` | `<CodeBlock language="lang">{code}</CodeBlock>` |
| `> [!TIP]` block (see below) | `<TipBox>` |
| `> [!WARNING]` block | `<WarningBox>` |
| `> [!INFO]` block | `<InfoBox>` |
| `**bold**` (inline) | `<Text style={styles.bold}>` span |
| `*italic*` / `_italic_` (inline) | `<Text style={styles.italic}>` span |
| `` `code` `` (inline) | `<Text style={styles.inlineCode}>` span |
| Other text (consecutive lines) | `<Text style={styles.body}>` (joined with spaces) |

Anything not in this table generally falls through to body text, so links, images, horizontal rules, HTML comments, and markdown tables render as literal characters. Plain blockquotes and malformed or unsupported alert variants are the exception: the parser strips the leading `>` and renders the remaining text as ordinary body copy. Inline `**bold**`, `*italic*`, and `` `code` `` runs are recognized inside headings, paragraphs, list items, and callout bodies (underscore italics require non-alphanumeric boundaries, so `snake_case` identifiers are left alone).

### Callout syntax

GitHub-flavored alert syntax with an optional inline `label`:

```markdown
> [!TIP] label="Pro tip"
> Multi-line callout
> body lines start with `>`.

> [!WARNING]
> Defaults to label "WARNING".
```

The variant token (`TIP`/`WARNING`/`INFO`) is matched case-insensitively. The label string falls back to the uppercase variant name.

### Paragraph wrapping

Consecutive non-blank, non-special lines are joined with a single space — newlines inside a paragraph become spaces. Use a blank line to start a new paragraph.

## When to use it

- Loading authored content from `.md` files at build time (current pattern: one demo chapter split across two page components).
- Rendering supported Markdown supplied by a CMS or a Markdown-first authoring workflow. This is a one-way rendering step, not a round trip back to the source.

For chapters where the layout matters (cross-page splits, custom callouts, side-by-side comparisons), write TSX directly — the parser doesn't expose enough of the component library to compose those. See [add-a-page](add-a-page.md).

## Limitations to know

- **Build-time read.** Both markdown-automation pages use `fs.readFileSync` synchronously inside their React component bodies. That works because `tsx` runs the files in Node — but it ties the build to the markdown file's presence on disk. Move the read into a build-time prep step if you want to ship the rendered chapter without the source file.
- **No links, no images.** Link and image syntax pass through as raw characters. Use TSX if you need those.
- **No ordered lists, no `####`.** `1. item` lines have no branch, so they merge into a body paragraph. The parser warns when an ordered item begins a body-text group, but can miss one following other prose (use `-` bullets instead). `#### heading` degrades to a body paragraph with the `####` markers stripped, and the parser emits a `console.warn` naming the line; only `#`/`##`/`###` are headings.
- **Code-block language label is cosmetic.** `lang` is a string passed to `<CodeBlock>`, which renders it as the gold label only. It does *not* select a highlighter: `src/utils/syntaxHighlight.ts` is one language-agnostic JS/TS tokenizer applied to every block regardless of the label. See [syntax-highlighting reference](../reference/syntax-highlighting.md) for what it recognizes.
