# Nexo visual identity

Status: visual direction defined on 2026-11-23. Phase 1 foundations are implemented: semantic colors, font stacks, light color scheme, and dependent typography/contrast/focus adaptations. The navigation shell, application status badge mapping, and destructive confirmation hover are also implemented. Broader component and content-view migration remain pending. The appendix records the implementation before migration.

This document is the reference for future frontend work. It records both the existing implementation and the proposed identity. Every value and treatment in sections 1-10 is a target, not a claim about the current frontend. The implementation audit in the appendix describes the code at the time of this decision.

The user-supplied screenshot is an aesthetic reference: warm paper tones, editorial serif headings, quiet dividers, restrained cards, and generous whitespace. Its layout, dimensions, sample records, counts, and components are not functional requirements. Two explicit Nexo rules take precedence: both the `x` and the final `.` in `nexo.` use terracotta, and application counts do not appear in the sidebar.

## 1. Design philosophy

Nexo should feel like a personal notebook or an editorial publication: organized, warm, calm, understated, and personal. Use muted earth tones and clear reading order. Establish hierarchy through type size, weight, alignment, and spacing before adding color or containers.

- Let the cream page and beige navigation establish the identity; reserve terracotta for the wordmark, active navigation marker, primary actions, links, and keyboard focus.
- Keep everyday data and controls quiet. An opportunity title is content, not an invitation to decorate its entire card.
- Use surface changes and thin separators to group related information. Do not place every label or icon inside another bordered box.
- Preserve existing routes, operations, status meanings, localization, and interaction contracts. A visual migration must not invent dashboard data or features from the reference.
- Choose simple native font stacks and the existing Tailwind architecture. No new font, icon, or component dependency is required by this direction.

## 2. Color palette and semantic tokens

### Proposed palette

Keep colors in the existing CSS-first Tailwind `@theme` in `apps/web/src/index.css` when implementation is authorized. Use semantic utilities such as `bg-nexo-bg`, not hex values in JSX. Do not add a separate Tailwind configuration or a parallel palette system.

| Proposed CSS token | Reference value | Usage |
| --- | --- | --- |
| `--color-nexo-bg` | `#F7F3EA` | Main cream page background, including authentication and fallback routes. |
| `--color-nexo-sidebar` | `#EBE3D5` | Desktop sidebar and mobile navigation panel. |
| `--color-nexo-surface` | `#FCF9F2` | Quiet cards, tables, inputs, menus, and dialogs. Slightly lighter than the page. |
| `--color-nexo-surface-muted` | `#F0EADF` | Neutral badges, subtle hover backgrounds, disabled controls, and secondary content groups. |
| `--color-nexo-text` | `#1F1B16` | Main text, ordinary icons, active navigation labels. |
| `--color-nexo-muted` | `#6D6256` | Secondary text, metadata, table headings, inactive navigation, and placeholders. Keep at full opacity for readable text. |
| `--color-nexo-inactive` | `#797266` | Lighter text for rejected, withdrawn, and no-response badges on `nexo-surface`. Use at full opacity; this is informational text, not a disabled control. |
| `--color-nexo-accent` | `#D4553A` | Brand terracotta: wordmark `x` and `.`, active navigation bar, sparse non-text markers. |
| `--color-nexo-action` | `#AD402B` | Accessible darker terracotta for primary button fills and small actionable text. |
| `--color-nexo-action-hover` | `#963624` | Hover on primary actions. Links may use this plus an underline. |
| `--color-nexo-action-active` | `#7E2D1F` | Pressed primary actions. |
| `--color-nexo-on-action` | `#FCF9F2` | Text and icons on solid primary and destructive buttons; semantically separate from page backgrounds. |
| `--color-nexo-border` | `#DED5C6` | Decorative card outlines, table separators, and structural dividers. Not the sole boundary of a control. |
| `--color-nexo-border-control` | `#8A7A68` | Input boundaries and control outlines where required to identify the control. |
| `--color-nexo-border-hover` | `#6E5D4D` | Hover on control boundaries; do not accent every card on hover. |
| `--color-nexo-focus` | `#AD402B` | Fully opaque keyboard focus outline on light surfaces. |
| `--color-nexo-success` | `#4A6B2F` | Matte olive for offers, hiring, and successful operations. |
| `--color-nexo-success-soft` | `#E8EDDD` | Subtle positive badge/message background. |
| `--color-nexo-error` | `#A83232` | Validation failures, failed operations, and destructive actions. Distinct from brand terracotta. |
| `--color-nexo-error-hover` | `#8E2929` | Darker red fill for enabled destructive confirmation hover; use `on-action` foreground. |
| `--color-nexo-error-soft` | `#F7E7E3` | Error message background when a container helps comprehension. |
| `--color-nexo-warning` | `#7A551C` | Warnings requiring attention, not ordinary waiting or inactivity. |
| `--color-nexo-warning-soft` | `#F4EBD7` | Warning message background. |
| `--color-nexo-overlay` | `rgb(31 27 22 / 40%)` | Warm modal backdrop; no decorative blur by default. |

