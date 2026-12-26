#!/bin/zsh
# Fetches CC0 sound packs and turns the chosen sounds into small mono Opus files in public/sfx:
#   <set>-<n>.webm, numbered from 0, as listed in src/audio/samples.ts
# usage: art/sounds.sh <work folder>    (FFMPEG=/path/to/ffmpeg when the system one is missing)
set -e
work=${1:?work folder}; out=${0:a:h}/../public/sfx; ff=${FFMPEG:-ffmpeg}; mkdir -p $work $out
ua='Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36'

# Kenney hands out a signed link per download, and only to a visitor holding the page's cookie.
kenney() {
  local slug=$1 dir=$work/$1 jar=$work/kenney.jar
  [ -d $dir ] && return
  curl -sf -A $ua -c $jar -b $jar -o /dev/null https://kenney.nl/assets/$slug
  local link=$(curl -sf -A $ua -c $jar -b $jar -H "Referer: https://kenney.nl/assets/$slug" \
    https://kenney.nl/download-link/$(printf assets/%s $slug | xxd -p | tr -d '\n') | sed -E 's/.*"url":"([^"]+)".*/\1/; s#\\/#/#g')
  curl -sfL -A $ua "$link" -o $dir.zip && unzip -q -o $dir.zip -d $dir
}

# Both channels averaged (summing them would clip), silence before the sound cut, 48 kHz Opus.
# Optional: a filter to run first.
mono='pan=mono|c0=0.5*c0+0.5*c1'
one() { $ff -v error -y -i $1 -af "$mono,${3:+$3,}silenceremove=start_periods=1:start_threshold=-50dB,aresample=48000" -c:a libopus -b:a 48k $2; }

kenney impact-sounds
k=$work/impact-sounds/Audio
for i in 0 1 2 3 4; do
  one $k/footstep_concrete_00$i.ogg $out/step-concrete-$i.webm
  one $k/footstep_wood_00$i.ogg $out/step-wood-$i.webm
  # Grass rustles on for most of a second; a step needs only its start.
  one $k/footstep_grass_00$i.ogg $out/step-grass-$i.webm 'atrim=0:0.38,afade=t=out:st=0.22:d=0.16'
  one $k/footstep_snow_00$i.ogg $out/step-gravel-$i.webm 'asetrate=44100*0.9'
  # A boot on sheet steel: the concrete step for the heel, a light plate hit for the ring of the metal.
  $ff -v error -y -i $k/footstep_concrete_00$i.ogg -i $k/impactPlate_light_00$i.ogg -filter_complex \
    "[0]${mono}[heel];[1]${mono},volume=0.4,atrim=0:0.3,afade=t=out:st=0.12:d=0.18[ring];[heel][ring]amix=inputs=2:normalize=0,aresample=48000" \
    -c:a libopus -b:a 48k $out/step-metal-$i.webm
  one $k/impactSoft_heavy_00$i.ogg $out/land-$i.webm 'atrim=0:0.4,afade=t=out:st=0.25:d=0.15'
done
ls $out | wc -l
