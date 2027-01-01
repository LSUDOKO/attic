# Evaluation

Written by `bun corpus/evaluate.ts` on 2027-01-01. Don't edit it by hand. How the programs were chosen: [corpus/README.md](../corpus/README.md).

- **Programs:** 30
- **Computer:** linux, 16 cores, emulators 8.5.3, Bun 1.4.4
- **Model:** claude-opus-5-6, through Claude Code on a laptop
- **Limits for each program:** 12 attempts or 5 minutes

| | Ordinary settings | Known fixes only | Full agent |
|---|---|---|---|
| `remembers` | 6 | 9 | 13 |
| `responds` | 13 | 15 | 12 |
| `starts` | 3 | 6 | 5 |
| `dead` | 8 | 0 | 0 |
| **Got as far as it could** | 13 | 17 | 22 |

"As far as it could" is `responds` for the 11 programs that have nothing to save, and `remembers` for the other 19.

## Every program

| Program | Kind | Ordinary settings | Known fixes only | Full agent | Goal | Attempts | Seconds |
|---|---|---|---|---|---|---|---|
| FreeDOS Edit | editor | remembers | remembers | remembers | remembers | 2 | 62 |
| MSEDIT | editor | responds | responds | responds | remembers | 3 | 47 |
| FED | editor | dead | responds | remembers | remembers | 4 | 65 |
| TDE (Thomson-Davis Editor) | editor | remembers | remembers | remembers | remembers | 1 | 30 |
| e3 | editor | remembers | remembers | remembers | remembers | 1 | 26 |
| Pico | editor | dead | remembers | remembers | remembers | 2 | 27 |
| freemacs | editor | starts | starts | starts | remembers | 8 | 208 |
| elvis | editor | remembers | remembers | remembers | remembers | 1 | 30 |
| mbedit - Multi platform editor | editor | responds | responds | responds | remembers | 7 | 195 |
| OSPlus Text Editor | editor | remembers | remembers | remembers | remembers | 1 | 31 |
| setedit | editor | dead | remembers | remembers | remembers | 2 | 63 |
| MinEd | editor | dead | remembers | remembers | remembers | 2 | 32 |
| DOS Navigator 2 | tool | responds | responds | remembers | remembers | 3 | 97 |
| Doszip Commander | tool | responds | responds | remembers | remembers | 2 | 40 |
| PasswordBox | tool | dead | starts | starts | remembers | 12 | 56 |
| FoxCalc | tool | dead | responds | responds | responds | 2 | 4 |
| Bywater BASIC | tool | remembers | remembers | remembers | remembers | 1 | 34 |
| powerpaint | tool | starts | starts | starts | remembers | 1 | 8 |
| sudoku86 | game | responds | responds | responds | responds | 1 | 4 |
| FancyMines | game | dead | starts | starts | responds | 2 | 8 |
| hangman | game | responds | responds | responds | responds | 1 | 4 |
| Eliza | game | responds | responds | responds | responds | 1 | 3 |
| Bolitaire | game | dead | starts | responds | responds | 3 | 14 |
| NetHack | game | responds | responds | remembers | remembers | 3 | 93 |
| GNU Chess | game | responds | responds | responds | remembers | 1 | 3 |
| Senet | game | responds | responds | responds | responds | 1 | 5 |
| Vitetris | game | responds | responds | responds | responds | 1 | 5 |
| Four in a row | game | responds | responds | responds | responds | 1 | 4 |
| INVADERS | game | responds | responds | responds | responds | 1 | 7 |
| zmiy | game | starts | starts | starts | responds | 1 | 7 |

## Where it fell short

| Program | Reached | Why it stopped | What was seen | What the model said |
|---|---|---|---|---|
| MSEDIT | responds | nothing left to try | No file on the disk changed. | This looks like an unfinished version of the editor: you can type in it, but the usual keys for the menus and for saving did nothing, and its help key only says "Not implemented yet. Sorry!". I found no way to save a text with the keyboard, and changing the computer's settings is unlikely to add a missing feature. |
| freemacs | starts | time limit | The keys for making a record stopped working at step 5. | - |
| mbedit - Multi platform editor | responds | time limit | The program did not run long enough to type anything. | - |
| PasswordBox | starts | attempt limit | The keys for making a record stopped working at step 4. | - |
| powerpaint | starts | nothing left to try | - | This is a drawing program that seems to be used only with the mouse, and its buttons show no tool for writing text. The check needs typed words to be saved and found again, and I can only press keys, so there is nothing useful left for me to try; someone should test drawing and saving a picture by hand. |
| FancyMines | starts | nothing left to try | FancyMiner v1.00 Copyright (C) Mateusz Viste 2010 | This is a Minesweeper-style picture game that now gets past its earlier start-up error, but I see no sign that it has a place to type in and save a record. Winning a game can't be planned as fixed key presses, so I have no honest save-and-reopen test to suggest; someone should try playing it by hand. |
| GNU Chess | responds | nothing left to try | Enter Level: | The chess game starts and reacts to keys, and I see nothing that needs repairing. As far as I know it saves only chess moves and clock times, not words you type, so the usual test of saving a note and finding it again doesn't fit, and saving remains untested. |
| zmiy | starts | nothing left to try | SCORE: 0                          LEVEL: 1                            SPEED: 1 | This looks like a snake game, and it already starts and shows its score line. There is no sign that it saves names or scores, so I see no record to make and find again after a restart. |
