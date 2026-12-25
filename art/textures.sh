#!/bin/zsh
# Fetches CC0 materials from polyhaven.com and packs each into two small images in public/tex:
#   <name>_c.webp  colour
#   <name>_n.webp  normal x, normal y, roughness
# usage: art/textures.sh <work folder>
set -e
work=${1:?work folder}; out=${0:a:h}/../public/tex; mkdir -p $work $out
# name  asset  size  mode (keep: own colours, tint: greyscale to be coloured by the map, lift: brightened)
sets=(
  "asphalt asphalt_02 1024 keep" "conc concrete_wall_007 1024 keep" "slab concrete_floor_worn_001 1024 keep"
  "brick factory_brick 1024 keep" "paint blue_metal_plate 1024 tint" "sheet corrugated_iron_02 512 tint"
  "plank weathered_planks 1024 keep" "tiles clay_roof_tiles_02 1024 keep" "plaster painted_plaster_wall 1024 tint"
  "ruin damaged_plaster 1024 keep" "paver pavement_03 1024 keep" "plate metal_plate 512 tint"
  "rust rusty_metal_02 512 keep" "ground sandy_gravel 1024 keep" "check floor_tiles_06 512 keep" "shutter painted_metal_shutter 512 tint"
  "stone castle_brick_07 1024 keep" "oldstone rock_tile_floor 1024 keep" "grass leafy_grass 1024 lift" "tfloor worn_tile_floor 1024 lift"
)
one() {
  local n=$1 a=$2 s=$3 mode=$4 base=https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$2
  for k in diff nor_gl rough; do [ -s $work/$n-$k.jpg ] || curl -sf --max-time 60 $base/${a}_${k}_1k.jpg -o $work/$n-$k.jpg || echo "missing $a $k"; done
  if [ $mode = tint ]; then
    # Even out the brightness so the map's own colour decides how it looks.
    magick $work/$n-diff.jpg -resize ${s}x$s -colorspace Gray -normalize +level 52%,96% -colorspace sRGB $work/$n-c.png
  elif [ $mode = lift ]; then magick $work/$n-diff.jpg -resize ${s}x$s -level 0%,58% -modulate 100,140 $work/$n-c.png
  else magick $work/$n-diff.jpg -resize ${s}x$s $work/$n-c.png; fi
  magick $work/$n-nor_gl.jpg -resize ${s}x$s -set colorspace RGB -channel R -separate +channel $work/$n-x.png
  magick $work/$n-nor_gl.jpg -resize ${s}x$s -set colorspace RGB -channel G -separate +channel $work/$n-y.png
  magick $work/$n-rough.jpg -resize ${s}x$s -set colorspace RGB -channel R -separate +channel $work/$n-r.png
  magick $work/$n-x.png $work/$n-y.png $work/$n-r.png -set colorspace sRGB -combine $work/$n-n.png
  cwebp -quiet -q 80 -sharp_yuv $work/$n-c.png -o $out/${n}_c.webp
  cwebp -quiet -q 84 -sharp_yuv $work/$n-n.png -o $out/${n}_n.webp
}
for s in $sets; do one ${=s} & done; wait
