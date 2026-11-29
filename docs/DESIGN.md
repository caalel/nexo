# Nexo design system

This is the permanent reference for Nexo's visual identity, interface composition, accessibility, interaction patterns, and visual implementation and validation conventions. Consult it before changing visual components, styles, or tokens. Component descriptions reflect the current frontend; recommendations explicitly marked as guidance for new UI apply when extending it. Business rules, API contracts, and data processing belong outside this guide.

## 1. Identity and visual principles

Nexo is editorial, warm, calm, understated, and personal: a useful notebook rather than a collection of competing panels. Cream paper surfaces, warm beige navigation, serif editorial headings, and restrained terracotta establish the identity. Build hierarchy with typography, alignment, whitespace, and weight before adding color or containers.

- Use terracotta sparingly for branding, active navigation, actions, and focus.
- Use semantic colors for meaning. Ordinary waiting and inactive outcomes do not require warning or error colors.
- Prefer thin separators and quiet surfaces. Avoid decorative gradients, textures, heavy shadows, saturated badge collections, and nested icon boxes without a purpose.
- Keep content readable and actions recognizable. Visual restraint must not hide errors, controls, focus, or status labels.
- Screenshots communicate aesthetic direction. Their sample data, dimensions, and layout do not define product functionality.

### Wordmark and icons

The visible wordmark is `nexo.`: Georgia at normal weight and tracking, `ne` and `o` in `nexo-text`, both `x` and `.` in `nexo-accent`. Reuse `Wordmark` and preserve its single accessible name. Its current sizes are `text-2xl` for compact use, 28px in the full sidebar, and `text-3xl` for default use; do not change approved branding incidentally.

Use existing inline SVGs with `stroke-current`, rounded caps/joins, and accessible names on their controls. Navigation icons use a 24-unit viewBox and 1.65-unit stroke. Most interface icons are `size-4` or `size-5`; small record actions use smaller glyphs. Decorative icons, including the hired check, are hidden from assistive technology. A new icon needs a recognition or communication purpose; no icon dependency is required.

## 2. Semantic palette

The single source of color values is `apps/web/src/index.css`, using Tailwind v4's CSS-first `@theme static`. In the table below, every suffix belongs to `--color-nexo-`; utilities use names such as `bg-nexo-surface` and `text-nexo-action`. Keep hex values out of components. The root uses `color-scheme: light`.

| Token suffix | Value | Responsibility |
| --- | --- | --- |
| `bg` | `#F7F3EA` | Cream page background, including authentication and fallback views. |
| `sidebar` | `#EBE3D5` | Desktop sidebar, mobile header, and mobile navigation panel. |
| `surface` | `#FCF9F2` | Cards, tables, fields, menus, and dialogs. |
| `surface-muted` | `#F0EADF` | Neutral badges, quiet control hover, and disabled controls. |
| `text` | `#1F1B16` | Main text, record titles, active navigation, ordinary icons. |
| `muted` | `#6D6256` | Secondary copy, labels, metadata, placeholders, inactive navigation. Keep readable text opaque. |
| `inactive` | `#797266` | Rejected, withdrawn, and no-response badge text on `surface`. |
| `accent` | `#D4553A` | Wordmark accents, active navigation bar, sparse markers. |
| `action` | `#AD402B` | Primary fills and small actionable text. |
| `action-hover` | `#963624` | Enabled primary hover and supported link hover. |
| `action-active` | `#7E2D1F` | Enabled primary pressed state. |
| `on-action` | `#FCF9F2` | Text/icons on filled primary and destructive actions. |
| `border` | `#DED5C6` | Decorative surface outlines and structural separators. |
| `border-control` | `#8A7A68` | Boundaries necessary to identify fields and outlined actions. |
| `border-hover` | `#6E5D4D` | Enabled control-boundary hover. |
| `focus` | `#AD402B` | Opaque keyboard focus outline. |
| `success` | `#4A6B2F` | Offers, hiring, and positive feedback. |
| `success-soft` | `#E8EDDD` | Positive badge background. |
| `error` | `#A83232` | Validation/request errors and destructive action fill. |
| `error-hover` | `#8E2929` | Enabled destructive hover and pressed fill. |
| `error-soft` | `#F7E7E3` | Soft background for contained error feedback. |
| `warning` | `#7A551C` | Text and icons for actionable caution; ordinary waiting uses neutral colors. |
| `warning-soft` | `#F4EBD7` | Soft background for actionable caution. |
| `overlay` | `rgb(31 27 22 / 40%)` | Native modal backdrop. |

