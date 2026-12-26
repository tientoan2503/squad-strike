#!/bin/zsh
# Fetches free recordings (CC0, authors in README) and turns the chosen ones into small mono Opus files in public/sfx:
#   <set>-<n>.webm, numbered from 0, as listed in src/audio/samples.ts
# usage: art/sounds.sh <work folder>    (FFMPEG=/path/to/ffmpeg when the system one is missing)
set -e
work=${1:?work folder}; out=${0:a:h}/../public/sfx; ff=${FFMPEG:-ffmpeg}; mkdir -p $work $out
ua='Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36'

# Both channels averaged (summing them would clip), silence before the sound cut, 48 kHz Opus.
# Optional: a filter to run first.
mono='aformat=channel_layouts=stereo,pan=mono|c0=0.5*c0+0.5*c1'
# Same input, same bytes: a rerun leaves git with nothing to commit.
exact=(-fflags +bitexact -flags:a +bitexact)
one() { $ff -v error -y -i $1 -af "$mono,${3:+$3,}silenceremove=start_periods=1:start_threshold=-50dB,aresample=48000" $exact -c:a libopus -b:a 48k $2; }

# Fetches an archive once into the work folder and unpacks it there.
fetch() { [ -d $work/$1 ] || { curl -sfL -A $ua "$2" -o $work/$1.pack && mkdir -p $work/$1 && bsdtar -xf $work/$1.pack -C $work/$1; }; }

# Footsteps: boots recorded on each kind of ground, from freesound.org (all CC0, authors in README).
# Each recording is fetched once by its preview path there.
fs=(
  'concrete-walk|272/272253_4181170' 'concrete-run|272/272301_4181170'
  'tile-walk|272/272123_4181170' 'tile-run|272/272099_4181170'
  'wood-walk|273/273373_4181170' 'wood-run|273/273399_4181170'
  'carpet-run|271/271880_4181170'
  'rock-walk|558/558472_9250976' 'rock-run|558/558471_9250976' 'rock-jump|558/558477_9250976'
  'gravel|556/556002_9250976' 'grass|556/556042_9250976'
  'grate|398/398937_5993580' 'hollow-wood|459/459970_6253486' 'puddle|553/553238_5620304'
)
# Boots on the hollow steel floor of an old lift, one step per file: light ones for walking, deep ones for running and landing.
light=(778413 778414 778416 778417) deep=(778399 778400 778403 778404 778406 778408 778410 778411) landing=778401
mkdir -p $work/fs
for row in $fs; do
  IFS='|' read -r name at <<< $row
  [ -s $work/fs/$name.ogg ] || curl -sfL -A $ua https://cdn.freesound.org/previews/$at-hq.ogg -o $work/fs/$name.ogg
done
for id in $light $deep $landing; do
  [ -s $work/fs/metal-$id.ogg ] || curl -sfL -A $ua https://cdn.freesound.org/previews/${id[1,3]}/${id}_8927049-hq.ogg -o $work/fs/metal-$id.ogg
done

rm -f $out/(step|run|land)-*.webm(N)
# set | recording | seconds kept | where each step starts (s), read off the level envelope: steps without a click before
# them and near the recording's usual loudness. A land- set is one take, the heaviest footfall there, so a landing on
# the same ground always sounds the same.
cuts=(
  'step-concrete|concrete-walk|0.45|0.963 4.77 9.255 12.83 16.497 19.988 24.19 27.703'
  'run-concrete|concrete-run|0.3|0.777 3.89 6.668 9.035 10.995 13.03 15.793 17.435'
  'land-concrete|concrete-run|0.4|11.412'
  'step-tile|tile-walk|0.45|1.722 5.242 7.478 9.74 15.102 19.047 25.995 29.955'
  'run-tile|tile-run|0.31|4.593 6.9 9.595 11.943 14.255 16.6 18.933 22.108'
  'land-tile|tile-run|0.37|8.055'
  'step-wood|wood-walk|0.45|1.133 2.665 4.188 15.287 18.365 19.11 23.762 27.593'
  'run-wood|wood-run|0.32|2.22 4.42 6.598 8.842 10.367 11.91 13.86 15.455'
  'land-wood|wood-run|0.34|2.587'
  'step-soft|carpet-run|0.29|0.818 4.482 8.578 11.53 12.953 16.36 20.5 21.645'
  'land-soft|carpet-run|0.38|4.098'
  'step-stone|rock-walk|0.45|3.74 5.588 7.447 9.28 11.255 13.195 15.04 17.983'
  'run-stone|rock-run|0.32|1.133 3.71 5.622 8.652 12.17 13.32 15.215 17.465'
  'land-stone|rock-jump|0.5|4.96'
  'step-gravel|gravel|0.45|0.485 2.58 3.7 4.765 7.01 8.145 9.293 11.547'
  'land-gravel|gravel|0.5|25.88'
  'step-grass|grass|0.45|0.02 3.292 4.263 5.305 10.518 12.48 13.48 18.88'
  'land-grass|grass|0.5|44.93'
  'step-grate|grate|0.45|3.112 12.425 21.453 29.108 40.965 52.34 61.76 85.153'
  'land-grate|grate|0.5|64.707'
  'step-crate|hollow-wood|0.39|3.067 12.148 13.992 14.393 15.425 15.898 25.328 25.727'
  'land-crate|hollow-wood|0.5|16.345'
  'step-water|puddle|0.39|2.013 4.772 5.298 7.402 8.217 9.045 11.738'
  'land-water|puddle|0.5|10.352'
)
for row in $cuts; do
  IFS='|' read -r name src len starts <<< $row
  n=0
  for t in ${=starts}; do
    $ff -v error -y -ss $((t - 0.02)) -t $((len + 0.1)) -i $work/fs/$src.ogg -af "$mono,highpass=f=30,\
silenceremove=start_periods=1:start_threshold=-50dB:detection=peak,atrim=0:$len,\
afade=t=out:st=$((len * 0.5)):d=$((len * 0.5)),aresample=48000" $exact -c:a libopus -b:a 48k $out/$name-$n.webm
    n=$((n + 1))
  done
