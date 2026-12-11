#!/usr/bin/env bash
# Usage: scripts/sandbox/run.sh scripts/readme-images.sh [capture [name...]|compose]   -> images/*.png (tracked)
# `capture` opens the showcase ports in real VS Code at two device pixels per CSS pixel and saves the windows to
# screenshots/readme/raw/ (JOBS sessions at a time, default 6, about ten minutes; more than that at once and
# Chromium runs out of the container's shared memory and the captures come out blank); with names, only those. `compose` crops the captures by line number and draws the labels. No argument does both.
# Run it in the sandbox: the fonts, the servers and the geometry below are the image's. The pictures are set in
# Geist Mono (free, and as wide as JetBrains Mono, so the geometry is the same for both). Since 1.10 its coding
# ligatures are the stylistic set ss11, which the capture settings turn on.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RAW="$ROOT/screenshots/readme/raw"
OUT="$ROOT/images"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# An editor with nothing around the code: no line numbers, indent guides, rulers, minimap, cursor, scrollbar,
# lenses, hints or squiggles (the pictures show parts of files, so a line number says nothing). The screens are taller
# than the lines we keep, so a notification in the window's corner never lands on them. The C# extension opens the
# Output panel over the bottom third of its window: keep that port's lines in the top half (compose checks).
CLEAN='"scm.diffDecorations": "none", "editor.fontLigatures": "\u0027ss11\u0027", "editor.lineNumbers": "off", "editor.glyphMargin": false, "editor.folding": false,
  "editor.guides.indentation": false, "editor.guides.bracketPairs": false, "editor.rulers": [],
  "editor.minimap.enabled": false, "editor.stickyScroll.enabled": false, "editor.renderLineHighlight": "none",
  "editor.cursorBlinking": "solid", "workbench.colorCustomizations": {"editorCursor.foreground": "#00000000"},
  "editor.selectionHighlight": false, "editor.inlayHints.enabled": "off", "editor.codeLens": false,
  "editor.links": false, "editor.lightbulb.enabled": "off", "breadcrumbs.enabled": false,
  "workbench.statusBar.visible": false, "workbench.activityBar.location": "hidden",
  "editor.scrollbar.vertical": "hidden", "editor.overviewRulerBorder": false,
  "editor.hideCursorInOverviewRuler": true, "window.commandCenter": false,
  "files.watcherExclude": {"**": true}, "python.analysis.typeCheckingMode": "off",'

FONT="\"'Geist Mono', monospace\""  # a JSON string, as shot.sh's FONT_FAMILY wants it

# <name> <wait s> <theme> <port> <file> [screen]: a fixed wait, long enough for the language server's first answer
CAPTURES='python 45 Serpentine_Dark python src/linkcheck/check.py
python-dark-modern 45 Default_Dark_Modern python src/linkcheck/check.py
python-fetch 45 Serpentine_Dark python src/linkcheck/fetch.py
typescript 75 Serpentine_Dark typescript src/check.ts
tsx 75 Serpentine_Dark web src/App.tsx 2700x5600
javascript 75 Serpentine_Dark javascript src/check.js
rust 270 Serpentine_Dark rust src/main.rs
go 120 Serpentine_Dark go main.go
java 210 Serpentine_Dark java src/main/java/com/example/linkcheck/Check.java
csharp 210 Serpentine_Dark csharp Program.cs 2700x5600
c 330 Serpentine_Dark c src/check.c
cpp 330 Serpentine_Dark cpp src/check.cpp
php 100 Serpentine_Dark php src/Check.php
ruby 100 Serpentine_Dark ruby lib/linkcheck/check.rb
elixir 75 Serpentine_Dark elixir lib/linkcheck.ex'

capture() {  # [name...]: all of CAPTURES, or the named ones
  local display=20 name wait theme port file screen
  node "$ROOT/scripts/build.js" >/dev/null
  while read -r name wait theme port file screen; do
    display=$(( display + 1 ))
    [ "$#" -eq 0 ] || [[ " $* " == *" $name "* ]] || continue
    while [ "$(jobs -rp | wc -l)" -ge "${JOBS:-6}" ]; do sleep 0.5; done
    DISPLAY_NUM="$display" WAIT="$wait" WAIT_EXACT=1 THEME="${theme//_/ }" FOLDER="$ROOT/samples/$port" SCALE=2 \
      RESIZE= ZOOM=0 SKIP_BUILD=1 SCREEN="${screen:-2700x4800}" SETTINGS="$CLEAN" FONT_FAMILY="$FONT" \
      "$ROOT/scripts/shot.sh" "readme/raw/$name" "$ROOT/samples/$port/$file" &
  done <<<"$CAPTURES"
  wait
}

