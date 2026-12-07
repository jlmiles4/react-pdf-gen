# Template: Common React-PDF Patterns & Workarounds

Reference for layout patterns that work in `@react-pdf/renderer` and fixes for what doesn't.

---

## Working Patterns

### Two-Column Layout
```tsx
<View style={{ flexDirection: 'row', gap: spacing.md }}>
  <View style={{ flex: 1 }}>
    <Text style={styles.body}>Left column</Text>
  </View>
  <View style={{ flex: 1 }}>
    <Text style={styles.body}>Right column</Text>
  </View>
</View>
```

### Three-Column "Grid"
CSS Grid is not supported. Use flexbox with explicit widths:
```tsx
<View style={{ flexDirection: 'row' }}>
  <View style={{ width: '33%', padding: 8 }}><Text>Col 1</Text></View>
  <View style={{ width: '33%', padding: 8 }}><Text>Col 2</Text></View>
  <View style={{ width: '33%', padding: 8 }}><Text>Col 3</Text></View>
</View>
```

### Card with Accent Border
```tsx
<View wrap={false} style={{
  borderWidth: 1,
  borderColor: colors.neutral[200],
  borderRadius: borders.radius.md,
  padding: spacing.lg,
  marginBottom: spacing.lg,
  backgroundColor: colors.neutral[50],
}}>
  <Text style={styles.h3}>Card Title</Text>
  <Text style={styles.body}>Card content here.</Text>
</View>
```

### Pull Quote
```tsx
<View wrap={false} style={{
  borderLeftWidth: 3,
  borderLeftColor: colors.accent[500],
  paddingLeft: spacing.lg,
  marginVertical: spacing.lg,
}}>
  <Text style={{
    ...typography.h3,
    fontStyle: 'italic',
    // h3 is weight 600, but 01-project-setup.md registers italic only at 400.
    // Asking for an unregistered weight+style silently falls back, so state the
    // weight you actually registered — or register a 600-italic face too.
    fontWeight: 400 as const,
    color: colors.primary[700],
  }}>
    "The quote text goes here."
  </Text>
</View>
```

### Checklist with Icons
```tsx
{items.map((item, i) => (
  <View key={i} wrap={false} style={{
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.neutral[100],
  }}>
    <CheckIcon size={12} color={colors.success} />
    <Text style={{ flex: 1, ...typography.body, color: colors.neutral[800] }}>{item}</Text>
  </View>
))}
```

### Horizontal Flow Diagram
```tsx
<View style={{
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-around',
  padding: spacing.md,
  backgroundColor: colors.neutral[50],
  borderRadius: borders.radius.md,
}}>
  {steps.map((step, i) => (
    <React.Fragment key={i}>
      {/* Set the family explicitly: with none set, this falls back to built-in
          Helvetica, whose encoding has no → and renders the wrong glyph. */}
      {i > 0 && <Text style={{ fontSize: 16, fontFamily: fonts.body,
        fontWeight: 400 as const, color: colors.neutral[400] }}>→</Text>}
      <View style={{ alignItems: 'center', width: 80 }}>
        <Text style={{ fontSize: 18, fontFamily: fonts.heading, fontWeight: 700 as const,
          color: colors.accent[500] }}>{i + 1}</Text>
        <Text style={{ fontSize: 9, fontFamily: fonts.bodyBold, fontWeight: 600 as const,
          textAlign: 'center' }}>{step}</Text>
      </View>
    </React.Fragment>
  ))}
</View>
```

## What Doesn't Work (and Fixes)

### Drop Shadows
`box-shadow` is not supported. Fake it with asymmetric borders:
```tsx
<View style={{
  borderWidth: borders.medium,
  borderColor: colors.neutral[200],
  borderRadius: borders.radius.md,
  borderBottomWidth: borders.thick,
  borderRightWidth: borders.thick,
  borderBottomColor: colors.neutral[300],
  borderRightColor: colors.neutral[300],
  padding: spacing.lg,
  backgroundColor: colors.white,
}}>
  <Text>Card with faux shadow</Text>
</View>
```

### Gradient Backgrounds
CSS gradients don't work. Use SVG LinearGradient:
```tsx
import { Svg, Defs, LinearGradient, Stop, Rect } from '@react-pdf/renderer';

<View style={{ position: 'relative', height: 100 }}>
  <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    viewBox={`0 0 ${page.contentWidth} 100`}>
    <Defs>
      {/* gradientUnits="userSpaceOnUse" is required to use viewBox coordinates.
          Without it the renderer defaults to objectBoundingBox, where x1/x2 are
          fractions of the shape's box — x2={page.contentWidth} would land far
          off-canvas and the rect would render as a flat fill. */}
      <LinearGradient id="bg" gradientUnits="userSpaceOnUse"
        x1="0" y1="0" x2={page.contentWidth} y2="0">
        <Stop offset="0%" stopColor={colors.primary[700]} />
        <Stop offset="100%" stopColor={colors.primary[500]} />
      </LinearGradient>
    </Defs>
    <Rect width={page.contentWidth} height="100" fill="url(#bg)" />
  </Svg>
  <Text style={{ color: colors.white, padding: spacing.lg }}>
    Content over gradient
  </Text>
</View>
```

### Text Wrapping Around Images
Use `float: 'left'` or `float: 'right'` to wrap sibling text around an image. Check for overlap: wrapping may be measured too short, so reserve height with `minHeight` when needed. For a fixed side-by-side layout instead, use a row:
```tsx
<View style={{ flexDirection: 'row', gap: 16 }}>
  <Image src="photo.png" style={{ width: 120, height: 90 }} />
  <View style={{ flex: 1 }}>
    <Text>Text beside the image, not wrapped around it.</Text>
  </View>
</View>
```

### Not Supported (No Workaround)
- CSS Grid (`grid-template-*`) — use flexbox with explicit widths
- `display: inline` / `block` / `table` — everything is flex
- `box-shadow` / `text-shadow` — use borders (see above)
- CSS animations / transitions — PDF is static
- `calc()` and CSS variables — use JS calculations (`@media` width/height/orientation queries are supported)
- Pseudo-selectors (`:hover`, `::before`) — not applicable to PDF

## Page Break Control

```tsx
// Prevent splitting across pages
<View wrap={false}>...</View>

// On a wrapping Page, keep a heading with following content
<View wrap={false} minPresenceAhead={40}>...</View>

// Force page break before element
<View break>...</View>

// Repeat on every subpage generated by this wrapping Page
<View fixed>...</View>
```

## Performance Tips
- Keep page files under 250 lines for AI context efficiency
- Use `StyleSheet.create()` for reusable named styles; inline objects and arrays are valid for one-off overrides
- Limit SVG complexity (simple icons, not illustrations)
- Register fonts once at startup, not per render
- If render time spikes, profile image dimensions and repeated asset work first
