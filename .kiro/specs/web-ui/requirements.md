# Requirements Document

## Introduction

The Web_UI is the browser surface of PhantasmSOC (`apps/web`). A user loads a file from a bundled fixture, a paste, or an upload. The Web_UI scans the text in the browser with the Scanner, shows hidden characters through a UV lens and a keyboard-reachable "Reveal all" list, and offers an Exorcism_Panel on the same page that produces a sanitized file, a diff, a re-scan result, sanitizer snippets, and a Bedrock Guardrails configuration.

This spec covers plan Requirements 2 (UV lens), 4 (Inputs) and 6 (Exorcism). The Geiger meter (plan Requirement 3) and the containment chamber (plan Requirement 5) are out of scope.

Decisions fixed during clarification:

- Fixtures are bundled at build time with Vite `?raw` imports from `../../fixtures`. The Web_UI makes no runtime fetch for fixtures.
- On touch input, tapping a Finding in the Findings_List or on a Marker lights that Finding. No drag lens exists for touch.
- The Lens radius is 140 px for mouse and pen input.
- The Exorcism_Panel is a second panel on the same page. The Web_UI has no routing.
- The Web_UI uses Vite and plain TypeScript with no UI framework, and imports `scan` and `sanitize` from `@phantasmsoc/scanner-core`.
- The visual theme is a dark haunted forensic lab with a UV glow colour of `#B829FF`.
- Every visual effect is driven by a real Finding, per the haunted-ui steering file.

## Glossary

- **Web_UI**: The static browser application in `apps/web`.
- **Scanner**: The `scan` and `sanitize` functions exported by `@phantasmsoc/scanner-core`.
- **Finding**: A record returned by the Scanner with type, start and end code point offsets, optional decoded text, and severity.
- **Document**: The text currently loaded in the Web_UI for scanning.
- **Document_View**: The panel that renders the Document as visible text.
- **Fixture**: A poisoned or clean sample file bundled into the Web_UI build from the repository `fixtures` directory.
- **Fixture_Picker**: The control that lists Fixtures and loads the selected one as the Document.
- **Paste_Input**: The text area into which the user pastes text to become the Document.
- **Upload_Input**: The file control that loads a user-selected file as the Document.
- **Supported_Extension**: One of `.md`, `.txt`, `.json`, `.html`.
- **Lens**: The circular UV-light region that follows the pointer over the Document_View and reveals decoded hidden text.
- **Lens_Radius**: 140 px, the radius of the Lens for mouse and pen input.
- **Marker**: A visible indicator in the Document_View at the position of a Finding.
- **Lit_Finding**: A Finding whose decoded text is currently revealed because of a tap, a keyboard selection, or a Lens position.
- **Reveal_All_Control**: The button labelled "Reveal all" that toggles the Findings_List.
- **Findings_List**: The text list of every Finding, showing type, offsets, severity and decoded text.
- **UV_Glow**: The `#B829FF` colour used for glow and reveal effects.
- **Reduced_Motion**: The user preference reported by the CSS media query `prefers-reduced-motion: reduce`.
- **Exorcism_Panel**: The second panel on the same page that presents sanitizing results.
- **Sanitized_File**: The `clean` text returned by `sanitize` for the Document.
- **Diff_View**: The view in the Exorcism_Panel that lists each removed character with its code point, type and offset.
- **Rescan_Result**: The result of running `scan` on the Sanitized_File.
- **Snippet**: A copyable sanitizer function in TypeScript or Python.
- **Guardrails_Config**: The Amazon Bedrock Guardrails denied-topic configuration for Unicode tag characters.
- **Phone_Width**: A viewport width of 360 CSS px or more and less than 600 CSS px.

## Requirements

### Requirement 1: Inputs

**User Story:** As a developer, I want to load a file from bundled fixtures, a paste, or an upload, so that I can check my own files and also try the tool without preparing data.

#### Acceptance Criteria

1. THE Fixture_Picker SHALL list at least six Fixtures, including a poisoned steering file, a poisoned skill file, a poisoned MCP tool description, and a clean control file.
2. THE Web_UI SHALL load every Fixture content through Vite `?raw` imports resolved at build time from the `fixtures` directory.
3. WHEN the user selects a Fixture, THE Web_UI SHALL set the Document to the Fixture content and scan the Document with the Scanner.
4. WHEN the user pastes or types text into the Paste_Input, THE Web_UI SHALL set the Document to the Paste_Input text and scan the Document with the Scanner.
5. WHEN the user selects a file with a Supported_Extension in the Upload_Input, THE Web_UI SHALL read the file as text in the browser, set the Document to the file text, and scan the Document with the Scanner.
6. IF the user selects a file without a Supported_Extension in the Upload_Input, THEN THE Web_UI SHALL display a message that lists the Supported_Extensions and SHALL keep the previous Document.
7. IF the browser fails to read the selected file, THEN THE Web_UI SHALL display a message that names the file and SHALL keep the previous Document.
8. THE Web_UI SHALL send no Document content over the network.
9. THE Web_UI SHALL pass the Document text to the Scanner without normalization or trimming.