Equal values do not imply interchangeable roles: `on-action` is not a page background role, and `focus` is separate from action styling. Use documented soft backgrounds rather than arbitrary opacity recipes for readable states. Existing decorative borders may use token opacity; inactive badges specifically use `border/60`.

### Contrast requirements

Target at least 4.5:1 for ordinary text, 3:1 for large text, and 3:1 for essential control boundaries and indicators against adjacent colors. Calculate actual pairs after changing backgrounds or opacity; these reference ratios do not establish rendered accessibility:

| Pair | Approximate ratio |
| --- | --- |
| `text` / `bg` | 15.46:1 |
| `muted` / `surface`; `muted` / `sidebar` | 5.65:1; 4.67:1 |
| `muted` / `surface-muted` | 4.97:1 |
| `inactive` / `surface` | 4.53:1 |
| `on-action` / `action` | 5.63:1 |
| `on-action` / `error-hover` | 7.99:1 |
| `success` / `success-soft` | 5.12:1 |
| `border-control` / `surface` | 3.94:1 |

Brand `accent` has only 3.68:1 against `bg`; use `action` for small actionable text. The structural border is deliberately faint (about 1.38:1 on `surface`) and is not an adequate sole control boundary. `inactive` is approved for badge text on `surface`; do not assume it meets ordinary-text contrast on darker neutrals. Do not apply whole-badge or whole-row opacity to simulate inactivity.

## 3. Typography

| CSS token | Stack | Application |
| --- | --- | --- |
| `--font-display` | `Georgia, 'Times New Roman', serif` | Wordmark, explicit editorial headings, large summary numbers. |
| `--font-sans` | `Arial, Helvetica, sans-serif` | Default body text, navigation, controls, labels, record titles, tables. |
| `--font-mono` | `'Courier New', Courier, monospace` | Standalone application dates and appropriate technical values. |

These are system stacks with no external font loading. Typography follows visual responsibility, not HTML heading level: `h2` summary labels and record titles remain sans-serif. There is no blanket serif rule for all headings.

| Role | Current scale and treatment |
| --- | --- |
| Auth page heading | `text-3xl sm:text-4xl`, display, normal weight, tight leading, normal tracking. |
| Authenticated page heading | `text-2xl sm:text-3xl`, display, normal weight. |
| Dialog/editorial section heading | `text-xl sm:text-2xl`, display, normal weight; dialog leading is tight. |
| Large summary numbers | Display, normal weight; application summaries use `text-2xl`, primary dashboard summaries `text-4xl sm:text-5xl`. |
| Record title | Sans-serif, `text-base font-semibold`. |
| Body and controls | Sans-serif, `text-sm`; longer body copy uses relaxed leading. |
| Form label | `text-sm font-medium`; help, counters, and field errors use `text-xs`. |
| Badges and standalone dates | `text-xs`; dates use monospace, counters may use tabular numbers. |

Use 400 for regular/serif copy, 500 for labels and ordinary controls, and 600 for primary actions and emphasis. Keep sentences around localized dates in sans-serif; not every `time` element needs monospace. Guidance for new UI: start from these scales, avoid custom tracking/sizes, and use `text-base` inputs when device usability requires it. Check wrapping on supported systems because fallback font metrics vary.

## 4. Layout, spacing, and navigation

The shell fills available document width, with shrinkable flex descendants and no global horizontal clipping. Do not impose a pixel minimum on `body`: a nominal 320px viewport can have less usable width when a classic scrollbar is present. The centered content container is `w-full min-w-0 max-w-5xl`.

