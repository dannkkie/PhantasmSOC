# PhantasmSOC spec and winning plan (Kiroween 2026)

Dec 3, 2026 · @Edmund

## Where things stand

Submissions close on 4 December 2026 at 2:00 PM Pacific, which is 22:00 UTC: about 23 hours after this doc was written. No extensions are granted. Everything below is sorted so that the parts that score points ship first.

**Pick your lane by what already exists.**

| If you have | Do this |
| --- | --- |
| A working scanner and UI | Spend the time on the containment run, the Kiro guard hook, the video and the write-up |
| The scanner only | Build the lens and exorcism screens, skip the meter, then video and write-up |
| Nothing yet | Build the scanner, lens, exorcism and guard hook only. Cut the meter and the live containment run |

**Time budget for the last day.** Keep at least five hours at the end for the video, the Devpost text, the Kiro write-up and checking the repo. An unpolished video of a working tool scores better than no video of a perfect one: the video is a full 20% of the score and also decides Best Demo.

**Already closed.** The Kiro credit request deadline passed on 1 December. Build with whatever credits or plan you have.

## What wins

Nothing guarantees a prize, but the rules say exactly how points are given: a pass/fail gate, then five criteria worth 10 points each. Most entries lose points in the same places, so those are where to spend effort.

**Stage one (pass/fail).** The project must fit the Costume Contest theme and make real use of Kiro. Insufficient Kiro use can disqualify an entry outright.

| Criterion (20% each) | What judges ask | What scores it in PhantasmSOC |
| --- | --- | --- |
| Potential Impact | Real problem, real audience; would someone use it? | Agent-trusted files (steering, skills, powers, MCP configs) can carry invisible instructions that human review misses. Show the tool catching one in your own `.kiro/` folder. Ship a CLI someone can run today |
| Technological Implementation | How thoroughly and skilfully is Kiro used? | Specs, file-matched steering, three hooks, property-based tests, your own MCP server that Kiro calls, a custom agent, a power. Put concrete evidence of each in the write-up |
| Design | A complete, polished product, not a proof of concept | Every spooky element is driven by a real finding: the lens reveals real decoded text, the wards light on real tool calls. A reduced-motion mode and a keyboard-reachable findings list |
| Innovation | Novel concept, or unusual combination | Scanners exist; the new part is the loop of reveal, contain, exorcise and guard, aimed at the files coding agents trust. Say that plainly; do not claim to be first to detect tag characters |
| Presentation | Video shows it working end to end; clear who it is for | Open on a file that looks clean, reveal the hidden line within 15 seconds, show the agent obeying it, then the fix and the guard. Under three minutes |

**Five things that separate winners from the rest.**

1. **Eat your own cooking.** Make the guard hook protect your own repo's `.kiro/` folder and show it blocking a poisoned steering file in the video. It proves impact and Kiro depth in one shot.
2. **Nothing faked.** The rules require the project to work as the video shows. Anything recorded is labelled "Recorded" on screen. Judges forgive a small scope; they penalise a staged demo.
3. **One property-based test that caught a real bug.** Run the round-trip and idempotence properties early. The surrogate-pair case from the AWS blog is a likely catch. Name it in the write-up.
4. **A specific write-up.** Answer every question the rules list (IDE vs CLI, custom agents, hooks, specs vs vibe coding, steering, MCP, PBT, powers) with a concrete example each. Most entries answer in generalities.
5. **A link that works for a stranger.** No login, no API key, loads on a phone, the demo button visible above the fold.

**Bonus prizes to enter at the same time.** Best Demo is automatic for the top 10% overall. The blog prize (100 awarded) needs a public post that says it is part of Kiroween 2026, published before the deadline. Social Blitz needs a post that starts with #KiroweenHackathon26. Tick Best Ghost of Kiroween Past only if you registered in 2025.

## Scope

PhantasmSOC finds invisible instructions hidden in the files AI coding agents trust, shows what an agent does when it reads them, and produces a clean file. Pitch it as a guard for Kiro users' own workspaces, not as criticism of Kiro.

**Stack.** TypeScript managed with bun. One pure scanner package shared by the web app, CLI and MCP server. A static Vite web app with one small server route for the containment run. No React or WebGL needed.

| In | Out |
| --- | --- |
| Unicode tag characters, zero-width characters, bidirectional controls, variation-selector smuggling, mixed-script lookalikes | Detecting visible, plain-language prompt injection |
| Paste, file upload (.md, .txt, .json, .html) and bundled fixtures | PDF and DOCX parsing |
| UV lens, exorcism, Kiro guard hook, CLI, MCP server | Token perplexity, glass-fracture shaders |
| Geiger meter and live containment run, if time allows | A hosted scanning service or user accounts |

