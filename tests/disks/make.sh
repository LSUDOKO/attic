#!/bin/sh
# Makes the disk images with mtools and dosfstools, so our reader is checked against someone else's writer.
set -e
cd "$(dirname "$0")"
T=$(mktemp -d)
cp ../programs/LEDGER.COM "$T/LEDGER.COM"
printf 'Kept by hand since 1994\r\n' > "$T/README.TXT"
seq 1 3000 > "$T/LONG.DAT"
export MTOOLS_SKIP_CHECK=1
make() { # name, KB, format command...
  name=$1; kb=$2; shift 2
  dd if=/dev/zero of="$T/$name.img" bs=1024 count="$kb" status=none
  "$@" "$T/$name.img" >/dev/null
  i="$T/$name.img"
  mmd -i "$i" ::SHOP ::SHOP/DATA
  # A deleted file and a gap, so later files are split across the disk.
  mcopy -i "$i" "$T/README.TXT" ::GONE.TXT
  mcopy -i "$i" "$T/LEDGER.COM" ::SHOP/LEDGER.COM
  mdel -i "$i" ::GONE.TXT
  mcopy -i "$i" "$T/LONG.DAT" ::SHOP/DATA/LONG.DAT
  mcopy -i "$i" "$T/README.TXT" ::README.TXT
  gzip -9nc "$i" > "$name.img.gz"
}
make floppy360 360 mkfs.fat -F 12 -n SHOPDISK
make floppy1440 1440 mkfs.fat -F 12 -n SHOPDISK
make disk16 9000 mkfs.fat -F 16 -s 1 -n SHOPDISK
(cd "$T" && mkdir "Dad's floppy" && cp floppy360.img "Dad's floppy/" && mkdir -p SHOP && cp LEDGER.COM SHOP/ && zip -q "$OLDPWD/image.zip" "Dad's floppy/floppy360.img" && zip -qr "$OLDPWD/folder.zip" SHOP README.TXT)
rm -r "$T"