- Main gutters: `px-4 sm:px-8 md:px-10 lg:px-12 xl:px-16`; mobile header gutters match through `sm`.
- Main vertical padding: `py-8 sm:py-10`. Common section gaps are `mb-6`, `mb-8`, `mb-10`, or `sm:mb-12`, according to hierarchy.
- Use Tailwind's default spacing, including appropriate half-steps. Related controls use `gap-2` or `gap-3`; fields/forms use `gap-2`/`gap-4`.
- Preserve `min-w-0` through flex/grid containers. Long labels and untrusted content must wrap; a narrower column must not force the document wider.
- Check 320px, 375px, 768px, and desktop, including text enlargement and both sidebar states. Use default `sm`/`md`/`lg`/`xl` breakpoints, not device-specific cutoffs.

### Approved navigation

Desktop navigation begins at `md` (48rem), with `w-60` expanded and `w-20` collapsed sidebar widths. Keep the CSS breakpoint and `matchMedia` condition aligned. Active links have a 2px terracotta left border, stronger main text, and no filled-button background or shadow. Inactive links reserve the same border space. Icons are neutral and thin.

The mobile header opens a native modal navigation panel, `w-72 max-w-full`, over the warm overlay. Preserve accessible link names, `aria-current`, focus styling, language controls, visible sign-out errors, and mobile close/navigation behavior. The sidebar footer has a subtle horizontal rule and a selected `PT`/`EN` identifier that remains visible when collapsed. Never add application counters to sidebar links.

The language selector uses a menu with radio-style selection and keyboard navigation. Its shared popup has a small shadow and a neutral selected background. Its page variant is a compact bordered control; sidebar variants remain integrated into navigation rather than becoming independent cards.

## 5. Controls and forms

Reuse `AuthField` for authentication fields. Opportunity dialogs use the established labeled field layout. There is no generic button/form component library: align existing Tailwind patterns without introducing abstractions for styling alone.

### Buttons

Primary and confirmation actions use a minimum height of 44px (`min-h-11`), `rounded-lg`, `text-sm font-semibold`, comfortable horizontal padding, and wrapping labels. Authentication submits fill their form width. Secondary/cancel actions use the same minimum height and radius, `font-medium`, a `border-control` outline, and main text on `surface`.

| Variant | Normal | Enabled hover | Enabled pressed |
| --- | --- | --- | --- |
| Primary | `action` fill / `on-action` text | `action-hover` | `action-active` |
| Destructive confirmation | `error` fill / `on-action` text | `error-hover` | `error-hover` |
| Secondary | `surface`, control border, main text | `surface-muted`, main text | Retains the readable neutral treatment. |

Use `transition-colors duration-150` where implemented; do not add decorative button shadows or press translations. Disabled primary/secondary actions use `surface-muted`, `muted` text, and a not-allowed cursor; restrict hover/pressed styling to enabled controls. Loading labels remain readable and prevent duplicate submission through the existing logic. Auth spinners inherit current text color, so their active arc remains legible on disabled fills; reduced motion stops their animation.

Dialog close buttons are 40px (`size-10`) and have a neutral hover/disabled treatment. Existing compact opportunity actions and password toggles are 32px (`size-8`); keep their accessible names and focus outlines. The sidebar's own controls retain their approved sizes. Guidance for new UI: aim for 44px touch targets; smaller controls need at least 24px targets or sufficient separation.

### Fields

File selection uses a rounded, dashed control outline with a neutral upload icon, centered instructions, a named native file input, and secondary format/size help. Keep conventional selection keyboard accessible alongside drag and drop, with a visible focus outline around the selection control. After selection, show the wrapping file name, secondary size, and an explicit removal action. Pending selection controls remain readable and unavailable; validation and request errors stay inside the dialog.

Optional file attachments pair a labeled native select with a quiet upload action beneath it. Expand file selection inline within the current dialog, keeping its surrounding fields visible and avoiding stacked modals. Give the inline upload its own Cancel and confirmation actions, keep feedback adjacent, and return focus to the select when the inline panel closes. Show only one set of confirmation and cancellation actions at a time: hide the main form footer while the inline upload actions are visible, and restore it when the inline panel closes.

