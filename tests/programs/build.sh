#!/bin/sh
# Builds every version of shop.asm. Needs nasm. The .COM files are committed, so CI doesn't.
set -e
cd "$(dirname "$0")"
nasm -f bin shop.asm -o LEDGER.COM
for fault in TOOFAST FOLDER EMS LOWMEM ASK FREEZE NOSAVE BLANKS HIDDEN FILENAME QUITS SHELL; do
  nasm -f bin -D$fault shop.asm -o $fault.COM
done
for honest in DIRNAME LATE=54 HEADER ONQUIT KEEPOPEN CLOCK PANEL CURSOR; do
  nasm -f bin -D$honest shop.asm -o ${honest%%=*}.COM
done
nasm -f bin -DCLOCK -DASLEEP shop.asm -o ASLEEP.COM
nasm -f bin -DONQUIT -DSLOW shop.asm -o SLOWQUIT.COM
