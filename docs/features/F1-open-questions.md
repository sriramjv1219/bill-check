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

| Check                                                       | Why it is open                                                                                                                                                                          |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening the camera on a real Android phone                  | Needs a phone and a USB cable. It can close the tab and lose the key. Must be settled before F2 is finished                                                                             |
| Bringing back a closed tab in a real browser                | Tested with a tab that has a copy of the key. Not tested with the browser's own "reopen closed tab"                                                                                     |
| Safari on iPhone, Firefox and a real screen reader          | All browser tests run in Chrome. Automated accessibility checks pass, and headings and messages receive focus or are marked as alerts                                                   |
| The protection rules on Vercel                              | The first deploy failed, because Vercel builds through an adapter. The rules are now filled in for it, tried here with a stand-in. Whether Vercel sends them can be seen only on Vercel |
| Someone new says what the app does after reading Start once | The founder's own check under S1                                                                                                                                                        |

## Known gaps in the code

Added on 28 December 2026, after the reviews. None is fixed.

| Gap                                                                   | What a family would see                                                                            | How we know                                 |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Saving that takes over 5 seconds can still finish                     | They are told that it failed, but a reload may open the next screen                                | Reproduced with a temporary test            |
| The browser blocks storage completely                                 | "Discard everything" says that it could not erase, even when nothing was saved                     | Reproduced with a temporary test            |
| Firefox older than 126 cannot list what is stored                     | Nothing to see. Discarding before agreeing creates an empty database                               | From reading the code. Not tried in Firefox |
| A tab missed a discard, and another tab has begun a newer check since | The old tab says "Everything was erased from this phone.", although the newer check is still there | From reading the code. Not tried            |

## A design document, corrected

`design-v4/low-level-design/07-security.md` said `form-action 'none'`. On 28 December 2026 the founder decided to keep `form-action 'self'`, and the document was corrected. With `'none'`, the "Reload" button on the crash page of Next.js stops working, because it is a form.