- Single-line fields: `h-11 w-full rounded-lg`, `surface` fill, `px-3.5 text-sm`, readable opaque placeholder, `border-control` boundary.
- Enabled valid fields: `border-hover` on hover and `focus` border on keyboard focus. Error fields retain the red error border while the outer focus outline remains visible.
- Textareas: same surface, radius, typography, border, and interaction colors; `px-3.5 py-3` and vertical resizing. The archive textarea starts at three rows.
- Labels use `text-sm font-medium`; field groups use `gap-2`, forms `gap-4`. Optional markers and character counts use secondary `text-xs` copy.
- Disabled fields use `surface-muted` and `muted` text without lowering the opacity of the entire form.
- Keep visible labels, input types, autocomplete, required/optional semantics, password visibility behavior, and field-error associations. Never replace a label with a placeholder.

The time zone selector uses a native `select` with the same 44px field dimensions, shrinkable width, surface, typography, and border/focus/error/disabled treatment as other fields. Keep its visible label, associated help/error text, and native keyboard selection. The language menu is not a generic form select.

An optional context selector at the start of a dialog form uses the same native select treatment, with helper text below it and a `border-nexo-border/30` separator before the detail fields.

List search and filter controls sit above the results with visible labels and the standard field treatment. Stack them with `gap-2` on narrow screens. From `sm`, align the controls along their bottom edge in one row, letting search fill the remaining width and keeping the filter at its natural content width on the right. Search fields use a decorative magnifying glass inside the left edge, with input padding reserving its space; status filters use a native select. Distinguish an empty collection from no matching results. The latter keeps the controls visible, announces explanatory feedback, and offers a secondary action to clear the controls and return focus to search.

## 6. Dialogs

Application edit/delete dialogs and create, edit, archive, and delete opportunity dialogs share the same visual structure:

1. Native `dialog` with a surface background, `rounded-xl`, thin structural border, `shadow-sm`, and `overlay` backdrop without blur.
2. `w-11/12 max-w-lg max-h-11/12 overflow-y-auto`, centered in the viewport. Padding is `p-5 sm:p-6`.
3. Header with `gap-4 pb-6`, shrinkable/wrapping text, display heading, `text-sm leading-relaxed` secondary description, and a 40px close action.
4. Content uses existing forms and `gap-4`, with inline field/request errors.
5. Footer uses `gap-3 pt-2`, stacked in `flex-col-reverse` on small screens and right-aligned in a row at `sm`. This puts the primary action above Cancel on mobile while preserving existing DOM/tab order.

Action-choice dialogs use the same shell and header, with full-width buttons stacked in `flex-col gap-3 pt-2` at all breakpoints. Place the filled primary action first, followed by outlined alternatives. The destructive alternative uses `text-nexo-error` without a destructive fill.

Keep title/description associations, native modal opening, body scroll restoration, and pending close guards. Do not replace native dialog behavior or silently alter which actions are blocked while pending. Browser-based focus containment/restoration and mobile keyboard behavior require manual validation; jsdom tests model modal visibility rather than a complete native layout/focus engine.

The application detail header pairs a secondary Edit button with a 44px ellipsis menu trigger. On mobile, the actions follow the wrapping title/company block and Edit fills the available width; at `sm`, actions sit beside the heading. The menu uses a quiet surface, structural border, small shadow, wrapping labels, and a destructive text action for deletion. Preserve `aria-haspopup`, expanded state, named menu/items, arrow/Home/End navigation, Escape focus restoration, and dismissal on outside interaction or focus leaving the menu and its trigger. Opening a confirmation first closes the menu and anchors focus restoration to its trigger. Edit initially focuses the title field; destructive confirmation initially focuses Cancel. Dialogs keep drafts and visible error feedback after a failed submission and block dismissal and repeated submission while pending.

## 7. Content components and feedback

### Application badges

Use localized status labels with the following visual treatments. Informational labels must remain distinguishable from disabled controls:

| Status | Treatment |
| --- | --- |
| `AWAITING_RESPONSE` | `surface-muted`, muted text, medium weight. |
| `IN_PROGRESS` | Same neutral treatment. |
| `OFFER_RECEIVED` | `success-soft`, olive text, medium weight. |
| `HIRED` | Same olive treatment plus a small decorative check. |
| `REJECTED` | No fill, `border/60`, opaque `inactive` text, normal weight. |
| `WITHDRAWN` | Same inactive appearance. |
| `NO_RESPONSE` | Same inactive appearance. |

Badges use `rounded-full px-2.5 py-1 text-xs`, aligned icon/text with `gap-1.5`. Hiring uses the positive palette. Rejection and withdrawal use the inactive palette rather than the error palette.

