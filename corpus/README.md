# Corpus

30 DOS programs that Attic is measured on. `programs.json` holds each one's source, exact commit, licence, checksum and the keys that save something in it. **The programs themselves are never in this repo.**

```bash
bun corpus/download.ts     # into corpus/files, about 41 MB, needs git and gitlab.com
bun corpus/evaluate.ts     # runs them all and writes docs/EVALUATION.md
bun corpus/evaluate.ts eliza mined   # tries only these, and writes nothing
```

## How they were chosen

On December 27, 2026, **before Attic had run any of them**:

- From the packages of the FreeDOS project, because each one states its licence in a file (`licenceFrom`). The licence is copied from there word for word.
- Programs with a screen of their own: 12 editors, 6 tools and 12 games.
- Programs that can only start with a file name after them were left out. Attic can't give one yet.
- The list doesn't change after a result. If a program is replaced, say so here.

## The way to save

11 programs have a `plan`: the keys that write something and find it again. They were written from each program's documentation, menus or well-known keys, also before the first run, so some may be wrong. A wrong plan counts against Attic. Plans aren't corrected after a run without saying so here.

**Corrected after the first run, on December 27, 2026.** The first run is in the history of `docs/EVALUATION.md` (1 program reached `remembers`). From the second run on, the numbers are no longer blind, because we had seen how these programs behave:

- `edit-freedos`: opens a new window first. The old keys typed into nothing.
- `msedit`: picks Save As by its letter. The old keys counted menu lines.
- `setedit`: closes its two welcome windows first.
- `ospedit`, `e3` and `tde`: new plans. They had none.

The engine and the known fixes were also changed after the first run, because of what it showed. The pull request that changed this file lists how.

**Changed on January 1, 2027, before the model column was measured.** We first watched a real model work on `fed`, `mbedit`, `doszip`, `gnuchess`, `nethack` and `bolitare`. After that we told it two rules that only the code knew (the word may not be in the keys that reopen the record, and the name of a file proves nothing), and a second question now says which rule the first answer broke. The second rule came straight from what we saw in `doszip`. So that column isn't blind either. The keys for saving were not touched. Three runs before the published one were stopped or crashed before the end, one of them at 16 of 30 because the disk was full. Their rows are not used. In those, FreeDOS Edit failed with ordinary settings and with known fixes, and in the published run it passed.

`savesNothing` marks games and a calculator that have nothing for a person to save. They can reach `responds` at most.