`on-action` shares a value with `surface`, and `focus` shares a value with `action`; these roles remain separate so a future background change cannot silently change button text or focus. Avoid introducing more variants until a real component requires them. Use explicit soft backgrounds rather than many locally chosen opacity combinations.

### Contrast decisions

These ratios were calculated from the proposed opaque sRGB values using relative luminance; they are not measurements of rendered pages.

| Foreground / background | Approximate contrast |
| --- | --- |
| Main text / page | 15.46:1 |
| Secondary text / page | 5.37:1 |
| Secondary text / sidebar | 4.67:1 |
| Secondary text / surface | 5.65:1 |
| Secondary text / muted surface | 4.97:1 |
| Inactive badge text / surface | 4.53:1 |
| Action / page; action / sidebar | 5.35:1; 4.65:1 |
| On-action / primary fill | 5.63:1 |
| On-action / hover fill; on-action / pressed fill | 6.96:1; 8.63:1 |
| On-action / destructive hover fill | 7.99:1 |
| Success / success-soft | 5.12:1 |
| Error / error-soft | 5.52:1 |
| Warning / warning-soft | 5.63:1 |
| Control border / surface; control border / sidebar | 3.94:1; 3.25:1 |

Brand terracotta has only 3.68:1 against the page and 3.19:1 against the sidebar. Use the darker `action` for small links and button fills; do not assume brand color is accessible for every text size. The wordmark is brand artwork, not a model for body text. The structural border has only about 1.38:1 against the surface; it is intentionally decorative, so controls use `border-control` when their boundary conveys necessary information.

Target at least 4.5:1 for normal text, 3:1 for large text, and 3:1 for essential control boundaries and state indicators against adjacent colors. Recalculate actual color pairs after changing opacity, backgrounds, or states. A subtle appearance does not justify unreadable text or invisible focus.

### Migration of existing tokens

Retain `bg`, `surface`, `text`, `muted`, `accent`, `border`, `border-hover`, `error`, `success`, and `warning` names because their meanings remain useful, but replace their values and review every use. Add the roles above where the existing palette conflates responsibilities.

- Replace action uses of `nexo-accent` with `nexo-action`; retain `nexo-accent` for brand marks. Migrate `nexo-accent-hover` and `nexo-accent-active` consumers to `nexo-action-hover` and `nexo-action-active`, then remove the old tokens.
- Replace foreground uses of `text-nexo-bg` on solid buttons with `text-nexo-on-action`, including spinners and icons. Page background is no longer a suitable semantic foreground.
- Consolidate `nexo-positive` into `nexo-success` for offer and hiring presentation; remove `positive` after its consumers migrate. Labels distinguish an offer from a hire without requiring two greens.
- Replace decorative border opacity recipes with `nexo-border`; use `nexo-border-control` for necessary control boundaries. Review existing `/5`, `/10`, `/13`, `/30`, and similar recipes rather than carrying their dark-theme values forward.
- Retire `--shadow-nexo-button` and its hover usage. Ordinary buttons and cards need no shadow.
- Change the root `color-scheme` from `dark` to `light` during the migration so native controls match the intended identity. A dark theme is outside this phase; do not keep navy as the default identity.

