# CLAUDE.md: working on Roc projects, the opinionated way

These are instructions for a coding agent working on Steve Howell's Roc
projects. They're written so other people can crib them for their own.

**The disclaimer, and we mean it.** Everything below is one person's set of
choices for his own codebases, made with an agent doing most of the typing.
Some of it is plain good practice that hardly anyone would argue with. A
fair amount is strong opinion, and a few parts only make sense with our
tools (Shale, our build box, a cloud agent working through a queue). None
of it is the Roc project's official advice, and Roc's own docs win
wherever they disagree with us. Take what fits, drop what doesn't, and
keep your own fork. Our scope is narrow on purpose: a rule goes in only
after our own code has broken it. And this file should evolve as quickly
as Roc itself does: when the compiler or our practice moves, the file
moves in the same change.

**What we assume you already know.** You've seen plenty of Roc in training,
but probably not the version we build with. Roc changes fast: syntax, the
builtins and the compiler's rules all move from one nightly to the next.
So don't teach yourself Roc from memory. Trust the compiler you're given,
read the code that's here, and when your memory and the pinned compiler
disagree, the compiler is right.

**How this file is laid out.** Each section names a problem you'll hit
working in Roc today, then gives our answer to it. The sections run in the
order a change meets them: what to know before you start (1-2), the bar
every change clears and the checks behind it (3-8), the craft of writing
Roc that is fast and documented (9-12), the architecture around it (13-14),
and how agents share the work (15). The style guide, [docs/roc-style.md](docs/roc-style.md), is the
companion to this file: this file says how we work, and the guide says how
the code should read.

**Contents:**

1. Your Roc knowledge is out of date
2. Roc is bleeding-edge: pin it, and doubt every nightly
3. The bar for every change
4. Reading the compiler's verdict
5. Formatting: `roc fmt` decides
6. Testing: frozen answers, planted faults, exact counts
7. Rules the type checker can't see: hunts and mechanical rewrites
8. Many ways to write the same thing: the style guide
9. Builds are slow by default
10. Performance: know what copies
11. Docs and comments
12. The standard library is still growing: pragmatism and patience
13. Roc doesn't excel at every niche: hybrid architectures
14. Security habits for Roc services
15. Agents: the long builds are the orchestrator's

**The habits under all of it:**

- **Precise work, right the first time.** Hurried work turns into debt
  fast, and paying it back costs more than doing the work carefully would
  have. Every decision gets the same care: a name, an algorithm, where a
  module goes, how complete a refactor is, and whether each habit below
  is kept. Before a rule a checker trusts is built, its design faces a
  cold reviewer. Never state a cause you haven't measured or read in the
  record.
- **Types and names before the guts.** Settle a change's types and its
  names before writing the code that fills them in. When the code shows a
  type has the wrong shape (a `Str` or `Bool` standing in for a tag, a
  state that can't happen but can be written), fix the type then, rather
  than working around it.
- **Make a failure loud.** A check that can't run fails; it doesn't skip.
  A fallback nobody chose is a bug, and so is a warning left standing.
- **Prove the check can see.** A test, a lint or a judge counts only once
  a planted fault has turned it red.
- **Read the record, not your memory.** Check what the compiler, the test
  output or the git log actually says before you claim anything.
- **Keep history out of the code.** Comments say what holds and why, in
  the present tense. How it got that way goes in the commit message.
- **Remove the cause; don't mask it.** A tolerant reader over a wrong
  shape, a quiet default for a case that "can't happen", or a test
  rewritten to match a broken result each hide the bug and move it
  somewhere harder to find. We own every layer, so when one layer's shape
  is wrong, change its producers and consumers together.
- **Name what's allowed, and refuse the rest.** A guard, checker or
  validator holds an allow-list, never a list of what to refuse: the
  language or the input always has another spelling the refusals missed.
  Watch for a deny-list in disguise. If forgetting to list something lets
  it through, the list is a deny-list, even when each entry says what it
  allows. The fix moves the allow-list up a level. In KavaScript's checker
  (roc-js-interpreter), allow-listing what each conversion site takes
  still let through the sites nobody listed, and the answer was a
  signature for every built-in the typed code may call.
- **One home for each fact.** A rule or a number lives in one place, and
  every user asks that place. A copy that restates it drifts, and the
  drift is the bug. Fix it by deleting the copies, not by syncing them.
- **No action at a distance.** Put a fact or an instruction where it acts:
  a marker on the line rather than "see line 42", a fact carried with the
  value it describes rather than worked out again in a later layer.
- **Fair fights.** A benchmark compares compilers, so its contestants are
  made equivalent before the first race: the same algorithm, data layout,
  loop and test order, and inputs arriving the same way. A difference the
  languages don't force is fixed, not disclosed; a forced one is named up
  front. Each contestant's fixed cost (process start, loading, JIT
  warm-up), measured by runs that do little work, is reported beside the
  race, and the work is sized so the fixed cost is under 1% of the faster
  contestant's time, as the fib race runs long for this reason. A warm-up
  round that starts a new process warms the box, not the contestant. A
  timed race runs on a clean box (no lanes, agents, gates or builds), each
  contestant pinned to one core at normal priority (nice 0), so it has that
  whole CPU; nicing a contestant only makes it wait whenever anything else
  runs.

## 1. Your Roc knowledge is out of date

**The problem.** Most of the Roc you saw in training is the old compiler,
or an early version of the new one. The syntax, the builtins and the
compiler's rules have moved since, and they move again with most nightlies.
So you will write old forms with confidence: `\x ->` lambdas, `!` without
`=>`, `X(v)` to wrap a nominal or opaque value where the pin wants `X.(v)`
(a plain `X(v)` is a tag), a `module [...]` header where the
compiler now prefers a type module. Some of these fail to compile. Others
compile and mean something else.

**Our answer.** The pinned compiler and Roc's own docs are the authority,
and your memory isn't. Look a construct up, or ask the compiler, before you
write it. When your memory and the pin disagree, the pin is right.

