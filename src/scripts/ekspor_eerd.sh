#!/bin/sh
# Export every page of docs/eerd/eerd.drawio to PNG with the draw.io desktop CLI.
D="${DRAWIO:-$LOCALAPPDATA/Programs/draw.io/draw.io.exe}"
i=1
for n in eerd-utuh pihak transaksi mutasi-stok; do
  "$D" -x -f png --scale 2 -b 20 -p $i -o docs/eerd/png/$n.png docs/eerd/eerd.drawio >/dev/null 2>&1 || exit 1
  i=$((i+1))
done
ls docs/eerd/png