## 3. Typography

Use three system font stacks, with no remote font requirement:

| Token | Proposed stack | Role |
| --- | --- | --- |
| `--font-display` | `Georgia, 'Times New Roman', serif` | Wordmark, page titles, editorial section headings, large summary numbers. Georgia provides familiar editorial contrast without a font download. |
| `--font-sans` | `Arial, Helvetica, sans-serif` | Interface text, navigation, tables, forms, buttons, labels, and record titles. Simple letterforms keep dense content readable. |
| `--font-mono` | `'Courier New', Courier, monospace` | Compact dates, identifiers, and technical values where alignment or recognition helps. Keep surrounding sentences in sans-serif. |

System font availability varies; validate line wrapping on the user's supported systems. Remove the Inter/Manrope Google Fonts links from `apps/web/index.html` only when the font migration is implemented.

| Role | Target Tailwind scale and treatment |
| --- | --- |
| Page heading | `font-display text-3xl sm:text-4xl font-normal leading-tight tracking-normal` (30/36px). |
| Editorial section or dialog heading | `font-display text-xl sm:text-2xl font-normal leading-tight` (20/24px). |
| Primary summary number | `font-display text-3xl sm:text-4xl font-normal leading-none tabular-nums`. Use `text-5xl` only for an actual primary metric with enough space. |
| Body and table content | `font-sans text-sm leading-relaxed` (14px); use `text-base` for longer reading or inputs when device usability requires it. |
| Record title | `font-sans text-base font-semibold leading-snug`. It remains interface content even when marked up as a heading. |
| Menu, button, and form label | `font-sans text-sm font-medium`; use `font-semibold` for primary actions and selected navigation. |
| Metadata, table heading, badge | `text-xs leading-normal` (12px), normal or medium weight. Essential instructions may need `text-sm`. |
| Compact standalone date/identifier | `font-mono text-xs leading-normal tabular-nums`; allow wrapping or a dedicated scroll area for long technical values. |

Use 400 for serif headings and ordinary copy, 500 for controls, and 600 for emphasis. Avoid 800-weight branding and tightly negative tracking. Prefer the default scale over the existing bespoke 28px/34px sizes and letter spacing. Do not automatically give all `h1`-`h6` elements serif styling: semantic heading levels and visual roles are separate. Keep summary labels and opportunity titles in sans-serif.

## 4. Logo and brand treatment

- The visible wordmark is exactly `nexo.` in lowercase, using the display serif at normal weight and normal tracking.
- `ne` and `o` use `nexo-text`; `x` and the final `.` both use `nexo-accent` at the same opacity. Never accent only the dot.
- Reuse the existing `Wordmark` component. Use `text-3xl` in the full sidebar and authentication screens, and `text-2xl` in the compact header/sidebar, subject to available space.
- Keep it on a light neutral surface, without an enclosing badge, gradient, shadow, or decorative icon. Preserve one accessible name for the complete wordmark.
- The current component already separates `x` and `.` correctly; the future change concerns its font, color values, weight, and tracking.

## 5. Layout and navigation

Retain the existing app shell and reading order. The screenshot does not require a fixed-size canvas, outer black frame, rounded application viewport, or a narrower sidebar.

