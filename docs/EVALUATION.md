# Evaluation

Written by `bun corpus/evaluate.ts` on 2026-12-27. Don't edit it by hand. How the programs were chosen: [corpus/README.md](../corpus/README.md).

- **Programs:** 30
- **Computer:** linux, 4 cores, emulators 8.5.3, Bun 1.4.5
- **Model:** not run. There was no model to use
- **Limits for each program:** 12 attempts or 5 minutes

| | Ordinary settings | Known fixes only | Full agent |
|---|---|---|---|
| `remembers` | 1 | 1 | not run |
| `responds` | 14 | 14 | not run |
| `starts` | 5 | 5 | not run |
| `dead` | 10 | 10 | not run |
| **Got as far as it could** | 8 | 8 | not run |

"As far as it could" is `responds` for the 11 programs that have nothing to save, and `remembers` for the other 19.

## Every program

| Program | Kind | Ordinary settings | Known fixes only | Full agent | Goal | Attempts | Seconds |
|---|---|---|---|---|---|---|---|
| FreeDOS Edit | editor | responds | responds | not run | remembers | 1 | 11 |
| MSEDIT | editor | responds | responds | not run | remembers | 1 | 17 |
| FED | editor | dead | dead | not run | remembers | 5 | 4 |
| TDE (Thomson-Davis Editor) | editor | responds | responds | not run | remembers | 1 | 3 |
| e3 | editor | starts | starts | not run | remembers | 1 | 3 |
| Pico | editor | dead | dead | not run | remembers | 6 | 5 |
| freemacs | editor | starts | starts | not run | remembers | 4 | 91 |
| elvis | editor | responds | responds | not run | remembers | 1 | 33 |
| mbedit - Multi platform editor | editor | responds | responds | not run | remembers | 1 | 4 |
| OSPlus Text Editor | editor | starts | starts | not run | remembers | 1 | 6 |
| setedit | editor | dead | dead | not run | remembers | 7 | 6 |
| MinEd | editor | dead | dead | not run | remembers | 5 | 4 |
| DOS Navigator 2 | tool | starts | starts | not run | remembers | 1 | 6 |
| Doszip Commander | tool | dead | dead | not run | remembers | 5 | 14 |
| PasswordBox | tool | dead | dead | not run | remembers | 5 | 4 |
| FoxCalc | tool | dead | dead | not run | responds | 5 | 4 |
| Bywater BASIC | tool | remembers | remembers | not run | remembers | 1 | 25 |
| powerpaint | tool | dead | dead | not run | remembers | 5 | 31 |
| sudoku86 | game | responds | responds | not run | responds | 1 | 4 |
| FancyMines | game | dead | dead | not run | responds | 5 | 5 |
| hangman | game | responds | responds | not run | responds | 1 | 3 |
| Eliza | game | responds | responds | not run | responds | 1 | 3 |
| Bolitaire | game | dead | dead | not run | responds | 5 | 4 |
| NetHack | game | responds | responds | not run | remembers | 1 | 6 |
| GNU Chess | game | responds | responds | not run | remembers | 1 | 3 |
| Senet | game | responds | responds | not run | responds | 1 | 3 |
| Vitetris | game | responds | responds | not run | responds | 1 | 3 |
| Four in a row | game | responds | responds | not run | responds | 1 | 4 |
| INVADERS | game | responds | responds | not run | responds | 1 | 6 |
| zmiy | game | starts | starts | not run | responds | 1 | 6 |

## Where it fell short

| Program | Reached | Why it stopped | What was seen |
|---|---|---|---|
| FreeDOS Edit | responds | nothing left to try | No file on the disk changed. |
| MSEDIT | responds | nothing left to try | The program ended before the record could be read. |
| FED | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| TDE (Thomson-Davis Editor) | responds | no way to check saving | Cursor keys move.  Enter selects file or new directory |
| e3 | starts | nothing left to try | FILENAME: |
| Pico | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| freemacs | starts | nothing left to try | The keys for making a record stopped working at step 5. |
| elvis | responds | nothing left to try | The word was not on the screen after the restart. |
| mbedit - Multi platform editor | responds | no way to check saving | *** reading macro file ***                 - mbedit V8.64 - 06.04.06 - M.Braun |
| OSPlus Text Editor | starts | nothing left to try | F2 Save  F3 Open  Alt-F3 Close  F5 Zoom  F6 Next  F10 Menu |
| setedit | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| MinEd | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| DOS Navigator 2 | starts | nothing left to try | Dos Navigator /2 Open Source  2.14 beta/D32  Based on DN by RIT Labs |
| Doszip Commander | dead | nothing left to try | F1 Help  F2 Ren  F3 View  F4 Edit  F5 Copy  F6 Move  F7 Mkdir  F8 Del  F10 Exit |
| PasswordBox | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| FoxCalc | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| powerpaint | dead | nothing left to try | The screen stayed empty, or it stopped answering. |
| FancyMines | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| Bolitaire | dead | nothing left to try | Load error: no DPMI - Get csdpmi*b.zip |
| NetHack | responds | no way to check saving | Who are you? 2 |
| GNU Chess | responds | no way to check saving | Enter Level: |
| zmiy | starts | nothing left to try | SCORE: 0                          LEVEL: 1                            SPEED: 1 |