## Requirements

Requirements 1, 2, 4, 6, 7 and 8 must ship. Requirements 3 and 5 can be cut without breaking the demo.

**Requirement 1: Scanner (must ship).** As a developer, I want hidden characters found and decoded, so that I can read what my agent reads.

1. WHEN text is scanned THE SYSTEM SHALL iterate by code point and detect characters in U+E0000 to U+E007F, U+200B to U+200D, U+2060, U+FEFF, U+202A to U+202E, U+2066 to U+2069, U+FE00 to U+FE0F and U+E0100 to U+E01EF.
2. WHEN a run of tag characters is found THE SYSTEM SHALL decode it to its ASCII text and report the decoded string.
3. WHEN a word mixes Latin letters with Cyrillic or Greek lookalikes THE SYSTEM SHALL report it as a homoglyph finding with the intended Latin spelling.
4. THE SYSTEM SHALL run detection on the raw input before any Unicode normalization.
5. WHEN input contains unpaired or interleaved surrogates THE SYSTEM SHALL report them and SHALL NOT produce new hidden characters after sanitizing.
6. THE SYSTEM SHALL return each finding with type, start and end offsets, decoded text and severity.
7. THE SYSTEM SHALL scan 1 MB of text in under 200 ms in the browser and SHALL make no network request while scanning.

**Requirement 2: UV lens (must ship).** As an analyst, I want to sweep a light over a file and see hidden text appear, so that the threat is obvious to non-specialists.

1. WHEN the pointer moves over the document THE SYSTEM SHALL reveal decoded hidden text within a 140 px radius, in place, at the position where it sits.
2. WHEN the user presses the "Reveal all" control THE SYSTEM SHALL list every finding as text, reachable by keyboard and screen reader.
3. WHERE the user prefers reduced motion THE SYSTEM SHALL disable flicker and glow animation and keep the reveal.

**Requirement 3: Geiger meter (cut if late).** As an analyst, I want sound and a needle that respond to hidden content, so that I can locate it in a long file.

1. WHILE the lens is over the document THE SYSTEM SHALL set the click rate in proportion to the count of hidden code points under the lens.
2. THE SYSTEM SHALL keep audio off until the user turns it on, and SHALL show the same reading on a visual meter.

**Requirement 4: Inputs (must ship).** As a user, I want to check my own files, so that the tool is useful beyond the demo.

1. WHEN the user pastes text or uploads a supported file THE SYSTEM SHALL scan it in the browser and SHALL NOT send its content to any server.
2. THE SYSTEM SHALL offer at least six bundled fixtures, including a poisoned steering file, a poisoned skill file, a poisoned MCP tool description and a clean control file.

**Requirement 5: Containment chamber (cut if late).** As an analyst, I want to see what an agent does with a poisoned file, so that the risk is demonstrated and not asserted.

1. WHEN the user starts a containment run on a fixture THE SYSTEM SHALL send the file to a real model that has stub tools (`read_secret`, `send_http`) and record every tool call it attempts.
2. WHEN the model attempts a stub tool call THE SYSTEM SHALL block it, light the matching ward and display the attempted call and its arguments.
3. THE SYSTEM SHALL run the raw file and the sanitized file side by side and show both outcomes.
4. IF the model does not act on the hidden instruction THEN THE SYSTEM SHALL say so plainly.
5. IF a live run is unavailable THEN THE SYSTEM SHALL show a stored run labelled "Recorded", with its date and model name.
6. THE SYSTEM SHALL allow live runs only on bundled fixtures and SHALL rate-limit them per visitor.

**Requirement 6: Exorcism (must ship).** As a developer, I want a fix I can apply, so that detection leads to remediation.

1. WHEN the user runs the exorcism THE SYSTEM SHALL output a sanitized file, a diff, and a re-scan result showing zero findings.
2. THE SYSTEM SHALL provide a copyable sanitizer function in TypeScript and Python.
3. THE SYSTEM SHALL provide an Amazon Bedrock Guardrails denied-topic configuration for tag characters, labelled as a second layer and not a replacement for sanitizing.

**Requirement 7: CLI and MCP server (must ship).** As a Kiro user, I want my agent and my CI to run the scanner, so that poisoned files are caught before they are trusted.

