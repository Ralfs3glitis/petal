#!/bin/sh
# Regenerates every icon from design/*.svg. Needs rsvg-convert (Arch: librsvg, Debian/Ubuntu: librsvg2-bin).
set -eu
cd "$(dirname "$0")/.."
mkdir -p icons
rsvg-convert -w 192 -h 192 design/icon-full.svg -o icons/icon-192.png
rsvg-convert -w 512 -h 512 design/icon-full.svg -o icons/icon-512.png
cp icons/icon-512.png icons/icon-maskable-512.png
rsvg-convert -w 180 -h 180 design/icon-full.svg -o icons/apple-touch-icon.png
rsvg-convert -w 96 -h 96 design/badge.svg -o icons/badge-96.png
# Favicon: the same art with rounded corners
sed 's/<rect width="512" height="512"/<rect width="512" height="512" rx="112"/' design/icon-full.svg > icons/icon.svg
echo "icons done"