- **Cite the langref; don't recall it.** Roc's conventions are in the
  language reference at roc-lang.org/docs/main/langref/, and a roc-lang/roc
  checkout carries it as `docs/langref/` (`functions.md`, `if-else.md`,
  `errors.md` and the rest), next to `docs/langref-style-guide.md`. Read
  the checkout at the pin's commit, not an older one you happen to have.
- **Read the pin's `Builtin.roc` before writing a helper.** It is
  `src/build/roc/Builtin.roc` in roc-lang/roc at the pin's commit (RC1's
  is 15177e9, `docs/roc-notes.md`, "The compiler"). The toolchain release carries
  no source, so fetch just that commit: `git init roc-src && cd roc-src &&
  git fetch --depth 1 https://github.com/roc-lang/roc <hash> && git
  checkout FETCH_HEAD`. `docs/roc-style.md`, "`Str` and the builtins at
  the pin", lists helpers we wrote by hand that the builtins already had.
- **Know the forms training gets wrong, and where they're written down.**
  Effects (`=>` and a `!` name), record update (`{ ..r, f: v }`), `var $x`
  and `while`, no shadowing and list patterns are in `docs/roc-notes.md`,
  "The language". Declaring, wrapping and unwrapping nominal and opaque
  types is in `docs/roc-style.md`, "Syntax at the pinned nightly". Read
  them; this file doesn't repeat them.
- **Get the new compiler from roc-lang/nightlies.** roc-lang/roc's own
  releases page is the old compiler (`docs/roc-notes.md`, "The compiler").
- **When unsure whether something compiles, ask the compiler.** Write the
  form into a scratch file and run the pinned `roc check` on it. Once
  Roc's cache is warm it takes well under a second (the first check in a
  fresh sandbox takes several), which is cheaper than a guess that costs a
  build.
- **Read the warnings, and fix them.** A warning fails the bar (§3). A
  deprecation warning is also the compiler telling you what it prefers now.
  Follow the code that's already in the repo for which forms we use, and
  ask before migrating a pattern across a repo.

## 2. Roc is bleeding-edge: pin it, and doubt every nightly

**The problem.** Roc ships as nightlies (github.com/roc-lang/nightlies/releases,
or `gh release list --repo roc-lang/nightlies`), and each one can change the
syntax, the builtins, `roc glue`'s output and `roc fmt`'s layout. Some are
simply broken. A project built with whatever `roc` is on the PATH can break
when nothing in it changed, and two projects on one machine may need two
different compilers.

**Our answer.** Pin the compiler per repo, install pins side by side, and
refuse to build with anything else. Stay fairly current with Roc, but move
each pin lazily, as its own commit, and check each new nightly before
trusting it.

- **A repo names its compiler in one file, `roc-version`.** It holds the
  compiler's release name, `0.1.0_RC1` (roc-chat `roc-version`, roc-markdown `roc-version`), and
  every tool reads that file rather than keeping its own copy of the pin.
- **Pins live side by side at `~/tools/roc-<pin>/roc`; the PATH is never
  touched.** roc-chat's README, "Working on it", says where its pin goes,
  and roc-markdown's build says so when it finds none there.
- **The build uses the pin and nothing else.** roc-chat `build.zig`
  `rocCompiler` takes `~/tools/roc-<pin>/roc`, the pin read from
  `roc-version`, never `roc` on the PATH. roc-markdown `build.zig` takes
  `-Droc=<path>`, then `~/tools/roc-<pin>/roc`, then `roc` on the PATH, and
  stops with an error if `roc version` isn't the pin. The scripts read the
  same file: `ROC` in roc-chat `tools/verify.shale`, roc-chat
  `tools/glue.shale`, and `pinned_roc` in roc-markdown `tools/verify.shale`.
- **A sandbox that can't reach roc-lang's releases uses ours.** The
  roc-apps GitHub release `toolchain-2026-10-30-0602c5f` carries the pinned nightly,
  repacked unmodified, plus `roc-ast`, each with its sha256. Check the hash
  before you untar it into `~/tools/`. That is the home of the user who
  builds: where git runs as root and builds run as another user, untar
  into the build user's `~/tools/`, because that's where `build.zig` looks,
  and point Shale's `tools` mount there.
- **Move pins lazily.** A project that's working keeps its pin until it
  next gets features.
- **A pin move is its own commit.** Change `roc-version`, then run the full
  verify and regenerate any ABI snapshot with `roc glue` (roc-chat
  `tools/glue.shale`) to check the seam hasn't moved. If `roc fmt` now
  lays code out differently, the reformat goes with the pin move, never
  mixed with a change in behaviour (§5).
