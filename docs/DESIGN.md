# Design principles

People open this app when they are tired, worried or grieving, often at a hospital counter on a phone.

1. **Phone first.** Start at 360 pixels wide. No sideways scrolling.
2. **One clear action per screen.** Say what happens next.
3. **Calm.** No alarm colours for a possible billing issue, no exclamation marks, no countdown pressure.
4. **Plain English.** Short sentences and everyday words. Explain a billing term where it appears.
5. **Never colour alone.** Pair colour with words or an icon.
6. **Show doubt openly.** The first look says "still being checked" and "This may change".
7. **Always a way out.** "Discard everything" is in the menu on every screen.

## Rules

- WCAG 2.2 AA. Text at least 16 pixels, touch targets at least 44 pixels, everything usable by keyboard.
- Amounts in rupees with Indian grouping: ₹1,25,000.00. Align figures in columns.
- Dates like 24 Dec 2026.
- Keep each page within 300 KB of JavaScript, and the start page within 310 KB. Load pdf.js, the photo readers and the report builder only when needed. The photo readers are a separate download of about 20 MB.
- Sentences for families come from fixed templates in one file, never from AI and never written inside a component.
- Use the shadcn/ui components and the colour variables in `globals.css`. No one-off colours.

## Findings

Write each one as a question with its evidence: "Page 2, row 14: 5 × ₹11.70 comes to ₹58.50, but the bill appears to charge ₹108.50. Could you please check this?"
