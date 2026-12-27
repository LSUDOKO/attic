# Evaluation

Written by `bun corpus/evaluate.ts` on 2026-12-27. Don't edit it by hand. How the programs were chosen: [corpus/README.md](../corpus/README.md).

- **Programs:** 30
- **Computer:** linux, 4 cores, emulators 8.5.3, Bun 1.4.5
- **Model:** not run. There was no model to use
- **Limits for each program:** 12 attempts or 5 minutes

| | Ordinary settings | Known fixes only | Full agent |
|---|---|---|---|
| `remembers` | 5 | 8 | not run |
| `responds` | 14 | 16 | not run |
| `starts` | 3 | 6 | not run |
| `dead` | 8 | 0 | not run |
| **Got as far as it could** | 12 | 16 | not run |

"As far as it could" is `responds` for the 11 programs that have nothing to save, and `remembers` for the other 19.

## Every program

| Program | Kind | Ordinary settings | Known fixes only | Full agent | Goal | Attempts | Seconds |
|---|---|---|---|---|---|---|---|
| FreeDOS Edit | editor | responds | responds | not run | remembers | 1 | 16 |
| MSEDIT | editor | responds | responds | not run | remembers | 1 | 13 |
| FED | editor | dead | responds | not run | remembers | 2 | 7 |
| TDE (Thomson-Davis Editor) | editor | remembers | remembers | not run | remembers | 1 | 28 |
| e3 | editor | remembers | remembers | not run | remembers | 1 | 25 |
| Pico | editor | dead | remembers | not run | remembers | 2 | 27 |
| freemacs | editor | starts | starts | not run | remembers | 4 | 103 |
| elvis | editor | remembers | remembers | not run | remembers | 1 | 29 |
| mbedit - Multi platform editor | editor | responds | responds | not run | remembers | 1 | 4 |
| OSPlus Text Editor | editor | remembers | remembers | not run | remembers | 1 | 31 |
| setedit | editor | dead | remembers | not run | remembers | 2 | 61 |
| MinEd | editor | dead | remembers | not run | remembers | 2 | 32 |
| DOS Navigator 2 | tool | responds | responds | not run | remembers | 1 | 6 |
| Doszip Commander | tool | responds | responds | not run | remembers | 1 | 3 |
| PasswordBox | tool | dead | starts | not run | remembers | 2 | 4 |
| FoxCalc | tool | dead | responds | not run | responds | 2 | 4 |
| Bywater BASIC | tool | remembers | remembers | not run | remembers | 1 | 34 |
| powerpaint | tool | starts | starts | not run | remembers | 1 | 8 |
| sudoku86 | game | responds | responds | not run | responds | 1 | 4 |
| FancyMines | game | dead | starts | not run | responds | 2 | 8 |
| hangman | game | responds | responds | not run | responds | 1 | 4 |
| Eliza | game | responds | responds | not run | responds | 1 | 3 |
| Bolitaire | game | dead | starts | not run | responds | 2 | 9 |
| NetHack | game | responds | responds | not run | remembers | 1 | 6 |
| GNU Chess | game | responds | responds | not run | remembers | 1 | 3 |
| Senet | game | responds | responds | not run | responds | 1 | 5 |
| Vitetris | game | responds | responds | not run | responds | 1 | 5 |
| Four in a row | game | responds | responds | not run | responds | 1 | 4 |
| INVADERS | game | responds | responds | not run | responds | 1 | 6 |
| zmiy | game | starts | starts | not run | responds | 1 | 6 |

## Where it fell short

| Program | Reached | Why it stopped | What was seen |
|---|---|---|---|
| FreeDOS Edit | responds | nothing left to try | No file on the disk changed. |
| MSEDIT | responds | nothing left to try | No file on the disk changed. |
| FED | responds | no way to check saving | - --d help (read only) - line 1 - col 1  - 0x54 (84) |
| freemacs | starts | nothing left to try | The keys for making a record stopped working at step 5. |
| mbedit - Multi platform editor | responds | no way to check saving | *** reading macro file ***                 - mbedit V8.64 - 06.04.06 - M.Braun |
| DOS Navigator 2 | responds | no way to check saving | F1 Help on help  Tab Next reference  ENTER Open  Esc Cancel  Alt-F1 Go back |
| Doszip Commander | responds | no way to check saving | F1 Help  F2 Ren  F3 View  F4 Edit  F5 Copy  F6 Move  F7 Mkdir  F8 Del  F10 Exit |
| PasswordBox | starts | nothing left to try | Choose a master password: |
| powerpaint | starts | nothing left to try | - |
| FancyMines | starts | nothing left to try | FancyMiner v1.00 Copyright (C) Mateusz Viste 2010 |
| Bolitaire | starts | nothing left to try | - |
| NetHack | responds | no way to check saving | Who are you? 2 |
| GNU Chess | responds | no way to check saving | Enter Level: |
| zmiy | starts | nothing left to try | SCORE: 0                          LEVEL: 1                            SPEED: 1 |