# Geometry of a capture, in device pixels (font 15px, line height 24px, SCALE=2, the settings above): the editor's
# first line starts at y=126, lines are 48 tall, characters 18 wide, and column 0 of the code is at x=628.
LINE_Y=126; LINE_H=48; CHAR_W=18; CODE_X=628
CROP_X=620; CROP_W=1688; PAD=56  # every image is CROP_W + 2*PAD = 1800 wide (900 CSS pixels); 93 columns fit
BG='#1F1F1F'; EDGE='#333333'; RADIUS=20
MONO="$(fc-match -f '%{file}' 'Geist Mono')"
SANS="$(fc-match -f '%{file}' 'Inter:medium')"
SANS_BOLD="$(fc-match -f '%{file}' 'Inter:semibold')"

lines() {  # <capture> <first line> <last line> <out> [columns]: those lines of the code, padded
  local height
  height="$(identify -format '%h' "$RAW/$1.png")"
  [ $(( LINE_Y + $3 * LINE_H )) -le $(( height / 2 )) ] || [ "$1" != csharp ] || {
    echo "csharp: line $3 is in the bottom half of the window, where the Output panel opens" >&2; exit 1; }
  local width=$(( CODE_X - CROP_X + ${5:-0} * CHAR_W + 20 ))  # wider than usual when the longest line needs it
  [ "$width" -gt "$CROP_W" ] || width="$CROP_W"
  convert "$RAW/$1.png" -crop "${width}x$(( ($3 - $2 + 1) * LINE_H ))+$CROP_X+$(( LINE_Y + ($2 - 1) * LINE_H ))" \
    +repage -bordercolor "$BG" -border "$PAD" "$4"
}

card() {  # <in> <out>: round the corners and draw a hairline, so the picture holds its edge on a dark page
  local w h
  read -r w h < <(identify -format '%w %h\n' "$1")
  convert "$1" -alpha set \
    \( -size "${w}x${h}" xc:none -fill white -draw "roundrectangle 0,0 $((w - 1)),$((h - 1)) $RADIUS,$RADIUS" \) \
    -compose DstIn -composite -compose Over \
    -fill none -stroke "$EDGE" -strokewidth 2 -draw "roundrectangle 1,1 $((w - 2)),$((h - 2)) $RADIUS,$RADIUS" \
    -strip -define png:compression-level=9 "$2"
}

text_width() {  # <font> <size> <text>
  convert -font "$1" -pointsize "$2" label:"$3" -format '%w' info:
}

hero() {
  lines python 13 44 "$TMP/hero.png"
  card "$TMP/hero.png" "$OUT/hero.png"
}

language() {  # <capture> <first line> <last line> [columns of the longest line, when over 93]
  lines "$1" "$2" "$3" "$TMP/$1.png" "${4:-}"
  card "$TMP/$1.png" "$OUT/$1.png"
}

compare() {  # the same lines under Dark Modern and Serpentine, one above the other
  local name title colour
  while IFS='|' read -r name title colour; do
    lines "$name" 47 65 "$TMP/$name-code.png"
    convert -size "$(( CROP_W + 2 * PAD ))x76" xc:'#181818' -font "$SANS_BOLD" -pointsize 30 -fill "$colour" \
      -gravity west -annotate "+$(( PAD + CODE_X - CROP_X ))+0" "$title" "$TMP/$name-code.png" -append "$TMP/$name-pane.png"
    card "$TMP/$name-pane.png" "$TMP/$name-card.png"
  done <<'PANES'
python-dark-modern|Default Dark Modern|#9D9D9D
python|Serpentine Dark|#E6E6E6
PANES
  convert "$TMP/python-dark-modern-card.png" \( -size 10x28 xc:none \) "$TMP/python-card.png" \
    -background none -append -strip -define png:compression-level=9 "$OUT/compare.png"
}