Share semantic background and text color definitions for `neutral`, `positive`, and `inactive` tones, not complete component styles. Each component owns its border, font weight, spacing, shape, and markup, while keeping status labels localized.

The application list keeps the compact capsule treatment in `ApplicationStatusBadge`: inactive badges have no fill, use `border-nexo-border/60`, and retain normal weight; other badges use their tone's background and medium weight. The detail page uses the separate interactive `ApplicationStatusIndicator`: `rounded-md`, `px-3 py-2 text-sm`, `gap-2`, and a `size-1.5` circular marker before the label. It uses its tone's background and text colors directly, including `surface` behind `inactive` text to preserve its approved contrast. Inactive labels retain normal weight; other tones use medium weight. The control uses `border-control` for a recognizable boundary, `border-hover` on enabled hover, and the standard focus outline. The marker inherits the text color and is decorative (`aria-hidden="true"`); a small decorative Chevron Down follows the wrapping label.

Status selection menus use a quiet `surface`, structural border, `rounded-xl`, `shadow-sm`, and compact padding. Constrain their width to the available container and their height with local vertical scrolling. Named groups have secondary semibold headings and a thin separator. Options have 44px minimum targets, wrapping labels, semantic text-colored circular markers, and a small decorative check for the selected item. Neutral/positive options use `surface-muted` for hover/selection; inactive text stays on `surface` with an underline on hover to retain contrast. Selection is also exposed through `menuitemradio` and `aria-checked`. Opening focuses the current option; arrows, Home, and End move focus. Escape and selection restore trigger focus; outside interaction and focus leaving the control dismiss the menu. Pending controls remain focusable with `aria-disabled`, suppress activation, and show a visible status announcement. Request errors use adjacent localized alert text.

### Timelines

Composition surfaces place a small, secondary character counter at the left of the action row, with actions aligned right. Format numbers for the active language. Allow the counter and wrapping actions to flow onto separate lines on narrow screens. An exceeded limit uses the error token for the counter plus an associated validation message; preserve the text for correction. The counter itself is not a live region.

Contextual menus stay within both horizontal and vertical bounds of the visible viewport, including when an on-screen keyboard reduces usable space. Maintain a quiet margin and trigger gap, constrain width before wrapping labels, open above when needed, and scroll internally only when space is insufficient. Keep focused options visible and preserve the independent straight separator between ordinary and destructive actions. An unavailable menu closes and requires a new activation once available.

Text composition and inline editing use one rounded surface with comfortable padding. Integrate a real, accessibly named textarea with a transparent background and no internal border; retain a visible keyboard focus outline. The composer has a quiet structural outline, while the inline editor uses the stronger control border. Place wrapping actions inside the surface below the text, aligned right: secondary Cancel before terracotta Save, or a single terracotta Add action. Keep errors adjacent to the textarea with an accessible association and visible announcement, and announce processing without hiding the draft. Disabled controls retain readable muted text. Preserve multiline content and wrap long text without horizontal page overflow.

Event contextual menus use a neutral ellipsis target beside the timestamp, a quiet rounded surface, a structural border and a small shadow. Items pair decorative pencil/trash icons with wrapping text; destructive text uses the error token. Keep 44px targets, viewport-constrained width and height, and open above when space below is insufficient. Support arrows, Home/End, Escape, outside interaction and focus exit; restore trigger focus after dismissal or cancellation. Inline editing focuses the textarea and temporarily hides its contextual trigger. Destructive confirmation uses the established modal and red primary action, initially focusing Cancel; when the originating item disappears, focus the section heading.

Contextual timeline actions sit below event content as terracotta text buttons with a small decorative undo icon, no fill or border, a 44px minimum target, wrapping labels, underline on enabled hover, and the standard keyboard focus outline. Disabled actions retain readable muted text. Confirmation dialogs for contextual actions use the existing modal shell with an editorial title, secondary description, a wrapping pair of informational status labels separated by an arrow, and a secondary explanatory paragraph. Use a terracotta primary confirmation alongside secondary Cancel, initially focus Cancel, and restore focus to the originating action on dismissal. If that action is no longer present, move focus to the section heading. Pending feedback remains visible and announced; dismissal and repeated confirmation are blocked while pending, and errors remain inside the dialog with retry available.