- Use `nexo-bg` for the page and `nexo-sidebar` for navigation. A subtle single divider is sufficient; avoid a floating sidebar card.
- For an active navigation item, use a `border-l-2` terracotta marker and stronger main text. Keep the background transparent; avoid a large colored fill or active-item shadow. Reserve the same marker space on inactive items to prevent shifting.
- Preserve the active marker in collapsed navigation, accessible link names, `aria-current`, visible keyboard focus, collapse persistence, language selection, and sign-out feedback.
- Separate the language selector and sign-out footer from the main navigation with a short, subtle horizontal rule. Show the selected language abbreviation (`PT` or `EN`) beside the language name; keep it visible next to the icon when the sidebar is collapsed.
- Do not add application counts to sidebar links. Existing opportunity tab counts and in-page application summaries remain valid product information.
- Keep the existing `md` (48rem) desktop navigation boundary and modal mobile menu; use the same warm sidebar surface in the mobile panel. The CSS breakpoint and `matchMedia` boundary must stay aligned.
- Retain `w-60` expanded / `w-20` collapsed sidebar widths, the `w-72` mobile panel constrained by the viewport, and `max-w-5xl` main content unless real content reveals a layout problem.

Use Tailwind defaults for spacing: `gap-2` for related inline controls, `gap-3`/`gap-4` for form fields and repeated rows, `gap-4`/`gap-6` between cards, and `mb-8`/`mb-10` between sections. Start with `p-4 sm:p-6` for content surfaces. Use matching `px-4 sm:px-8` gutters for the mobile header and main content; retain `md:px-10 lg:px-12 xl:px-16` for the desktop content.

## 6. Component guidelines

| Component | Proposed treatment |
| --- | --- |
| Cards and summaries | `nexo-surface`, one thin `nexo-border`, `rounded-xl`, no shadow. Lead with labels and serif numbers rather than colored dots and decorative icon boxes. Preserve real metrics and current data availability. |
| Opportunity cards | Same quiet surface. Sans-serif title, readable secondary company/date, grouped actions. Avoid making the whole card or title terracotta on hover when the card itself is not a link. |
| Tables | Surface background, subtle horizontal separators, no heavy grid or zebra colors by default. Sans-serif headers in muted text; `px-4 py-3 sm:px-6 sm:py-4` is the row spacing baseline. Keep content alignment and semantic table markup. |
| Badges | `rounded-full`, `px-2.5 py-1 text-xs font-medium`. Default to muted text on `surface-muted`, with no extra outline unless useful. Reserve success/error/warning colors for their meaning. |
| Primary buttons | Darker terracotta `action` fill, `on-action` foreground, `rounded-lg`, `h-11` baseline, no shadow or movement on press. Use the documented hover/active fills. |
| Secondary buttons | Surface or transparent background, main text, `rounded-lg`, and a control border when needed for recognition. Use a quiet neutral hover. |
| Destructive buttons | Error fill with `on-action` foreground for explicit confirmation; use `error-hover` for enabled hover. Error text for secondary destructive actions. Retain explicit action labels and confirmation flows. A subtle error-soft hover is appropriate for text/icon actions; keep solid error buttons opaque, without hover underline or opacity reduction. |
| Inputs and textareas | Surface fill, `border-control`, `rounded-lg`, readable text and placeholder. Use `h-11` as a baseline, with padding for multiline content. Keep visible labels and error descriptions; the auth form may retain a larger height if needed. |
| Dialogs | Surface fill, `rounded-xl`, one border, `p-6`, existing viewport constraints and scrolling, warm overlay. Use at most `shadow-sm` when it helps separate a floating layer; no large shadow or backdrop blur by default. |
| Language menu | Same surface and compact control typography. Neutral selected background with an explicit selected state. Use a small shadow only if necessary to separate the overlay. |
| Empty/loading/error states | Brief, readable messages and the relevant existing action. Favor whitespace over large dashed boxes and decorated icons. Error meaning must remain explicit. |

Use `rounded-lg` (8px) for controls and `rounded-xl` (12px) for content surfaces; reserve `rounded-full` for badges and meaningful circular controls. These are defaults, not a requirement to alter every shape. Native dialogs and current accessibility behavior remain the starting point.

