# Troubleshooting

Common build errors and rendering surprises when editing the source, with the smallest fix that resolves each. End-user troubleshooting (what readers of the book see) lives in the book itself at `src/pages/13-troubleshooting/`.

## Build errors

### Build lock exists

`pnpm build` fails if `output/.build.lock` already exists, protecting the shared temporary PDF and TOC positions from concurrent builds. Wait for the other build to finish before retrying. An unclean termination can leave a lock behind: inspect `output/.build.lock/owner.json` for the host and process ID, and verify that no build is running on that host before removing the lock directory. If the owner cannot be verified, leave the lock in place. Once no build is active, run `rm -r output/.build.lock` and retry.

After SIGINT or SIGTERM, cancellation waits for any in-flight render or synchronous Poppler command to finish before releasing the lock. A signal arriving as the validated PDF is being promoted can race the atomic rename.

### Console warning: `Invalid '...' string child outside <Text> component`

A raw string ended up directly under a `<Page>` or `<View>`. The renderer logs the warning above and omits the string from the output, so the symptom is text disappearing from the rendered page. Put ordinary copy in `<Text>`; text-capable primitives such as `<Link>` are exceptions. Wrap it:

```tsx
// Wrong
<View>Hello</View>
// Right
<View><Text style={styles.body}>Hello</Text></View>
```

This also fires for stray whitespace inside conditional fragments like `{cond && ' '}`. Either drop the space or wrap it.

### Build hangs or runs out of memory on large pages

Large documents can exhaust Node's available heap. If the error indicates a heap limit, try `NODE_OPTIONS=--max-old-space-size=4096 pnpm build` and reduce image sizes or split the document if needed.

### Font registration, loading, and weight fallback

The symptom identifies the cause:

1. If neither a text element nor an ancestor supplies `fontFamily`, react-pdf uses its built-in Helvetica default.
2. An unknown or mismatched `fontFamily` throws a "Font family not registered" build error. Keep the `src/fonts.ts` side-effect import before rendering.
3. A path in `Font.register` that does not resolve fails while loading the font. Check that the `.ttf` file exists in `fonts/`.
4. An unavailable `fontWeight` uses directional fallback among registered weights of the requested style. Inter registers 400 / 500 / 600 / 700 in normal style and 400 / 600 / 700 in italic; use the project's weight tokens so the requested result is intentional.

To verify: open a content page in `output/pages/page-NN.png` and look for Helvetica's narrow letterforms versus Inter's wider ones.

### Build fails with "expected exactly one page-break marker line"

`content/chapters/12-markdown-demo.md` is the one authored Markdown file the build consumes, and editing it is the one `.md` change that can fail the build: both `src/pages/14-markdown-automation/` pages split it on a single `<!-- page-break -->` marker line (via `src/utils/markdownDemo.ts`). Deleting the marker, duplicating it, or breaking its own-line placement throws this error — restore exactly one marker line between the two halves.

## Rendering surprises

### CodeBlock displays `$$` instead of `$`

The `<CodeBlock>` body is a JS template literal. Inside template literals:

- `${expr}` — interpolates `expr`
- `\${expr}` — renders the literal characters `${expr}`
- `$\${expr}` — renders `$${expr}` (one literal `$` plus another from the escape)

When the *displayed* code is itself a template literal (e.g. an invoice formatter rendering `` `$${price}` ``), the `$\${...}` form is correct because the inner `${...}` is a real interpolation in the displayed snippet.

When the *displayed* code is JSX (`<Text>Total: ${price}</Text>`), the `$` is a literal character and `{price}` is a JSX expression — write `\${price}` in the source, not `$\${price}`. Otherwise the rendered PDF shows `$$`.

There is also a third option that sidesteps escaping entirely: split the displayed snippet into concatenated pieces so no `${` appears in the outer template literal. That's what `src/pages/12-premium-recipes/07-recipe-invoice.tsx` does (`` 'INVOICE #' + ... `` style) — read it as the working example of the concatenation approach, not of the `\${...}` escape.

### Section heading appears at the bottom of a page with no body

On a wrapping `<Page>`, add `minPresenceAhead={40}` to the heading wrapper; `<SectionHeading>` already carries it. On this project's default fixed `ContentPage wrap={false}`, rebalance the page or split later content into another source file instead.

### Callout box splits across a page

The colored box renders empty on one side of the page break. `<TipBox>`, `<WarningBox>`, `<InfoBox>` all set `wrap={false}` internally. If you composed a callout by hand from `<View style={styles.tipBox}>`, add `wrap={false}` to the outer `<View>`.

If the callout legitimately doesn't fit on one page even alone, split the content across two callouts.

### Bullet list orphans the dot from its text

`<BulletList>` items are `wrap={false}` individually. The dot can only orphan if you're using a custom list — wrap each `{dot, text}` row in `<View wrap={false}>`.

### Two `<View style={{ width: '50%' }}>` stack vertically

`flexDirection` defaults to `'column'`. Add `flexDirection: 'row'` to the parent.

## PNG export

### `pdftoppm: command not found`

Install poppler-utils:

- Debian / Ubuntu: `sudo apt-get install -y poppler-utils` (the script prints this command; it never runs it for you).
- macOS: `brew install poppler`.
- Fedora / RHEL: `sudo dnf install poppler-utils`.

### Exported PNGs look stale

`scripts/export-pages.sh` removes matching `output/pages/page-*.png` files before re-rendering and checks the exported count against the PDF. Run `pnpm pipeline` to rebuild the PDF before exporting; `pnpm export` alone uses the existing PDF. If export fails, rerun it before inspecting the PNGs.

### Export fails with "react-pdf-ai-builders-guide.pdf not found"

Run `pnpm build` first, or use `pnpm pipeline` to chain both.

## Workflow

### TypeScript "errors" during build

`tsx` does not type-check; it transpiles. A type error may therefore go unnoticed by the build, although a related runtime error can still fail it. Run `pnpm typecheck` to catch type errors. (Plain `tsc --noEmit` fails on a fresh clone: `src/registry.ts` is gitignored and must be regenerated by `pnpm sync`, which both `pnpm typecheck` and `pnpm build` call.)

### Hot reload doesn't update the PDF viewer

`pnpm dev` (`tsx watch`) re-renders the PDF on save. If your viewer does not reload it automatically, re-open `output/react-pdf-ai-builders-guide.pdf` after each save.

### Page count changed unexpectedly after a one-line edit

Adding a line of body text to a page near the bottom can exceed the intended LETTER box. With `<ContentPage wrap={false}>` (the project default), react-pdf can enlarge that physical page rather than add another one; the build's `pdfinfo` guard then fails and identifies the offending page. Split legitimate overflow into a continuation file instead of fighting the layout. After non-trivial edits, confirm the page count with `pdfinfo output/react-pdf-ai-builders-guide.pdf` and update any docs that cite it (`README.md`, `docs/README.md`, `TASK.md`).