ownership() {  # lines 28-40 of check.py with each ownership step named in its own colour
  local first=28 top=92 size=27 draw=() label colour x y w
  lines python "$first" 40 "$TMP/own.png"
  convert "$TMP/own.png" -background "$BG" -gravity north -splice "0x$top" +gravity "$TMP/own.png"
  col_x() { echo $(( CODE_X - CROP_X + PAD + $1 * CHAR_W )); }
  # types on line 28: <first column> <length> <colour> <label>, written above the name with a tick down to it
  while IFS='|' read -r start length colour label; do
    w="$(text_width "$SANS" "$size" "$label")"
    x=$(( $(col_x "$start") + length * CHAR_W / 2 ))
    y=$(( top + PAD - 34 ))
    draw+=(-fill "$colour" -stroke none -annotate "+$(( x - w / 2 ))+$y" "$label"
      -stroke "$colour" -strokewidth 2 -draw "line $x,$(( y + 12 )) $x,$(( top + PAD + 4 ))")
  done <<'TYPES'
22|4|#9E7064|standard library
36|6|#BB8E7F|your project
47|6|#E1A691|this file
TYPES
  # calls: <line> <column the line ends at> <colour> <label>, written after the line like a trailing note
  while IFS='|' read -r line end colour label; do
    x="$(col_x $(( end + 2 )))"
    y=$(( top + PAD + (line - first) * LINE_H + LINE_H / 2 ))
    draw+=(-stroke "$colour" -strokewidth 2 -draw "line $x,$y $(( x + 54 )),$y"
      -fill "$colour" -stroke none -annotate "+$(( x + 72 ))+$(( y + 9 ))" "$label")
  done <<'CALLS'
33|37|#61B18F|your project
34|47|#4D9376|standard library
40|36|#71D1A8|this file
CALLS
  convert "$TMP/own.png" -font "$SANS" -pointsize "$size" "${draw[@]}" "$TMP/own.png"
  card "$TMP/own.png" "$OUT/ownership.png"
}

families() {  # one example per colour family (colours: the palette table in docs/DESIGN.md)
  local size=30 cell=562 row=124 draw=() i=0 x y colour examples label
  while IFS='|' read -r colour examples label; do
    x=$(( PAD + CODE_X - CROP_X + (i % 3) * cell ))
    y=$(( PAD + 46 + (i / 3) * row ))
    draw+=(-font "$MONO" -pointsize "$size" -fill "$colour" -annotate "+$x+$y" "$examples"
      -font "$SANS" -pointsize 26 -fill '#8E8F90' -annotate "+$x+$(( y + 42 ))" "$label")
    i=$(( i + 1 ))
  done <<'FAMILIES'
#71D1A8|check  read_text  len|functions and methods
#E1A691|Report  Path  int|classes and types
#D3BE67|root  prober|parameters
#5CC6DB|"utf-8"  'ok'|strings
#9AA5E6|8  True  MAX_CONCURRENCY|numbers and constants
#C681B4|if  for  return  await|control flow
#9D86C4|__name__  format!  T|dunders, macros, type parameters
#839B9D|asyncio  linkcheck.parse|modules
#747A87|def  class  import  from|declaration and import keywords
FAMILIES
  convert -size "$(( CROP_W + 2 * PAD ))x$(( 2 * PAD + 3 * row - 12 ))" xc:"$BG" "${draw[@]}" "$TMP/families.png"
  card "$TMP/families.png" "$OUT/families.png"
}

compose() {
  mkdir -p "$OUT"
  hero
  ownership
  compare
  families
  language python-fetch 44 64
  language typescript 21 43
  language tsx 84 104
  language javascript 26 53
  language rust 13 34
  language go 39 74
  language java 42 69
  language csharp 22 46
  language c 47 82
  language cpp 38 61
  language php 8 31
  language ruby 37 49
  language elixir 24 46
  ls -l "$OUT"
}

case "${1:-all}" in
  capture) shift; capture "$@" ;;
  compose) compose ;;
  all) capture; compose ;;
  *) echo "usage: $0 [capture [name...]|compose]" >&2; exit 2 ;;
esac