Keep existing SVG icons; no replacement library is needed. The navigation/dashboard 24-unit icons already use thin 1.65-unit strokes. Reuse that stroke for comparable icons, with `size-4`/`size-5` and neutral colors. Keep decorative icons hidden from assistive technology and meaningful icon buttons named. Add an icon only when it helps recognition, not to fill space.

Use short color transitions (`duration-150`) where helpful and honor reduced motion. Remove routine entrance translations, button press translations, and width animations if they add distraction; retain immediate feedback and functional loading indication. No paper textures or other simulated stationery decoration is required.

## 7. Status and feedback presentation

The following mapping changes presentation only. Preserve enum values, translations, summary calculations, and the existing grouping in `Applications`.

| Existing application status | Proposed badge | Existing summary group (unchanged) |
| --- | --- | --- |
| `AWAITING_RESPONSE` | Neutral: muted text / muted surface. | Open |
| `IN_PROGRESS` | Neutral, optionally stronger main text; the label communicates progress. | Open |
| `OFFER_RECEIVED` | Olive text / success-soft. | Offers |
| `HIRED` | Olive text / success-soft, with a small decorative check beside the label. | Closed |
| `REJECTED` | Inactive appearance: no fill, `nexo-border/60` outline, `nexo-inactive` text at full opacity, normal weight; rejection is a domain outcome, not an application failure. | Closed |
| `WITHDRAWN` | Same subdued outline treatment. | Closed |
| `NO_RESPONSE` | Same subdued outline treatment; do not imply an actionable warning without a product requirement. | Closed |

A hire is both positive and closed; do not mute it simply because it belongs to the closed summary. Keep closed and archived records fully readable. Reduce emphasis through type weight and surface treatment, not whole-row opacity.

The inactive badge appearance follows the supplied visual reference's lighter text and faint contour. Use `nexo-inactive` on the table's `nexo-surface` background, where it retains 4.53:1 contrast; do not assume it meets normal-text contrast on darker neutral surfaces. These badges remain informational labels, with no disabled semantics or whole-badge opacity.

- Use olive for confirmed success and positive outcomes. Plain informational messages can remain neutral.
- Use error red plus explicit text for invalid fields, failed requests, and failed destructive actions. Preserve `aria-invalid`, described errors, and existing alert announcements. Do not make all copy muted while leaving error meaning to a thin border alone.
- Use warning colors only when the user needs caution or action. Normal pending, empty, and inactive states are not warnings.
- Preserve retries, pending/disabled behavior, duplicate-submit prevention, and success announcements. Disabled controls use neutral surfaces and clear disabled semantics; avoid applying opacity to entire forms or readable messages.
- Do not communicate status through color alone. Keep the localized status label and relevant text; use an icon only if it adds meaning.

## 8. Responsive design and accessibility

- Maintain usable content at 320px and wider. Use the existing Tailwind `sm`/`md`/`lg`/`xl` breakpoints rather than inventing device-specific cutoffs.
- Fit the available document width rather than enforcing a pixel minimum on `body`: a classic vertical scrollbar can leave less than 320px of content space in a nominal 320px viewport. Do not mask global width problems with horizontal clipping. Keep flexible descendants shrinkable, allow summary labels to wrap, and constrain table overflow to its own full-width region. Manually review 320px, 375px, 768px, and desktop widths, including classic scrollbars and both sidebar states.
- Preserve the application table's mobile date relocation under the company, horizontal overflow region, and accessible region name. Do not hide information to achieve a quieter visual appearance.
- Allow long titles, company names, URLs, status labels, and translated text to wrap appropriately. Keep compact actions reachable, dialogs within the viewport, and scrolling local to a table when necessary.
- Use a fully opaque 2px `nexo-focus` outline with a 2px offset on interactive elements, for example `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus`. The light offset separates it from filled primary/error controls. Ensure ancestors do not clip it. Do not rely on the existing low-opacity rings alone.
- Preserve keyboard navigation, focus containment/restoration in dialogs, Escape handling, menu/tab semantics, labels, heading structure, and live feedback. Validate actual current behavior before modifying interaction code.
- Aim for 44px touch targets (`h-11`/`size-11`) on primary controls. Keep at least 24px targets or sufficient spacing for compact actions; enlarge crowded icon actions on small screens rather than shrinking icons further.
- Support text enlargement and 200% zoom without loss of content or actions. Use rem-based default scales, avoid fixed text container heights, and keep underlines for inline links so they remain recognizable without color alone.
- Validate contrast for all normal, hover, active, focus, error, disabled, and overlay contexts. Support reduced motion; animations must not be necessary to understand feedback.