done
n=0; for id in $light; do one $work/fs/metal-$id.ogg $out/step-metal-$n.webm; n=$((n + 1)); done
n=0; for id in $deep; do one $work/fs/metal-$id.ogg $out/run-metal-$n.webm; n=$((n + 1)); done
one $work/fs/metal-$landing.ogg $out/land-metal-0.webm

# The Free Firearm Sound Library (CC0, opengameart.org): real guns, each heard near the shooter and from mid distance.
fetch firearms 'https://opengameart.org/sites/default/files/Prepared%20SFX%20Library.7z'
lib=$work/firearms/Prepared\ SFX\ Library
# Each file holds several shots apart; these are the moments they start (s), found with silencedetect at -40 dB.
# weapon | near file | shots | mid file | shots | seconds kept near, mid (slow guns keep their whole tail)
guns=(
  'ar|AK-47/C_28P|0.611 3.257 6.021 9.156|AK-47/C_31P|0.338 4.401|0.8 1.6'
  'smg|Carl Gustav M45/G_31P|0.310 3.501 6.728|Carl Gustav M45/G_20P|0.347 2.259 5.263|0.8 1.6'
  'pdw|PPSh/P_30P|0.956 4.366 8.221 11.400|PPSh/P_16P|0.292 5.251 9.047|0.8 1.6'
  'lmg|SKS/U_14P|3.577 6.755 10.211 13.291|SKS/U_19P|2.614 8.016 12.786|0.8 1.6'
  'br|Arisaka/E_25P|0.524 4.030|Arisaka/E_18P|0.359 4.486|1 1.6'
  'dmr|1917/B_24P|1.308 6.731|1917/B_16P|0.606 5.972|1.3 1.8'
  'sniper|Tikka/W_29P|0.577 5.665|Tikka/W_24P|0.754 5.377|1.8 2.2'
  'shotgun|Nova/O_21P|0.428 3.463|Nova/O_17P|0.691 3.704|1.1 1.6'
  'pistol|1911/A_42P|0.941 5.001|1911/A_34P|1.542 6.654|0.8 1.6'
  'turret|Ruger Mark III/R_35P|0.478 4.277|Ruger Mark III/R_30P|0.457 3.876|0.6 1.2'
)
# One shot each: near ones short, since the next shot cuts them anyway; mid ones keep their echo.
shot() {
  local n=0
  for t in ${=3}; do
    # Some shots have a faint click before them; start at the blast itself, keeping 4 ms ahead of it.
    $ff -v error -y -ss $((t - 0.03)) -t $(($4 + 0.25)) -i "$lib/$2.wav" -af "$mono,highpass=f=40,\
silenceremove=start_periods=1:start_threshold=-26dB:start_silence=0.004:detection=peak,atrim=0:$4,\
afade=t=out:st=$(($4 * 0.55)):d=$(($4 * 0.45)),aresample=48000" $exact -c:a libopus -b:a 56k $out/$1-$n.webm
    n=$((n + 1))
  done
}
rm -f $out/gun-*.webm
for row in $guns; do
  IFS='|' read -r w nf ns mf ms lens <<< $row
  shot gun-$w-near $nf "$ns" ${${=lens}[1]}
  shot gun-$w-far $mf "$ms" ${${=lens}[2]}
done
ls $out | wc -l