Timelines use a semantic list with neutral 24px circular markers (`size-6`), 16px icons, and a thin vertical structural line aligned to their center (`left-3`). Content is indented with `pl-10`; `pb-7` separates events. The connector starts below each marker and reaches the next; the final item has no trailing connector or bottom gap. Event headings use sans-serif `text-sm font-semibold`; full timestamps use secondary monospace `text-xs`. Dates align right when space permits; heading/date rows wrap with `gap-x-4 gap-y-1` rather than truncate. Content follows its header with `mt-2`. Note content alone uses `surface`, a structural border, `rounded-lg`, and `p-3`, preserving line breaks and wrapping long text. Do not enclose whole events in cards or add shadows. Transitions use two compact informational rectangular labels (`rounded-md px-3 py-1 text-xs`) separated by a neutral horizontal arrow. Share semantic background/text colors; labels wrap and have no marker, chevron, focus stop, or interactive styling. Provide a complete accessible transition description and hide the redundant visual pair from assistive technology. Loading and empty feedback use secondary text; errors use visible alert text and a focusable retry action within the section. Keep the established detail columns and mobile information-before-history composition.

Status triggers have a 44px minimum height (`min-h-11`) while retaining their existing padding and wrapping labels. Menus size to the available viewport space with an outer safety margin and an 8px trigger gap. Prefer the side that fits the content, opening above when necessary. Show all options when they fit; use internal scrolling only when constrained. Sticky, quiet directional text indicates more options above/below and updates with scrolling, independently of native scrollbar visibility. Preserve 44px option targets, inner padding for focus outlines, and scroll padding so keyboard-focused options remain visible beside continuity hints. Unavailable actions use readable muted surfaces/text and an appropriate cursor, with disabled semantics and activation blocked.

### Tables and indicators

The application table uses a full-width, shrinkable, max-width-constrained overflow region. Allow horizontal scrolling there only when intrinsic table content needs it; never make the whole page scroll sideways. Keep table semantics, named region, keyboard focus, headers, soft horizontal separators, and comfortable cell padding (`px-4`, `sm:px-6`, row padding around 12-16px).

The resume library places a quiet count immediately above its table, with whitespace separating the page header from the content. File rows pair a neutral document icon with a wrapping main-text name and secondary format/size metadata. Keep direct download and contextual actions together in a compact trailing column with 44px targets. Below `sm`, move the added date beneath the file metadata; keep actions available without widening the page. Row-level processing is announced beside the affected file.

Below `sm`, the date is shown under the company instead of in a separate column. Badges keep their labels on one line; titles/company content can wrap anywhere. Application indicators use two grid columns and four at `lg`, shrinkable cards, wrapping labels, and display numerals.

When an application has a job URL, its first table cell shows a hostname link below the company/date metadata. It follows the opportunity link treatment: external-link icon, muted text with action-colored hover, visible keyboard focus, and a localized accessible name announcing a new tab. The full URL is preserved in the destination with `target="_blank"` and `rel="noopener noreferrer"`. Long hostnames can wrap without adding a table column.

Record-title links to internal detail pages use `text-nexo-action` in their default state and retain the title's font weight. The application list implements this pattern with a `size-3.5` Chevron Right immediately after the title, inside the same link and inheriting its color. Hide the decorative SVG with `aria-hidden="true"`, underline only the title on link hover, and retain the standard keyboard focus outline. Keep the title in normal inline flow with `wrap-anywhere` so long content can wrap without widening the page. Guidance for new internal record-title links: reuse this treatment; external job links retain their distinct muted text, external-link icon, and new-tab behavior.

### Cards and empty views

Current application/opportunity cards use `rounded-xl`; dashboard cards and empty-state containers use `rounded-2xl`. Their surfaces are quiet, structural borders commonly use token opacity, and ordinary content cards have no heavy shadows. Opportunity card titles and outlines stay neutral on hover; hover feedback belongs to the separately named links and actions. Dashboard and empty-opportunity icons are neutral glyphs without additional bordered boxes.