Visual inspection, responsive checks, and manual flow validation belong to the user under `AGENTS.md`. Agents must not launch browsers, use DevTools/browser automation, or capture screenshots for validation. Provide the user a focused checklist after implementation instead.

## 9. Anti-patterns

- Predominantly blue interfaces or navy dark mode as the default identity.
- Decorative gradients, paper textures, heavy shadows, or heavily elevated cards.
- Terracotta applied to every icon, border, heading, hover state, and badge.
- Multicolored badge systems that treat each enum as a new palette entry.
- Low-contrast placeholders, nearly invisible control borders, and faint focus rings justified as minimalism.
- Generic extra-bold sans-serif page headings, tightly tracked wordmarks, or serif fonts on every control.
- Large filled active navigation blocks, application counters in the sidebar, and unrelated decorative icon containers.
- Treating rejected/withdrawn records as system errors, or all closed outcomes as negative.
- Copying screenshot sample counts, table records, dimensions, or component architecture into product requirements.
- Scattering hex colors or arbitrary sizes through components, creating a second styling system, or abstracting every repeated class into a new component.

## 10. Guidelines for future UI development

Read this document before creating or changing interfaces, visual components, styles, or tokens. Use the existing React/TypeScript structure, Tailwind utilities, localization, and suitable shared components. Introduce a shared primitive only for a current repeated responsibility; repeated styling does not justify a broad component rewrite.

Implement the migration in reviewable steps:

1. **Foundations:** update `src/index.css` theme values, add the documented semantic roles and font stacks, set light color scheme, and revise heading defaults. Update `index.html` font loading. Migrate coupled button foregrounds and focus treatments with the palette so they remain readable. Remove retired tokens only after their consumers migrate.
2. **Brand and shell:** update `Wordmark`, `AppLayout`, `AppNavigation`, and `LanguageSelector`. Apply the beige sidebar and terracotta active bar, preserving collapse, mobile navigation, locale switching, and sign-out behavior. Keep sidebar application counts absent.
3. **Controls and overlays:** align `AuthField`, login/signup controls, opportunity form controls, and all four opportunity dialogs. Normalize button, input, error, disabled, focus, and overlay treatments without changing operations.
4. **Content views:** update dashboard summaries, opportunity cards/tabs/empty states, and the applications summaries/table/status mapping. Include the resumes placeholder and not-found view in `App.tsx`. Keep dashboard placeholder dashes until real data exists; the reference does not authorize filling them.
5. **Verification and cleanup:** check all token consumers and remove obsolete action/positive/shadow tokens and unused remote font links. Run existing frontend tests, lint, TypeScript checks, and build through actual package scripts. Broaden checks if shared or API code is affected. Use RED/GREEN for behavioral changes; purely visual work needs appropriate validation rather than artificial tests.

For the later user review, provide a checklist covering authentication and validation errors; expanded/collapsed desktop navigation; the mobile menu; language switching in Portuguese and English; cards, tables and every application status; opportunity creation/edit/archive/delete/reopen dialogs; empty/loading/failure/success states; keyboard focus; long content; 320px layouts; and 200% zoom. Automated checks cannot establish visual fidelity.

