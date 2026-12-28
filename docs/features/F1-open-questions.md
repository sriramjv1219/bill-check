# F1: open questions and checks

Written on 28 December 2026, while the founder was away. Nothing here stopped the building of F1.

## Questions for the founder (both answered)

1. **Another tab says "There was no activity for 30 minutes" while it was in use.** When one tab ends after 30 idle minutes, every tab is erased, as decided. The other tab then shows the same reason, although the family may have been using it.
   - Built now: the same sentence in every tab.
   - Decided on 28 December 2026: keep as built.
2. **A small correction of the phone's clock erases the check.** Phones correct their clock by themselves, sometimes backwards by a few seconds. As decided, any step back erases the check, because the idle time cannot be trusted.
   - Built now: strict, any step back.
   - Decided on 28 December 2026: keep it strict.

## Checks that need a person or a device

| Check                                                       | Why it is open                                                                                                                                       |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening the camera on a real Android phone                  | Needs a phone and a USB cable. It can close the tab and lose the key. Must be settled before F2 is finished                                          |
| Bringing back a closed tab in a real browser                | Tested with a tab that has a copy of the key. Not tested with the browser's own "reopen closed tab"                                                  |
| Safari on iPhone, Firefox and a real screen reader          | All browser tests run in Chrome. Automated accessibility checks pass, and headings and messages receive focus or are marked as alerts                |
| The protection rules on Vercel                              | The rules are added after the build. They work with `next start` on this computer. Whether Vercel sends them the same way can be seen only on Vercel |
| Someone new says what the app does after reading Start once | The founder's own check under S1                                                                                                                     |

## A design document, corrected

`design-v4/low-level-design/07-security.md` said `form-action 'none'`. On 28 December 2026 the founder decided to keep `form-action 'self'`, and the document was corrected. With `'none'`, the "Reload" button on the crash page of Next.js stops working, because it is a form.