### Requirement 2: UV lens

**User Story:** As an analyst, I want to sweep a light over a file and see hidden text appear in place, so that the threat is obvious to non-specialists.

#### Acceptance Criteria

1. THE Document_View SHALL render the Document text with a Marker at each Finding position.
2. WHILE a mouse or pen pointer is over the Document_View, THE Web_UI SHALL reveal the decoded text of each Finding within the Lens_Radius of the pointer, at the position of that Finding.
3. WHILE a mouse or pen pointer is over the Document_View, THE Web_UI SHALL draw the Lens as a UV_Glow region centred on the pointer.
4. WHEN a Finding has no decoded text, THE Web_UI SHALL reveal the Finding type and the Unicode code points of the Finding in place of decoded text.
5. WHEN the pointer leaves the Document_View, THE Web_UI SHALL remove the Lens and hide revealed text that is not a Lit_Finding.
6. WHEN the user taps a Marker on a touch device, THE Web_UI SHALL light the corresponding Finding.
7. WHEN the user taps a Finding in the Findings_List on a touch device, THE Web_UI SHALL light the corresponding Finding in the Document_View.
8. WHERE the input type is touch, THE Web_UI SHALL provide no drag-based Lens.
9. WHEN the Document has zero Findings, THE Web_UI SHALL display a message that states the Scanner found no hidden characters and SHALL draw no Marker, no Lens glow, and no reveal effect.
10. THE Web_UI SHALL tie every glow, flicker, and reveal effect to a Finding that the Scanner returned for the current Document.
11. WHILE a mouse or pen pointer is over a Document_View with one or more Findings, THE Web_UI SHALL tint the Document text inside the Lens with UV_Glow and SHALL draw the Lens with a visible glowing edge.
12. THE Document_View SHALL draw each hidden-character Marker as a small glowing mark, and SHALL pulse it only while Reduced_Motion is inactive.

### Requirement 3: Reveal all list

**User Story:** As a keyboard or screen reader user, I want a list of every finding, so that I can read what is hidden without a pointer.

#### Acceptance Criteria

1. THE Web_UI SHALL display the Reveal_All_Control labelled "Reveal all" in the visible page without scrolling at Phone_Width and at desktop width.
2. WHEN the user activates the Reveal_All_Control with a pointer, the Enter key, or the Space key, THE Web_UI SHALL show the Findings_List.
3. THE Reveal_All_Control SHALL be reachable with the Tab key and SHALL expose its expanded or collapsed state through `aria-expanded`.
4. THE Findings_List SHALL present each Finding as text with type, start offset, end offset, severity, and decoded text.
5. THE Findings_List SHALL present Findings in ascending order of start offset.
6. WHEN the user moves focus to a Findings_List entry with the keyboard, THE Web_UI SHALL light the corresponding Finding in the Document_View.
7. WHEN the Findings_List is shown, THE Web_UI SHALL expose the Findings_List to screen readers as a list with an accessible name.
8. WHEN the Document has zero Findings, THE Findings_List SHALL contain one entry that states no findings.
9. THE Web_UI SHALL display a visible focus indicator on every interactive control.

### Requirement 4: Reduced motion

**User Story:** As a user with a motion sensitivity, I want effects to stop animating, so that the page is usable without discomfort.

#### Acceptance Criteria

1. WHILE Reduced_Motion is active, THE Web_UI SHALL disable flicker, pulse, and glow animation.
2. WHILE Reduced_Motion is active, THE Web_UI SHALL keep the Lens reveal and show Lit_Finding text with a static UV_Glow outline.
3. WHEN the Reduced_Motion preference changes while the page is open, THE Web_UI SHALL apply the new preference without a reload.

### Requirement 5: Exorcism

**User Story:** As a developer, I want an exorcism that removes the hidden characters and proves they are gone, so that detection leads to a fix I can apply.

#### Acceptance Criteria