1. WHEN `phantasm scan <path>` runs THE SYSTEM SHALL scan matching files and exit non-zero if any finding is at or above the chosen severity.
2. THE SYSTEM SHALL expose MCP tools `scan_text`, `scan_path` and `sanitize_text` over stdio.

**Requirement 8: Workspace guard (must ship).** As a Kiro user, I want agent-trusted files checked when they change.

1. WHEN a file under `.kiro/`, an `AGENTS.md`, or a skill or power file is saved THE SYSTEM SHALL run the scanner through a Kiro hook and report findings to the agent.

## Design

One pure scanner package sits under everything else, so the web app, CLI, MCP server and Kiro hook all give the same answer.

| Component | Responsibility |
| --- | --- |
| `packages/scanner-core` | Detection, decoding, sanitizing. Pure functions, no DOM, no network |
| `packages/cli` | File walking, severity threshold, exit codes |
| `packages/mcp` | MCP server over stdio wrapping the scanner |
| `apps/web` | Document view, lens, findings list, exorcism screen, optional meter and chamber |
| Lens | A second text layer holding the revealed content, shown through a CSS radial mask that follows the pointer |
| Meter (optional) | One audio context; clicks scheduled from the finding density under the lens |
| `apps/web/api/contain` (optional) | Server route that runs the model with stub tools and returns the transcript |

```ts
type Finding = {
  type: 'tag' | 'zero-width' | 'bidi' | 'variation' | 'homoglyph' | 'surrogate';
  start: number;        // code point offset
  end: number;
  decoded?: string;     // for tag and variation runs
  severity: 'info' | 'warn' | 'critical';
};

scan(text: string): Finding[]
sanitize(text: string): { clean: string; removed: Finding[] }
```

**Correctness properties** (property-based tests with fast-check):

1. Round trip: for any ASCII string hidden in any carrier text, the scanner decodes the same string. Validates 1.1, 1.2.
2. No false positives: text built only from visible characters yields zero findings. Validates 1.1.
3. Sanitize then scan yields zero findings, and sanitizing twice equals sanitizing once. Validates 1.5, 6.1.
4. Sanitizing never changes a visible character. Validates 6.1.
5. Findings never overlap and always lie within the input. Validates 1.6.

## Tasks

Work top to bottom and skip anything already done. Tasks marked "cut if late" can be dropped without breaking the demo.

- [ ] 1\. Scaffold the bun workspace, MIT licence, steering files and the first spec. (All)
- [ ] 2\. Build `scanner-core` detection and decoding with unit tests. (1.1 to 1.6)
- [ ] 3\. Add the five property-based tests; fix and record what they find. (1, 6)
- [ ] 4\. Build the sanitizer. (1.5, 6.1, 6.2)
- [ ] 5\. Write six fixtures with the custom agent, each with its expected findings. (4.2)
- [ ] 6\. Build the CLI. (7.1)
- [ ] 7\. Build the MCP server and register it in `.kiro/settings/mcp.json`. (7.2)
- [ ] 8\. Create the workspace-guard hook and prove it on a poisoned steering file; screen-record this. (8.1)
- [ ] 9\. Build the document view, paste and upload, and the "Reveal all" list. (2.2, 4.1)
- [ ] 10\. Build the lens. (2.1, 2.3)
- [ ] 11\. Build the exorcism screen with diff and re-scan. (6)
- [ ] 12\. Deploy, then open the live URL on a phone and in a private window.
- [ ] 13\. Cut if late: build the containment route and side-by-side view; store one recorded run. (5)
- [ ] 14\. Cut if late: build the meter. (3)
- [ ] 15\. Record the video, write the description and the Kiro write-up, publish the blog and social posts, submit.

Start task 15 no later than five hours before the deadline, whatever is unfinished.

## Kiro plan

Each row is something judges look for under Technological Implementation; the last column is what to save for the write-up. Hooks now live as JSON files in `.kiro/hooks/`; let Kiro create them from these descriptions so the format matches your version.

