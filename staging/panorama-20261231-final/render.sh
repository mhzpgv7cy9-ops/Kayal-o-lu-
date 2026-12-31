#!/bin/bash
set -euo pipefail
if ! command -v ffmpeg >/dev/null; then sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg; fi
cd staging/panorama-20261231-final
FF='ffmpeg -nostdin -hide_banner -loglevel error -y'
# fixed format 720p30 AAC, no protected music; archive labels at chapter boundaries
for i in 0 1 2 3 4; do dur=5; [ "$i" = 0 ] && dur=8; [ "$i" = 4 ] && dur=8; $FF -loop 1 -framerate 30 -i "card$i.png" -f lavfi -i anullsrc=r=48000:cl=stereo -t "$dur" -c:v libx264 -preset veryfast -crf 24 -threads 2 -pix_fmt yuv420p -g 60 -bf 0 -c:a aac -b:a 96k -movflags +faststart "c$i.mp4"; done
encode() { local in=$1 out=$2 dur=$3; $FF -i "$in" -t "$dur" -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30" -af "aresample=48000" -c:v libx264 -preset veryfast -crf 25 -maxrate 1000k -bufsize 2000k -threads 2 -pix_fmt yuv420p -g 60 -bf 0 -c:a aac -b:a 96k -ac 2 -movflags +faststart "$out"; }
encode p0.mp4 a0.mp4 173.7 &
encode p1.mp4 a1.mp4 164.9 &
encode p2.mp4 a2.mp4 404.7 &
encode p3.mp4 a3.mp4 351.2 &
wait
printf "file '%s'\n" c0.mp4 c2.mp4 a2.mp4 c1.mp4 a0.mp4 a1.mp4 c3.mp4 a3.mp4 c4.mp4 > sequence.txt
$FF -f concat -safe 0 -i sequence.txt -c copy -movflags +faststart Kayaliogluspor-Panorama-2026.mp4
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames,sample_rate -of json Kayaliogluspor-Panorama-2026.mp4
sha256sum Kayaliogluspor-Panorama-2026.mp4
$FF -i Kayaliogluspor-Panorama-2026.mp4 -f null -