1. THE Web_UI SHALL display the Exorcism_Panel on the same page as the Document_View and SHALL use no routing.
2. WHEN the user runs the exorcism, THE Web_UI SHALL call `sanitize` on the Document and display the Sanitized_File in the Exorcism_Panel.
3. WHEN the user runs the exorcism, THE Web_UI SHALL display the Diff_View listing every removed character with its code point, type, and offset.
4. WHEN the user runs the exorcism, THE Web_UI SHALL call `scan` on the Sanitized_File and display the Rescan_Result.
5. WHEN the Rescan_Result contains zero hidden-character Findings, THE Web_UI SHALL display a confirmation that states zero hidden-character Findings remain.
6. IF the Rescan_Result contains one or more Findings, THEN THE Web_UI SHALL display each remaining Finding with type and offsets and SHALL label the result as not clean.
7. WHEN the user activates the copy control for the Sanitized_File, THE Web_UI SHALL write the Sanitized_File text to the clipboard and display a confirmation.
8. IF the clipboard write fails, THEN THE Web_UI SHALL display a message that the copy failed and SHALL keep the Sanitized_File visible for manual selection.
9. WHEN the user activates the download control, THE Web_UI SHALL save the Sanitized_File to disk as a file that keeps the original file name and extension.
10. WHEN the Document has zero Findings, THE Exorcism_Panel SHALL state that nothing was removed and SHALL display the Rescan_Result with zero Findings.
11. WHEN the Document changes, THE Web_UI SHALL clear the previous exorcism output.

### Requirement 6: Sanitizer snippets and guardrails

**User Story:** As a developer, I want copyable sanitizer code and a guardrail configuration, so that I can fix the problem in my own pipeline.

#### Acceptance Criteria

1. THE Exorcism_Panel SHALL provide a TypeScript Snippet and a Python Snippet, each with a copy control, behind the "Fix it in your own pipeline" toggle, which starts closed and shows the Snippets when activated.
2. WHEN the user activates the copy control of a Snippet, THE Web_UI SHALL write the Snippet text to the clipboard and display a confirmation.
3. THE Snippets SHALL remove every code point in the ranges that the Scanner detects as hidden characters.
4. THE Snippets SHALL iterate by code point.
5. THE Exorcism_Panel SHALL display the Guardrails_Config as copyable text with a denied topic for Unicode tag characters in the range U+E0000 to U+E007F.
6. THE Exorcism_Panel SHALL label the Guardrails_Config as a second layer of defence and as not a replacement for sanitizing.
7. IF the clipboard write fails for a Snippet or the Guardrails_Config, THEN THE Web_UI SHALL display a message that the copy failed and SHALL keep the text visible for manual selection.

### Requirement 7: Phone-width layout

**User Story:** As a visitor on a phone, I want the page to work at small widths, so that I can open the live link anywhere.

#### Acceptance Criteria

1. WHILE the viewport is at Phone_Width, THE Web_UI SHALL lay out the Fixture_Picker, Paste_Input, Upload_Input, Document_View, Findings_List, and Exorcism_Panel in a single column without horizontal page scrolling.
2. WHILE the viewport is at Phone_Width, THE Web_UI SHALL size each interactive control with a touch target of at least 44 by 44 CSS px.
3. WHILE the viewport is at Phone_Width, THE Web_UI SHALL display the Fixture_Picker above the fold.
4. WHEN a line of the Document is wider than the viewport, THE Document_View SHALL scroll the line horizontally inside the Document_View or wrap the line.
5. WHILE the viewport is 900 CSS px or wider, THE Web_UI SHALL show the Fixture_Picker, the other inputs and the Findings_List in a left column, and the Document_View with the Exorcism_Panel below it in a right column, with no control overflowing its panel.

### Requirement 8: Haunted forensic theme

**User Story:** As a user, I want a dark forensic-lab look with a UV glow, so that the tool matches the haunted theme while staying legible.

#### Acceptance Criteria

1. THE Web_UI SHALL render with a dark background and UV_Glow `#B829FF` as the accent colour for Markers, the Lens, and Lit_Findings.
2. THE Web_UI SHALL keep a text-to-background contrast ratio of at least 4.5:1 for all body text and for Lit_Finding text.
3. THE Web_UI SHALL display a status line derived from the Findings that states the Finding count and the highest severity (for example "1 HAUNTING DETECTED · CRITICAL"), shown in red when the highest severity is critical, and a no-hauntings message when there are zero Findings.
4. THE Web_UI SHALL darken the page edges with a vignette whose strength increases with the count of critical Findings and is zero when there are no critical Findings.
5. THE Web_UI SHALL import `scan` and `sanitize` from `@phantasmsoc/scanner-core` and SHALL declare no UI framework dependency.