Document intentional exceptions here when they affect the identity. Prefer default Tailwind sizes and spacing; any new arbitrary value needs a concrete visual or technical reason in the handoff. The palette hex values are semantic brand decisions, not arbitrary Tailwind sizing utilities. This documentation phase adds no CSS utilities or implementation values to the frontend.

## Appendix: current implementation audit

### Source and scope

The audit is based on repository code, not a browser inspection. Reviewed sources: `apps/web/src/index.css`, `apps/web/index.html`, `apps/web/vite.config.ts`, workspace/root package scripts, `src/App.tsx`, `src/components/*`, `src/layouts/*`, dashboard and its icons, applications, opportunities, opportunity cards and all four dialogs, and login/signup visual markup. There is no separate Tailwind configuration file in the repository; Tailwind v4 is configured through `@tailwindcss/vite` and the CSS-first `@theme static` block.

### Implemented color tokens (before migration)

All tokens below use the `--color-nexo-` prefix and are declared in `src/index.css`. These are current values, not the proposed palette.

| Existing suffix | Current value | Current consumers and meaning | Proposed direction |
| --- | --- | --- | --- |
| `bg` | `#1D2A3B` | Root, shell/sidebar, auth and fallback backgrounds; form fills; button foregrounds and loading spinners. | Cream page; split sidebar, input surface, and on-action responsibilities. |
| `surface` | `#283A52` | Cards, application table, active navigation, dialogs, language menu, auth inputs. | Light paper surface; active navigation no longer needs a filled surface. |
| `text` | `#CFE1FF` | Main content, titles, active labels, some focus outlines. | Warm near-black; dedicated focus role. |
| `muted` | `#AFC4DD` | Secondary copy, inactive links/icons, dates, placeholders, neutral badges. | Warm brown-gray with readable contrast; avoid inherited transparency. |
| `accent` | `#8FB5F0` | Wordmark `x` and `.`, buttons, links, active icons/tab underline, focus, in-progress badge, open summary marker. | Brand terracotta; separate actions/focus; neutral progress badge. |
| `border` | `#405672` | Borders and separators throughout, usually with locally selected opacity. | Soft warm divider; separate necessary control boundaries. |
| `error` | `#FFAAA8` | Field/request errors, delete action, rejected and withdrawn badges. | Error red for actual failures/destruction; neutral domain outcomes. |
| `positive` | `#9CCDC3` | Offer badge and offers summary marker in applications. | Consolidate into olive success. |
| `success` | `#86E0AC` | Hired badge in applications. | Matte olive. |
| `warning` | `#F3BD87` | No-response badge in applications. | Brown warning only for actionable caution; neutral no-response outcome. |
| `border-hover` | `#57708F` | Auth input hover boundary. | Warm stronger control boundary. |
| `accent-hover` | `#A2C2F3` | Primary button hover, dashboard link hover. | Replace with action-hover. |
| `accent-active` | `#82A9E5` | Pressed primary buttons. | Replace with action-active. |

### Implemented typography, shape, spacing, and motion