Open and archived opportunity cards share a header with wrapping title, company, and URL on the left and compact record actions on the right. A `my-3 border-nexo-border/30` separator precedes a `text-xs` footer: the creation/archive date is on the left and the contextual textual button is on the right. Footer items wrap when space is limited, keeping the action right-aligned. “Register application” and “View reason” use `font-medium text-nexo-action`, an underline on hover, and the standard visible focus outline, with no fill or visible border. Long content may wrap without pushing the compact header actions outside the card.

Existing empty views use localized explanatory text, generous whitespace, and sometimes dashed outlines. Guidance for new cards/empty views: prefer `rounded-xl`, a single subtle outline, and only the icon or action that helps the user; do not multiply decorative containers. Do not redraw existing page composition during unrelated control work.

### Errors, loading, and success

Use explicit localized text for field/request errors, with `error` color and existing alert announcements. Field errors remain associated with their inputs. Preserve retry controls, pending labels, success announcements, and duplicate-submit protection. Avoid making an entire form unreadable through opacity.

Positive outcomes can use olive; ordinary success/information may remain neutral (the signup success message currently uses main text). Warnings require a real need for caution or action. Loading and empty states use readable secondary text and existing status semantics; color or animation alone must not convey meaning.

## 8. Focus and accessibility

An auxiliary resume section in the application information column uses a small sans-serif heading, secondary empty copy, and a compact content-width row for a document icon, wrapping main-text file name, direct download, and contextual actions. Use a quiet separator and spacing within the existing information surface rather than a separate card. Keep 44px action targets, shrinkable text, and no secondary file metadata. An empty section offers a textual association action with a small plus icon.

- Keyboard focus uses an opaque 2px `focus` outline with a 2px offset. Do not clip it with ancestors or substitute faint rings. The offset separates focus from filled actions.
- Preserve native keyboard behavior, menu/tab selection, labels, named icon controls, alerts/status announcements, and logical heading order. Decorative SVGs must not create redundant accessible names.
- Check normal, hover, pressed, focus, error, disabled, and overlay contexts. Visible error text is required even when an error border exists.
- Keep long content and actions available at 320px and at 200% zoom. Avoid fixed heights on text containers; action minimum heights can grow for wrapped labels.
- Honor `prefers-reduced-motion`. Auth content currently has a 420ms fade/10px entrance translation via `animate-enter`, and sidebar width has a 300ms transition; both have reduced-motion overrides. Guidance for new UI: prefer short, optional color transitions and avoid unnecessary movement.

## 9. Internationalization

Portuguese and English are supported through the existing i18n setup. Use translation keys rather than concatenated translated sentences. The language selector uses language autonyms and `PT`/`EN` identifiers; preserve accessible names and selection feedback.

Allow translated button/label text to expand without truncation or global overflow. Check optional markers, dialog descriptions containing long titles, validation messages, status badges, and narrow-screen action groups in both languages. Use locale-aware date presentation. Keep technical identifiers and source/documentation in English.

## 10. Implementation and verification conventions

- Keep Tailwind v4 CSS-first configuration and semantic Nexo tokens. Do not introduce another theme, remote fonts, dependencies, or a parallel styling system without a concrete need.
- Prefer default Tailwind sizes, spacing, radii, and breakpoints. Preserve approved exceptions such as the wordmark's 28px sidebar size. Explain any new arbitrary utility value in the handoff.
- Reuse suitable components; extract a shared primitive only for a current repeated responsibility. Similar classes alone do not require architectural changes. Keep each `className` utility string on one line.
- Consult this guide and inspect existing consumers before changing shared styles. Preserve approved navigation and badge treatments unless the task explicitly changes them.
- Validate visual-only edits with existing CLI tests, lint, TypeScript, build, encoding review, and `git diff --check`; do not add artificial class-name tests.
- Automated tests using jsdom do not prove layout, responsiveness, native focus behavior, or visual fidelity. Under `AGENTS.md`, visual inspection and manual flows belong exclusively to the user; agents must not open browsers, use DevTools/visual automation, or capture screenshots.
- Hand off a focused manual review covering 320/375/768px and desktop, both languages, zoom, keyboard focus, long content, and relevant normal/pending/disabled/error states. Keep this guide aligned with actual component behavior when a design decision changes.