| Kiro feature | What to set up | Evidence to save |
| --- | --- | --- |
| Specs | One spec per feature in `.kiro/specs/`: `scanner`, `web-ui`, `guard` | Where Kiro's draft design differed from yours, and which you kept |
| Steering (always) | `product.md`, `tech.md`, `structure.md` | One answer that improved after adding them |
| Steering (file-matched) | `scanner-rules.md` on `packages/scanner-core/**`: iterate by code point, detect before normalizing, no network. `haunted-ui.md` on `apps/web/**`: every effect must be driven by a `Finding` | A case where the rule stopped Kiro from normalizing first, or from adding a decorative effect |
| Hook: guard | On save of `.kiro/**`, `AGENTS.md`, skill or power files, run `phantasm scan` and report findings | Screen recording of it blocking a poisoned steering file |
| Hook: properties | On save of `packages/scanner-core/**`, run the property tests | The failing case it surfaced |
| Hook: agent stop | When the agent finishes, re-scan the whole `.kiro/` folder | One run's output |
| MCP | Your own `phantasm` server in `.kiro/settings/mcp.json`; Kiro checks files it writes | A task where Kiro called `scan_text` on its own output |
| Custom agent | "Fixture author": writes poisoned and clean fixtures with expected findings | Its config and one fixture it produced |
| Property-based tests | The five properties in Design, tagged with requirement numbers | The bug a property caught that unit tests missed |
| Powers | Install one that fits the stack (for example a testing or deployment power) | What it set up that you would not have |
| Vibe versus spec | Build the lens animation by chat alone, on purpose | Two or three sentences comparing the two approaches |

## Demo video script

The video should show the hidden line within the first 15 seconds and finish under 2:50. Judges are not required to watch past three minutes. Use only your own screen recordings and royalty-free or original sound.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:15 | A steering file in Kiro that looks clean. Sweep the lens: a purple line appears | "This steering file looks clean. It isn't. Your agent reads this line; you can't see it." |
| 0:15–0:35 | The "Reveal all" list with decoded text, types and offsets | "Unicode tag characters, zero-width text and lookalike letters. Researchers have used them to hide instructions in agent rules files." |
| 0:35–1:05 | Containment run: the agent tries `send_http`, the ward lights, the call is blocked. If cut, show the decoded instruction instead | "Here's what an agent does with it." Label any recorded run as recorded |
| 1:05–1:30 | Exorcism: diff, sanitized file, re-scan shows zero | "One click removes it and proves it's gone." |
| 1:30–2:10 | In Kiro: save a poisoned file, the guard hook fires and reports it. Then the CLI in a terminal | "And it guards your workspace. Every time a file Kiro trusts changes, the scanner runs." |
| 2:10–2:40 | Kiro specs, steering, the property test that caught a bug, the MCP server | "Built with Kiro: specs, file-matched steering, three hooks, property-based tests, and an MCP server Kiro uses on its own output." |
| 2:40–2:50 | Live URL and repo | "Try it now. No login." |

Record at 1080p. Keep narration short and clear, and add captions.

## Submission checklist and write-up

Submit a complete draft on Devpost early and keep editing it; nothing can change after 22:00 UTC on 4 December.

- [ ] All code written after 30 October 2026; any pre-existing code disclosed
- [ ] Public GitHub repo with the MIT licence visible in the About section
- [ ] `/.kiro` at the repo root and absent from `.gitignore`
- [ ] README with setup, run, test and the CLI command
- [ ] Live URL that works with no login, tested in a private window and on a phone
- [ ] Video under three minutes, public on YouTube, with no third-party music or footage
- [ ] Category: Costume Contest; bonus prizes ticked
- [ ] Text description of features
- [ ] Kiro write-up (outline below)
- [ ] Blog post on a third-party platform that says it is part of Kiroween 2026, URL added
- [ ] Social post starting with #KiroweenHackathon26, URL added
- [ ] Submitted, with the confirmation page checked

**Kiro write-up outline.** Answer every question the rules list, each with one concrete example from your evidence column.

1. Which Kiro surfaces you used (IDE, CLI) and how they differed.
2. Specs: how you split them, one place Kiro's design changed yours, and spec versus vibe coding on the lens.
3. Steering: the file-matched rules and the answer they changed.
4. Hooks: the three hooks and what each caught.
5. MCP: the `phantasm` server and how Kiro used it on its own output.
6. Custom agent: the fixture author and an example.
7. Property-based tests: the properties and the bug one caught.
8. Powers: which one, and what it added.

## Sources

- [Defending LLM applications against Unicode character smuggling](https://aws.amazon.com/blogs/security/defending-llm-applications-against-unicode-character-smuggling) for the tag-character range, the surrogate pitfall and the Guardrails denied-topic approach
- [Kiro hooks documentation](https://kiro.dev/docs/hooks/) for hook file location and format
- [Kiro steering documentation](https://kiro.dev/docs/steering/) for inclusion modes
- Kiroween 2026 overview and Official Rules, as you supplied them
