#!/usr/bin/env python3
"""Offline fallback with real FFmpeg and wrapper that *forbids* all drawtext calls.
Pass source media directory containing licensed manifest and clips."""
import hashlib,json,os,pathlib,shutil,subprocess,sys,tempfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
MEDIA=pathlib.Path(sys.argv[1]).resolve()
FF=shutil.which('ffmpeg');PROBE=shutil.which('ffprobe')
assert FF and PROBE
with tempfile.TemporaryDirectory() as d:
    d=pathlib.Path(d);src=d/'src';base=d/'cache';base.mkdir();shutil.copytree(ROOT/'desktop-playout',src)
    wrapper=d/'no-drawtext';wrapper.write_text('#!/usr/bin/env python3\nimport os,sys,subprocess\nargs=sys.argv[1:]\nff='+repr(FF)+'\nif "-filters" in args:\n p=subprocess.run([ff]+args,capture_output=True,text=True); print("\\n".join(x for x in p.stdout.splitlines() if "drawtext" not in x and "subtitles" not in x and " ass " not in x)); sys.exit(p.returncode)\nassert not any("drawtext" in x for x in args),args\nos.execv(ff,[ff]+args)\n');wrapper.chmod(0o700)
    # Isolated test copy uses wrapper, never touches system FFmpeg or production cache.
    p=src/'kayalicast24.pl';s=p.read_text();s=s.replace('sub find_ffmpeg {','sub find_ffmpeg { return '+repr(str(wrapper))+';');p.write_text(s)
    manifest=json.loads((MEDIA/'ks-tv-playout-manifest.json').read_text());(base/'programmes.json').write_text(json.dumps(manifest));
    for clip in manifest['clips']:
        shutil.copy(MEDIA/clip['name'],base/clip['name'])
    shutil.copy(MEDIA/'ks-tv-playout-logo.png',base/'ks-tv-playout-logo.png')
    def run(*args): subprocess.run(['perl',str(p),str(base),*args],check=True,timeout=90)
    def info(file):
        j=json.loads(subprocess.check_output([PROBE,'-v','error','-show_entries','stream=codec_name,width,height,channels','-of','json',str(file)]));v,a=j['streams'];assert v['codec_name']=='h264' and v['width']==1280 and v['height']==720 and a['codec_name']=='aac' and a['channels']==2,j
    # Existing source media is already cached; 3s representative archive render.
    run('--render-local','3');info(base/'tv-program-v1.mp4')
    # Prepare a hash-verified actual audio+video feed asset in source cache. No network.
    clip=MEDIA/manifest['clips'][0]['name'];sha=hashlib.sha256(clip.read_bytes()).hexdigest();shutil.copy(clip,base/('hourly-'+sha[:20]+'.source'));shutil.copy(clip,base/('documentary-'+sha[:20]+'.source'))
    v={'title':'Test archive source','sha256':sha,'seconds':5,'license':'CC0-1.0'}
    feed={'version':1,'edition':'2026-12-30T05:00:00+03:00','status':'verified','headlines':[{'category':'SPORT','title':'Test','body':'Test only','source':'Fixture','url':'https://example.org/test'}],'programme':v,'documentary':v}
    (base/'test-feed.json').write_text(json.dumps(feed));run('--hourly-local-update');r=json.loads((base/'hourly-ready.json').read_text());assert r['voice']=='prepared-programme' and r['documentary']
    info(base/r['file']);info(base/r['documentary']['file']);assert (base/'live-ticker.txt').exists()
    # Entire encoder/writer path runs offline into FLV, including programme & documentary boundary.
    run('--hourly-local-test','12');info(base/'test-stream.flv');subprocess.run([FF,'-v','error','-xerror','-i',str(base/'test-stream.flv'),'-f','null','-'],check=True,timeout=30)
    print('PASS: archive, prepared programme, documentary and continuous output H264/AAC 720p; no drawtext, no network')
