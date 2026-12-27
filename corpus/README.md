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

8 programs have a `plan`: the keys that write something and find it again. They were written from each program's documentation, menus or well-known keys, also before the first run, so some may be wrong. A wrong plan counts against Attic. Plans aren't corrected after a run without saying so here.

`savesNothing` marks games and a calculator that have nothing for a person to save. They can reach `responds` at most.