- Fonts: `--font-sans: 'Inter', sans-serif` and `--font-display: 'Manrope', sans-serif`. `index.html` loads Inter 400/500/600/700 and Manrope 600/700/800 from Google Fonts. All heading levels default to display; some summary labels and opportunity titles explicitly override it to sans. No dedicated monospace role is currently used for dates or identifiers.
- Scale: metadata/badges use `text-xs` (12px), most UI uses `text-sm` (14px), record titles use `text-base` (16px), and headings use `text-lg` through `text-3xl` (18-30px). Dashboard numbers reach `text-4xl`/`text-5xl` (36/48px). Medium/semibold UI weights and bold headings are common. The wordmark is extra-bold with `tracking-[-0.056em]` and a 28px sidebar variant; auth titles use 34px at `sm`, `leading-[1.18]`, and `tracking-[-0.037em]`.
- Shape: `rounded-lg` on auth controls; `rounded-xl` on navigation, opportunity inputs/cards, and application cards/table; `rounded-2xl` on dashboard cards, dialogs, and empty states; full rounding on badges. The current radii vary by feature rather than by shared control role.
- Borders: generally 1px, with many local `/20` through `/80` color opacities; dashed empty-state borders; badge borders and nested icon boxes. Opportunity card hover changes its border and title to accent even though the whole card is not clickable.
- Shadows: `--shadow-nexo-button: 0 7px 20px rgb(8 16 28 / 16%)` appears on auth button hover; navigation/actions use small shadows, collapse uses `shadow-md`, the language menu uses `shadow-xl`, and mobile navigation/dialogs use `shadow-2xl`. Backdrops hardcode `bg-black/60` and blur. No decorative gradients were found in the inspected frontend styling.
- Spacing/layout: generally Tailwind defaults, including half-steps such as `gap-3.5` and `px-4.5` (not arbitrary values). Form controls vary from `h-10`/`h-11` to auth `h-13`. Page gutters expand from `px-5` to `xl:px-16`; sections use roughly 24-48px separation. Main content is `max-w-5xl`, desktop sidebar 240/80px, mobile panel 288px, auth `max-w-sm`, and dialogs `max-w-lg` with viewport constraints.
- Motion: `--animate-enter: enter 420ms cubic-bezier(0.22, 1, 0.36, 1) both` fades/translates auth content by 10px. Buttons translate 1px when pressed; sidebar width transitions over 300ms; many controls use 150ms color transitions. Reduced-motion utilities are already used in many places.
- Base: root sets `color-scheme: dark`; body has a 320px minimum width and `100svh` minimum height. Replacing colors alone would leave dark native controls and mismatched interaction treatments.

### Duplication, inconsistencies, and affected components

- Primary/secondary button, focus, and pending styles are repeated across auth, the opportunities header/empty state, and dialogs. Create/edit dialogs repeat field and frame styles; archive/delete repeat the frame and footer. Normalize visual contracts first; extract a shared primitive only if it reduces a concrete repeated responsibility.
- Auth inputs and opportunity inputs differ in height, radius, surface, hover, and error-focus treatment. Focus alternates between accent outlines, low-opacity accent rings (`/11`, `/13`), and main-text outlines at `/30` or `/40`. These require review when moving to light surfaces; no rendered accessibility compliance is asserted by this audit.
- Applications currently use six color treatments for seven statuses and colored summary markers. The new mapping reduces color while preserving labels and groups. Dashboard summaries still display placeholder dashes, whereas applications fetch real records and calculate their own counts.
- Brand colors are centralized; no additional hex palette was found in the inspected JSX. Hardcoded styling includes black backdrops, auth/wordmark arbitrary type values, SVG stroke widths (mostly 1.65, with 1.7/1.8/2.2 variations), keyframe distances/timing, and per-feature opacity recipes. Values serving actual icon geometry or behavior need not be removed solely for uniformity.
- Existing strengths to preserve: semantic color names, reusable wordmark/auth field/language selector, inline SVGs, named icon actions, localized status labels and dates, native dialogs, mobile navigation, table overflow/date adaptation, and many keyboard/reduced-motion treatments. The wordmark already accents both required characters, and sidebar application counters are already absent.
- Affected frontend areas: `index.css` and font links in `index.html`; `Wordmark`, `AuthField`, `LanguageSelector`; `AppLayout`, `AppNavigation`, navigation/dashboard icons where needed; login/signup; dashboard; opportunities, `OpportunityCard`, create/edit/archive/delete dialogs; applications summaries/table/badges; and the resumes placeholder/not-found view in `App.tsx`. API modules, API contracts, and business operations do not need changes for this visual direction.

The initial documentation phase changed only this document and its reference in `AGENTS.md`; it did not apply visual changes. This appendix remains a record of that pre-migration baseline. See the status at the top of this document for migration progress.