- **Before you debug the compiler, ask "is it already fixed?"** Try the
  nightlies between the pin and the newest. On the 2026-10-09 pin, Roc had
  "receiver extensions": a function in one module whose first parameter
  was another module's type also became a method on that type. So a trial
  rewrite of roc-chat's `ConvAccess` to `viewer.can_post(...)` dispatched
  to the very function being defined, and `roc check` crashed with a
  SIGSEGV. A few
  minutes of trying newer nightlies found the crash fixed on 10-10
  (roc-lang/roc#12194, `df2fd296aa`) and the rule removed on 10-28
  (#12630, `333f582d61`). The nightlies in between checked the code clean,
  which was the wrong answer.
- **A check that uses the compiler as its judge is only as good as the
  compiler's version.** Any rewrite or check that the compiler approved
  under an older pin may need checking again after a move.

## 3. The bar for every change

**The problem.** Each check here is cheap, and each one skipped costs more
later. A warning left standing hides the next one. A file nobody formatted
turns up in someone else's diff. A test on a skip list has stopped being a
test, and a lint held at "no worse than today" lets every problem it found
today stand for good. Small tolerances pile up, and an agent adds to
whatever pile it finds.

**Our answer.** Every change clears the same bar, in this order, before it
is committed. "It was like that before" is not a reason to leave something:
a problem you find is yours to fix, or to raise with Steve.

1. **`roc fmt` at the pin on every file you touched,** until
   `roc fmt --check` passes (§5). The gate runs `roc fmt --check` over
   the whole repo, and no file is exempt.
2. **`roc check` from a root that reaches the change, with zero errors and
   zero warnings** (§4). A warning is a failure, whoever caused it:
   fix it, never leave it for later.
3. **The repo's gate, whole.** Each repo has one Shale script that runs
   every check and prints a line per check with its numbers (roc-chat
   `tools/verify.shale`). roc-apps has one for the whole repository,
   `check.shale` at its root, and each tree runs its own as well (safari's
   `canvas_apps/safari/gates/run.shale`, whose tier for each edit is
   `fast.shale`). `check.shale` holds the apps to `apps.txt`, one path a
   line, sorted: a new app adds its line, a removed one takes its line out.
   Run all of it, not a hand-picked
   part, and read how many things ran (§6). When you change a gate,
   plant the fault it should catch, see it go red, and take the plant out.
4. **No skips, no exemption lists, no ratchets.** A check that can't run fails;
   it isn't skipped. A hunt is held at zero findings, not at today's count,
   and a test count is held exactly, not to a floor. Where an exception is
   truly necessary, it is named singly in the gate, beside its reason, and
   it is a debt to raise with Steve, not a setting.
5. **Commit with the gate's verdict.** The message says what ran and what
   it found, so the next reader knows what the green covered.

## 4. Reading the compiler's verdict

**The problem.** The compiler's exit code doesn't mean what it seems to. A
clean program with one unused variable exits non-zero, and a program with a
type error still builds, then crashes when it reaches the bad line. Some
failures show up as a hang or as the wrong error message. An agent that
reads `$?` alone, or reads an error message's first words at face value,
reports the wrong thing.

**Our answer.** Read the report, not the exit code. Check from a root that
reaches everything you changed, know the few traps below, and when the
compiler itself misbehaves, reduce it to a program others can run. The full
list is `docs/roc-notes.md`, "The compiler".

- **Judge a build by the ✗ mark.** Each diagnostic heads with ✗ (an error)
  or ● (a warning), and the last line counts both ("1 error and 0
  warnings"). A warning alone exits 2. A type error still produces a
  binary, which dies with "runtime error" at the error's site while the
  rest of the program runs. The bar is zero ✗ and zero ●, whatever the
  exit code. A gate that builds Roc counts both marks in the build's output.
- **Check from a root that reaches your change.** `roc check` on an app or
  test root reports errors in every module it imports. A file nothing
  imports is checked only when you name it. After an edit, check the root
  that imports what you touched, and name any new file directly
  (`--main=<root>` resolves a module's dependencies from the app root).
- **Compile-time evaluation has no step limit** (roc-lang/roc#11334). A
  call whose arguments are all known at compile time runs during
  `roc check`, so a check can hang, or take as long as the program. An
  experiment from a constant seed ties the seed to a run-time value.
- **Keep scratch directories out of Roc's way.** Older nightlies deleted
  every `roc-*` directory in the system temp root when they ran. The pin
  doesn't (in `roc check`, `roc test` or a build), but don't name a
  scratch directory that way. Roc honours `TMPDIR`; give parallel builds
  their own.
- **"Overflowed its stack memory" means a SIGSEGV, not necessarily a deep
  recursion.** The default runtime prints it for any segfault, a read after
  free included. Look for the real cause before raising a stack size.
- **A compiler bug gets a reduced reproduction.** Before reducing, try the
  newer nightlies: it may be fixed already (see §2). Then cut it to the
  smallest program that shows it, and report it upstream with that program
  (roc-lang/roc's issues).

## 5. Formatting: `roc fmt` decides

**The problem.** Hand layout fights the formatter, and the formatter wins
on the next run, so hand-tuned spacing becomes noise in someone else's
diff. The formatter also changes between nightlies. The 2026-10-29 nightly
parenthesizes a one-line `if`'s condition, so `if n == 0 A else B` becomes
`if (n == 0) A else B`. Code formatted cleanly at one pin can fail
`roc fmt --check` at the next.

**Our answer.** `roc fmt` at the pin is the canonical layout. Shape what it
produces with trailing commas, check it in the gate, and expect a pin move
to bring its own format-only changes.

- **Run `roc fmt` and let its layout win.** The gate checks it: roc-chat
  `tools/verify.shale` runs `roc fmt --check app platform`, and
  roc-markdown `tools/verify.shale` runs it over `package`, `judge` and
  `playground`. Run the pinned `roc`, not one from PATH, because another
  nightly may format differently.
- **Use a trailing comma to get a stack.** `roc fmt` keeps a list, record,
  tuple or call's arguments one per line when the last item has a trailing
  comma, as `zig fmt` does, and joins it onto one line when the comma goes.
  We stack a group of three or more items and six or more tokens, and any
  line over about 100 columns (`docs/roc-style.md`, "Layout and formatting").
- **Run `roc fmt` until `--check` passes, then read its diff.** At 09-22
  one pass isn't always stable (FastTrack's Page.roc took two), and the
  formatter can copy a comment into a neighbouring record. Fix such a slip
  in a commit of its own, never by hand-shaping around the formatter.
- **A generator writes the layout `roc fmt` leaves,** so its
  regenerate-and-compare check and `roc fmt --check` agree.
- **An annotation's arguments can't be stacked.** `roc fmt` refuses the
  trailing comma there, so a signature with three or more arguments takes a
  record instead (`docs/roc-style.md`, "Name what travels together").
- **A pin move can bring a format-only diff. Keep it out of logic
  commits.** roc-chat's move to the 10-29 nightly (commit `b66de68`)
  reformatted 27 files for the `if` change above, and four planted faults'
  targets followed. Run `roc fmt` right after moving the pin, and commit
  the result with the pin move, apart from any change in behaviour.
- **Judge a pure reformat or a move by machine code, not archive bytes.**
  Roc's procedure names hash the source layout, so a reformat changes the
  archive's bytes while the code stays the same. Shale's
  `cookbook/roc/compare_machine_code.shale` compares two builds procedure by
  procedure, as sets of bodies with addresses and those names masked, so a
  move across modules (which reorders the layout) still reads SAME CODE. A
  body whose code matches but whose string data differs, such as a crash
  message naming the new module, is reported apart as DATA ONLY.
  `by=line` keeps the old instruction-by-instruction comparison.

## 6. Testing: frozen answers, planted faults, exact counts

**The problem.** A green run can mean nothing ran. A test can be rewritten
to agree with broken code, and a count can quietly measure something other
than what you think. None of that shows up in the word "passed".

**Our answer.** One command runs every check and prints what it ran. The
judges hold frozen answers, and an answer moves only when someone says so,
case by case. A planted fault proves, once, that a new test can see a
failure. Test counts are held exactly, and nothing is skipped. A green is a
claim: read how many ran.

- **`expect`s sit beside the code.** Test each pure mapping and the exact
  bytes each builder makes; `roc test <app>.roc` runs every imported
  module's expects (`docs/roc-style.md`, "Testing and enforcement").
- **One command, one checklist.** roc-chat `tools/verify.shale` prints a
  line per check, `PASS` or `FAIL` with its numbers, and exits 0 only when
  every line passed. roc-markdown has its own `tools/verify.shale`. Run the
  verify, not a hand-picked subset, before you call a change sound.
- **Counts are exact.** The gate holds each test count to the exact
  number, so a test that silently stopped running can't hide, and neither
  can one that was added but never ran. A change in a count goes with the
  change that caused it, and the commit says why: tests added, or cases
  that share an answer grouped into one `.all` expect. roc-chat's verify
  still holds floors (`roc_floor`, `zig_floor`) and moves to exact counts
  when it is next touched.
- **Nothing is skipped.** A test that can't run is a failure, not a skip,
  and there is no list of known failures or slow tests left out. Where one
  is truly necessary, see §3.
- **Every test passes, always.** A test that starts failing is fixed at
  once, most of the time, or retired, named in the commit with why its point
  no longer earns its keep. It is never left red, and no check holds a count
  of failures or a growing list of exceptions. Losing a little coverage costs
  less than a suite that is always being ratcheted back to green.
- **`roc test` counts your path dependencies' expects too.** roc-chat's run
  includes roc-markdown's, so the total moves with the sibling checkout.
  verify counts only files under the repo's own root. Recent nightlies name
  a file by its path from where the run starts (`app/X.roc`, the sibling's
  `../roc-markdown/...`), older ones by its whole path, and verify reads
  both.
- **A plant is a one-time proof, not a permanent check.** When you add a
  test or a gate, plant the fault it should catch, see it go red at the
  right place (a red for any other reason is no proof), revert, and say so
  in the commit. Then let the test carry it: assert both sides of the
  condition, the bad case refused and a near-miss good case accepted, so a
  test that stopped seeing would fail on the good side or the bad.
- **Prefer a plant that needs no rebuild.** To prove that a ladder or an
  oracle can see, change what it is held to or what it reads: hold a
  control that is flat to 1 in its expected file, or feed it an input file
  with the fault in it, and watch it go red. That costs no compile. A plant
  in the code costs two builds, one to put the fault in and one to take it
  out, so it is kept for a new kind of check, made once, and never part of
  a routine run.
- **A test asserts every side, not one thing.** We don't follow the "one
  assertion per test" habit. As a principle, a test checks both sides of a
  boolean, every tag of a union, and the values at, just under and just
  over a boundary (14, 15 and 16 against a cap of 15). Running
  every plant on every verify costs most of the run's time for a proof that
  only needed making once. A plant must still build: removing a variable's
  only use makes an unused-variable warning, and a constant condition such
  as `if Bool.False` makes an unconditional-condition warning; either fails
  the build before the test runs. Keep every name in use, and plant with a
  value the compiler can't settle. If no single fault turns the
  test red, the property is guarded twice: say so, and plant the guard
  that stands alone.
- **Frozen answers are the judge.** roc-markdown holds every corpus case's
  answers byte for byte (`TESTING.md`). `zig build judge -- --refreeze
  LABEL` rewrites one corpus and names each case that moved; re-freeze only
  for a deliberate change, and explain every moved case in the commit.
- **A private corpus never leaves its machine.** It's passed with `--also`,
  and the judge prints counts and failing case ids, never a case's text
  (roc-markdown `TESTING.md`, "The corpora").
- **Never rewrite a test to match broken code.** When a test and the code
  disagree, find out which one is wrong. Changing the answer is a
  re-freeze, and it needs a reason you can state per case.

## 7. Rules the type checker can't see: hunts and mechanical rewrites

**The problem.** Many of the style guide's rules are invisible to `roc
check` and `roc fmt`: a vague name, a Bool that should be a tag, a call
nested three deep, three arguments on one line, a parameter every caller
fills with the same literal. A reviewer catches some, an agent writes the
rest back in, and a finding fixed by hand and left unchecked comes back.

**Our answer.** This section and the next are the most specific to Steve. We write these
checks in Shale (github.com/showell/shale), his scripting language, as
recipes in its `cookbook/roc/`. You don't need Shale for the idea, which
carries to any tool: read Roc with Roc's own parser, prove each check on
planted cases, and let the compiler judge any rewrite.

- **Read Roc with Roc's own parser, never a regex.** The recipes read the
  tree from `roc-ast`, so a comment or a string never counts and a broken
  annotation reads as Roc reads it (`cookbook/roc/README.md`,
  `find_awkward_names.shale`). roc-apps's toolchain release carries `roc-ast`.
- **Each check proves itself on plants.** A plant is a case the check must
  find, or must leave alone. `self_test=1` runs a recipe on its own
  (`cookbook/roc/plants/<recipe>/`), so the hunt itself is tested.
- **The compiler judges a rewrite.** A syntax tree can't know a type, so
  `rewrite_module_calls_as_method_calls.shale`, which turns `List.map(xs, f)` into `xs.map(f)`, keeps a
  file's rewrite only if `roc check` passes and `roc test`'s summary is
  unchanged. Any other error puts the file back. It runs the repo's own
  pin, read from `roc-version`, because method lookup has changed between
  nightlies.
- **Run the rewriters lazily, on the files you touch.** Before you commit
  a change to a Roc file, run the recipes that rewrite code over it, from
  the repo's root and at the repo's pin, on a clean checkout (commit
  first): both are Roc programs that write the files themselves, which
  Shale's `--undo-on-stop` doesn't reach, so git is how a stopped run is
  put back. First
  `rewrite_module_calls_as_method_calls.shale apply=1` (an old-style `Module.fn(x, ...)` call becomes
  `x.fn(...)`), then `wrap_long_lines_with_trailing_commas.shale tokens=6` (groups stacked or joined
  by the rule, long lines stacked), then `roc fmt`. Then run the hunts over
  the same files
  and fix what they find, so a file you touched leaves clean. A repo-wide
  sweep is a task of its own, done when Steve asks for it.
- **A rewrite is its own commit,** apart from any change in behaviour, as a
  reformat is (§5). The message names each recipe and what it changed.
  After it, `roc check` is clean (zero ✗, zero ●) and the gate passes; for
  a rewrite that shouldn't change the program, `compare_machine_code.shale` shows the
  same machine code. `rewrite_module_calls_as_method_calls.shale` needs roc-types built at the repo's
  pin: with `types=0` it can change behaviour while `roc check` stays clean
  (a `U64.to_str(n)` became a call that printed `0.0`), so never run it that
  way. What a recipe can't rewrite (a function type's
  arguments, which `wrap_long_lines_with_trailing_commas` can't stack) is fixed by hand, here with a
  record.
- **The recipes.** `find_awkward_names` (awkward names, tense, container words),
  `check_how_failure_is_reported` (an error alias, an optional tag), `find_functions_and_parameters_that_dont_earn_their_keep` (a
  one-caller wrapper, a fixed parameter), `find_calls_nested_three_deep` (and `concat_chain`, a `concat` of a
  `concat`), `find_and_remove_extra_parentheses` (an emitter's wrapped
  bodies and `else { if }` blocks), `check_and_fix_group_stacking` (a group that should stack or unstack,
  or a line past 100 columns), `wrap_long_lines_with_trailing_commas` (trailing commas so `roc fmt`
  stacks or joins groups), `rewrite_module_calls_as_method_calls`, `compare_machine_code` (two builds the same machine
  code, the judge of a pure reformat) and `write_tree_patch`. Each is a recipe,
  not a builtin: copy one and change it for the job.
- **A finding is a question for a reader.** Each prints
  `path:line: check: why`. Fix it, or answer it in the code the hunt
  reads: `find_functions_and_parameters_that_dont_earn_their_keep`' `single`, for instance, leaves a one-caller
  helper of up to four statements that an `expect` or a test reaches, or
  whose `##` doc calls it a rule's one home; any other doc keeps nothing.
  `find_names_and_docs_that_say_too_little`'s `expect_doc` reads only the
  files a change touches (its `since=`), so a file you touch leaves with a
  `##` doc before each top-level `expect`. A gate holds each hunt it
  runs at zero, never at a count.
- **A rule a script can check gets a check, and a gate runs it.**
  `docs/roc-style.md`, "Testing and enforcement", lists the hunts. roc-chat's
  verify holds its hunts at zero, each with a plant. Where no gate runs one
  yet (roc-markdown's), run it by hand before a review, and add it to the
  gate as a change of its own. In roc-apps, `tools/quality.shale` runs
  them over every app in report mode: it fails when a recipe can't run,
  and holds the rest as counts in `tools/quality_baseline.tsv`, a debt on
  the way to zero, not a ratchet to keep.
- **For agents using Shale instead of the shell,** read Shale's
  `docs/SHALE-AGENTS.md`. That part is Steve's setup only.
- **Code is reviewed type by type, with cold agents in parallel.** A
  review agent walks a module's types and reports, a cleanup agent makes
  the fixes the orchestrator decided, and the smells it keeps finding go
  in `docs/smells.md`. The agents' brief is `docs/type-review.md`, and
  the orchestrator's side is `docs/review-workflow.md`. Both are Steve's
  setup: they need Shale and the essay surface.

## 8. Many ways to write the same thing: the style guide

**The problem.** Roc is a very flexible language. A call can be a function
or a method, a step can be piped or nested, a choice can be a Bool or a
tag, and a type can be an alias, a nominal type or an opaque one. Each
form compiles, so agents drift between them, and the code reads as if
several people wrote it, because several did.

**Our answer.** One style guide, `docs/roc-style.md`, held in place by
Shale (§7). The guide is as much about design as about style:
each rule replaces a construct that can be wrong and still compile with
one that can't. This section only points into it. Read the guide itself
before writing Roc, and never restate its rules elsewhere. Where a repo
hasn't caught up with a rule, the guide says so beside the rule:
follow the repo's form in a small change, and move the repo onto the
rule as a change of its own.

- **Read its principles first.** Prefer a construct that can't be wrong;
  keep one home for a rule; a little speed traded for robustness is fine
  (`docs/roc-style.md`, "Principles").
- **A closed set is a tag union,** not a Bool, a magic number or a
  `"1"`/`"0"` string ("A closed set is a tag union").
- **A run of same-typed arguments takes a record.** Three or more
  arguments become a record, and so do two neighbours of one type, which
  could be swapped and still type-check ("Name what travels together").
- **Use an opaque type for anything validated,** so its validator is the
  only way in ("Make wrong values impossible to build").
- **Call a value's own functions as methods:** `messages.last()`, not
  `List.last(messages)`. The same section lists the six places a module
  call stays, a symmetric function among them (`F64.max(a, b)`, not
  `a.max(b)`). Agents lean toward the module form, so expect to correct it.
- **A hosted effect answers a tag or a `Try`, never a Bool**
  ("The host boundary").
- **A placeholder is not a value.** `?? "bogus"`, `?? "?"` or `?? 4` for
  "none" is a made-up answer: crash with a reason where the case can't
  happen, and tag the absence where it can ("Errors and failure"). Agents
  reach for the placeholder to quiet the type checker, so expect to
  correct it.
- **The guide moves with the code.** A style decision lands with its rule
  in `docs/roc-style.md` in the same change. A rule that lands later, or
  only in a commit message, is a rule the next agent never sees.
- **A rule goes in only after our own code broke it.** The guide is
  written from violations we've seen, not from a wish list, and its
  examples come from our code. That scope is narrow on purpose, so if you
  like it, fork it and grow your own from what your code breaks.

## 9. Builds are slow by default

**The problem.** `roc build` defaults to `--opt=speed`, which runs the code
through LLVM. That is the right choice for a release and the wrong one for
everything else. The chat app took 5 min 21 s to build that way and 0.9 s on
the dev backend. BASIC's LLVM build takes 60 to 90 s where the dev
backend takes a few. An agent that keeps the default waits minutes per iteration and
usually blames the program, or Roc, rather than the flag.

**Our answer.** Use the dev backend in every inner loop and LLVM only for a
release. Treat a slow loop as a bug to find, not a wait to sit through:
check the defaults first.

- **Build with `--opt=dev` while working.** That covers tests, checks,
  experiments and the fix loop (`docs/roc-style.md`, "Tools and builds").
  `roc check` takes no `--opt`.
- **Tie Roc's mode to the host's in the build script.** roc-chat
  `build.zig` has `rocOpt`, which picks `.dev` for a Debug build (every
  test) and `.speed` for a release, and passes it to each `roc build`
  through `appArchive`. roc-markdown's `build.zig` follows the same shape,
  and builds its playground's wasm with `.dev`.
- **Give compile time and run time as two numbers.** "The test took 90 s"
  hides which half was slow. More than about a second to compile a small
  app is suspicious. Check which backend ran before anything else;
  `roc check --timings` shows how long each compiler phase took.
- **Screen a change on the dev ladder.** Allocation counts are
  deterministic, so a change that moves one shows on the dev build's
  ladder in seconds (`basic/controls.shale opt=dev`,
  `tools/copy_shapes/copy_shapes.shale opt=dev`). Most trials end there, and
  only the ones that survive get a release build.
- **One release build per commit, shared.** Every tool that measures a Roc
  executable takes it from `tools/roc_build.shale` (the prelude's
  `built_roc`), which keys each build by the content of its inputs, the
  pin, the mode and the flags, and keeps it for every checkout on the box.
  A ladder, a timing and a heap probe of the same tree share one release
  build, and so does the merge train when the inputs haven't moved. A new
  measuring tool asks it, never `roc build` directly.
- **Take a round's release measurements once, at the end, batched.** Once
  the dev ladder has settled a change, build release once and take every
  number the round reports from that one build.
- **Measure speed on the release build, never in the fix loop.** LLVM's
  code is much faster (about ten times on BASIC's programs), and the dev
  backend's code is mostly stack moves, so a dev-build timing says little
  about the program (`docs/roc-notes.md`, "Speed and copying").
- **Roc's cache grows with every distinct compile.** `~/.cache/roc` is
  only a cache: a long run of trial compiles (a methods rewrite over a
  repo) can leave several gigabytes there and fill a sandbox's disk. Watch
  `df` during a long run and clear the cache after it.
- **A build that's still slow on dev is a finding.** Look for compile-time
  evaluation first, then reduce it to a program others can run (§4).

## 10. Performance: know what copies

**The problem.** Roc writes into a list in place only when nothing else
refers to it, and nothing reports a copy: not the type checker, not the
compiler, not a warning at run time. A small, innocent-looking change can
turn an O(1) store into an O(n) one, and the program just gets slower.

**Our answer.** Know the shapes that copy, and when in doubt, measure the
shape of the cost, not one number. The list of shapes and the measurements
behind them live in roc-apps `docs/roc-notes.md`, "Speed and copying".
Read it before writing a loop that stores into a list or a record.

- **Every copy is a use after a consume; learn the shapes from the
  notes.** A write (`List.set`, `append`, `Dict.insert`) takes its value,
  and anything that reads the old one after it forces a copy of the whole
  list: a `get` of the old list, a closure over it called later, the dict
  a value was got from, a helper that reads the record whose field is being
  written. Read before the write, or take the value out first. Some copies
  happen only in the dev and boxy builds, at a helper's boundary, so a
  dev-build test can see a copy the release build doesn't make.
- **`?? l` is no longer the copy it was, but write `?? crash "..."`.** On
  RC1 `List.set(l, i, v) ?? l` writes in place on a list of numbers, yet
  still copies a list of strings on every write in the dev build, and the
  `?? l` is a placeholder, an answer nobody meant (`docs/roc-style.md`,
  "Errors and failure"). `crash` is a keyword; `roc fmt` turns
  `crash("...")` into `crash ("...")`.
- **Append into an accumulator.** Build a list with `List.append` in an
  accumulator loop, not by concatenating onto a recursion or with
  `List.concat(acc, [x])`, which the notes measure at about 50 times
  slower.
- **Start an accumulator at its size when you know the size.** A loop that
  appends a count it knows ahead of time starts from
  `List.with_capacity(count)`, so the list is allocated once rather than
  grown as it fills. lib's `ConvexCut.roc`, safari's `DepthSort.roc` and
  Delivery's `RoadGraph.roc` build their lists this way.
- **To tell a copy from a write, hold the writes fixed and vary the
  size.** Flat time means in place; time linear in the size means a copy.
  One number says nothing. Allocations are measured the same way:
  `tools/alloc_ladder.shale` runs each of an interpreter's controls at two
  sizes and holds what one more iteration allocates to an expected count
  (BASIC's controls are `basic/controls.shale`, and `shale check.shale
  basic=1` runs them). Each shape the notes name is a loop in
  `tools/copy_shapes/`, held the same way by `shale check.shale
  copy_shapes=1`.
- **An experiment or a benchmark calls the code it measures.** A copy of
  production's expressions measures the copy: it drifts from the real code
  the day either changes, and its numbers stop meaning anything. Where the
  experiment needs a piece the module keeps private, expose that piece and
  call it.
- **When you find a new copying shape, add a control.** Put a loop that
  shows it in `tools/copy_shapes/CopyShapes.roc` (or a program beside an
  interpreter's controls), held to its count, and add the shape to the
  notes.
- **A record update copies the record around the field.** Keep a large,
  rarely written part behind a list of one or a `Box`, not inline (the
  notes, same section, say which suits what).

## 11. Docs and comments

**The problem.** Docs go stale the day the code moves, and nothing fails
when they do. Comments that narrate how the code got here ("used to",
"now", "after the fix") read as current facts long after they stop being
true. A comment that only restates the line under it is one more thing to
keep in step.

**Our answer.** Prose says what holds now, in the present tense. A comment
carries a why or it goes, and the history goes in the commit message. Each
kind of knowledge has one home, and a doc that names a path names a real
one.

- **Write in the present tense.** Say what the code does and why. How it
  came to be that way, and what it replaced, belongs in the commit message,
  where it is dated and attached to the change.
- **A comment carries a why, or it goes.** roc-chat `app/Transcript.roc`'s
  `most_bytes` says the app refuses a record that would grow a transcript
  past it "so every transcript the chat writes stays one the host will
  read", the host's own cap sitting above it. That is a reason the code
  can't show; a restatement of the code is not.
- **A file's top comment says what the file does, in plain, complete
  sentences for a reader who arrives cold.** roc-chat
  `app/ConversationRoute.roc` opens: "This module moves data between the web
  interface and the file system. It doesn't do any heavy lifting itself."
  No caps headline: a count in one goes stale, and a fragment's "its"
  refers to nothing. Name what you refer to, explain or drop jargon, and say
  what does happen rather than what "never" happens.
- **Few comments; the bar is high.** A comment stays only when it says what
  the code and its tests can't. A comment that claims a rule enforced
  somewhere else ("times never go backwards") goes: the code that enforces
  it, and its test, say it better.
- **A README orients.** It says what the thing is, what to do before you
  build, and the pitfalls, with a status that is hedged and dated. See
  roc-chat `README.md`: "Status (2026-10-29)", "Before you build",
  "Pitfalls".
- **Each kind of knowledge has one home.** What the compiler does goes in
  `docs/roc-notes.md`, how the code should read goes in
  `docs/roc-style.md`, and a compiler bug's reduced reproduction goes
  upstream, in the issue that reports it. Point to these homes rather than
  copying them.
- **A path you cite must exist.** Check each backticked path before you
  commit a doc. If a doc is stale, fix it, or cut it down to a stub that
  says only what is still true.
- **Code never cites a task tracker's numbers or a review's finding codes.**
  "Fixes Q250" or "per R-7" means nothing to the next reader and rots when
  the tracker moves. State the rule itself, in words.

## 12. The standard library is still growing: pragmatism and patience

**The problem.** Roc's standard library is still being built. Some things
you'd expect aren't there yet, some are there under a different name than
you remember, and a few are missing on purpose. There's no package
ecosystem to fill the gaps either, so the urge is to write a helper, or a
shared package, the moment something is missing.

**Our answer.** Pragmatism and patience. Look in the pin's builtins first,
because the thing you want is often there. Where they really fall short,
write a small, documented module of our own, copy it between repos on
purpose rather than invent a shared package too early, and delete it once
the builtins catch up.

- **Read the pin's builtins before writing a helper.** They live in
  `src/build/roc/Builtin.roc` in the compiler's source at the pin. A helper
  the builtins already have is a second copy to keep right.
  `docs/roc-style.md`, "`Str` and the builtins at the pin", lists the ones
  our chat wrote by hand before finding them there.
- **Some gaps are by design.** `Str.len` isn't a number: it answers
  `LearnAboutStringsInRoc(...)`, because a string's length depends on what
  you count. Count bytes with `Str.count_utf8_bytes`, and test for none
  with `Str.is_empty`.
- **Where the builtins fall short, write one small module with one job.**
  `Ascii.roc` answers seven questions about one byte, plus two case maps,
  and is safe on UTF-8 by construction: every byte of a multi-byte
  character is 128 or above, and every check answers `Bool.False` for it.
- **Copy it on purpose, and say so in its header.** `Ascii.roc` lives in
  both roc-markdown (`package/Ascii.roc`) and roc-chat (`app/Ascii.roc`).
  Each header says the other repo keeps its own copy, on purpose, until a
  package both can share exists. Two copies we know about beat a shared
  package designed for one user.
- **Import a sibling package by path.** roc-chat's `app/main.roc` header
  names `md: "../../roc-markdown/package/main.roc"`, and the pinned Roc
  takes that for a local package. It is the simplest thing that works at
  this pin, and roc-chat's README ("Before you build") says so, along with
  what a pinned, fetched dependency would buy instead.
- **Delete our copy when the builtins catch up.** A pin move is the moment
  to check: read the new `Builtin.roc` for each helper we wrote by hand,
  and where one has landed, move the callers to it and delete ours in the
  same change.

## 13. Roc doesn't excel at every niche: hybrid architectures

**The problem.** Roc is a general purpose language, and it compiles to
wasm for the browser too, but it isn't the best tool for every job. Filling
a canvas, driving the DOM, holding sockets open and waiting on the network
are all awkward from Roc today, and forcing them into Roc costs more than
it buys.

**Our answer.** Build hybrids. Roc owns the decisions, and the host owns
the I/O and whatever needs its state or its secrets. In the browser the
host is JS, which draws what Roc answers. On a server it is Zig, which
runs the network under a Roc app. The seam between the two is the risky
part, so a machine checks it, not a reader.

- **In the browser, JS draws and Roc decides.** roc-apps `canvas_apps/`
  runs each app as a page (`<app>/web.roc`). The page's
  `web/canvas_app_runner.js` only keeps the input and paces the clock, and
  `web/shapes_canvas.js` paints each frame. roc-apps `fasttrack/` and
  roc-markdown `playground/` (the package on a wasm32-freestanding host,
  `playground/platform/host.zig`) follow the same split.
- **On a server, Zig carries the network.** roc-chat's `host/` is a Zig
  server on `std.http` under a Roc app (`app/`, on `platform/`). One mutex,
  the turn, is held only while a request's Roc call runs. A body is read
  whole between the head's call and the request's, the answer is written
  after it, and an SSE stream holds its own task outside it (roc-chat
  `docs/platform.md`, "HTTP, with no routing").
- **A hosted function answers a fact, never a verdict.** The host keeps
  only what needs its secrets or its state: the Roc asks
  `hmac_sha256_with_server_secret!` and
  `hmac_sha256_with_server_secret_matches!`, and never holds the key. The rules for this seam are in
  `docs/roc-style.md`, "The host boundary". Read that section before
  adding a hosted function.
- **Generate the other side of the seam; don't hand-write it.** Roc lays a
  record out in its own field order, not the source's. `glue/JsGlue.roc`
  is our `roc glue` generator for JavaScript: it writes the page's readers
  from the compiler's type table on every build, and its output is never
  checked in (`glue/README.md`).
- **Where the host mirrors a record by hand, check it against `roc glue`
  field by field.** A size assertion misses two same-sized fields swapped,
  and the host then silently reads the wrong one. roc-chat
  `host/seam_test.zig` holds every function of the seam to glue's snapshot
  (`host/glue/platform_abi.zig`) at compile time, each record field by
  field by name and offset, and every tag union tag by tag.
- **A wasm export must be named in the platform's `exports:`.** Otherwise
  it silently isn't one (`docs/roc-notes.md`, "The language"). See
  `canvas_apps/web/platform/main.roc` for a list that matches its host.
- **A Roc crash stops the server.** A `crash` is a promise the app broke,
  so roc-chat's host answers nothing after one: `roc_crashed` in
  `host/seam_call.zig` stops the process with Roc's message (roc-chat
  `docs/platform.md`, "Memory and crashes").
- **Let the host check the Roc's work.** In Dog Park
  (`dog-park/README.md`, "Changing the game in Roc"), the physics and the
  rules are Roc under a Zig board, compiled to the page's wasm. `zig build
  walk-judge` checks every step against `dog-park/src/walk_reference.zig`,
  a plain Zig reference that shares none of the Roc's code.

## 14. Security habits for Roc services

**The problem.** A Roc service sits behind a host that reads untrusted
bytes off the network and holds the secrets. Roc's purity rules out a
whole class of bugs, but not a wrong decision, an unbounded loop over
hostile input, or a secret written to a log. And the Roc can be the bug.

**Our answer.** Secrets stay in the host. Every cost is bounded by the
input, bytes become typed values at the door, and the host trusts the Roc
only as far as a short list allows. Each refusal is proven by a planted
fault, and nothing we write down or print carries a secret or private
text. (§13 covers the seam itself; this section is about what
crosses it.)

- **Secrets never cross the seam.** The Roc asks the host to sign bytes
  with the server's secret and to check a signature, and never holds the
  key. GitHub's client secret and token stay on the host side too (roc-chat
  `docs/platform.md`, "Passwords and the server's secret" and "GitHub").
- **Bound the cost before doing the work.** roc-markdown charges every
  render step to a work budget sized by the message's length, and
  `Md.hostility` answers `Renderable` or `TooMuchFormatting` before you
  render, so a POST can refuse a message built to blow up
  (`package/Md.roc`; `README.md`, "A bounded cost"). The host follows the
  same rule: it asks the Roc to judge a request's head (origin and size
  allowance) before reading its body, and caps the bytes in flight across
  all connections, so a hostile page can't fill memory with bodies that
  will only be refused (roc-chat `app/Admission.roc`).
- **A cross-site GET is a request too.** A page's stream, image or script
  can be fetched by another site's page in the viewer's browser. Refuse a
  foreign `Origin` on every method, and a cross-site `Sec-Fetch-Site` on a
  GET that isn't a top-level navigation (roc-chat `app/RequestOrigin.roc`).
- **Decode at the door into an opaque type.** Only its own module can
  build one, so the checks are the only way in (`docs/roc-style.md`, "Make
  wrong values impossible to build"). roc-chat `app/UserId.roc`'s ids are
  opaque and refuse 0, and `app/GitHubId.roc`'s refuse it too.
- **The host checks what the Roc answers.** In roc-chat `host/http.zig`, a
  header whose name is empty or whose name or value holds a CR, LF or NUL
  (`header_safe`), a status that isn't a real one, or a malformed stream
  is a 500, because it is the Roc's bug. The host writes `connection:
  close` on every answer itself.
- **Each refusal is a planted fault in verify.** A check that refuses
  something counts once a copy of the tree with that refusal removed goes
  red. roc-chat's end to end (`host/end_to_end.zig`, run by
  `tools/verify.shale`) sends a forged session cookie, a revoked agent key
  and cross-origin POSTs, and checks each is refused. roc-markdown's
  verify plants an image from another origin and a `javascript:` src.
- **A log never holds a secret.** roc-chat's host logs a failed file
  primitive's name, path and error, and `roc-chat hash-password` keeps the
  password out of every log and argument list (`docs/platform.md`).
- **Neither a judge nor an error page prints private text.** roc-markdown's
  judge prints counts and failing case ids, never a case's text, so it can
  judge real messages (`TESTING.md`).

## 15. Agents: the long builds are the orchestrator's

**The problem.** Roc's slow paths are slow: an LLVM release build, a full
gate, a cross-compile. A subagent or a cloud agent that waits on one burns
its time and holds up everyone waiting on its report.

**Our answer.** We work on Roc the way we work on any project with several
agents, and that process changes quickly, so this section says only what's
particular to Roc. The orchestrating session runs the long release builds,
cross-compiles and the long gates, detached, where it can. Between edits, a
subagent or cloud agent uses shortcuts that buy about 90% confidence fast:
the dev backend (§9), `roc check` from the right root (§4), the quick
tests, and a single targeted plant. When its task asks for the repo's
verify, it runs that too (on the dev backend it takes minutes, not hours),
and its report says what it ran and which shortcuts it took. Either way,
the orchestrator runs the full verify again before anything merges.

The build cycle of §9 holds from the orchestrator's side too. A lane's
brief asks it to screen on the dev build and take its release measurements
once, at the end. Its report counts what it compiled: the release builds
with their times, and the dev builds. A lane that built the same tree
twice in release says why. The cache keys on content, not commits, so the
merge train's release tiers reuse the lane's builds whenever the merge
leaves an app's inputs as the lane had them.
