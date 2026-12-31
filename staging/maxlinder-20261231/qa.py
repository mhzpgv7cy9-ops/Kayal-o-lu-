from pathlib import Path
import json,hashlib,subprocess as sp
expected={"dostca-anlasma-1912-1.mp4":516,"dostca-anlasma-1912-2.mp4":519,"max-sinemada-ilk-adimlar-1910.mp4":448,"huzursuz-bir-gece-1911.mp4":406}
source=json.loads(Path("source-ledger.json").read_text())
qa={"source":source,"audio":"Original accompaniment composed procedurally for this production with local virtual instruments; no external track or borrowed music.","translations":"Only actual original French intertitle cards; short translated opening titles plus source credits.","sceneSplit":515.849,"files":[]}
for f,n in expected.items():
 p=Path("output")/f
 probe=json.loads(sp.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(p)]))
 v,a=probe["streams"]
 assert v["codec_name"]=="h264" and v["width"]==1280 and v["height"]==720 and v["pix_fmt"]=="yuv420p" and v["avg_frame_rate"]=="30/1" and v["has_b_frames"]==0
 assert a["codec_name"]=="aac" and a["sample_rate"]=="48000" and a["channels"]==2
 assert int(v["nb_frames"])==n*30,(f,v["nb_frames"],n)
 assert abs(float(probe["format"]["duration"])-n)<0.10
 assert p.stat().st_size<100000000
 sp.check_call(["ffmpeg","-v","error","-xerror","-threads","2","-i",str(p),"-map","0:v:0","-map","0:a:0","-f","null","-"])
 qa["files"].append({"file":f,"seconds":n,"frames":int(v["nb_frames"]),"duration":probe["format"]["duration"],"bytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"fullDecode":"PASS","video":v["profile"],"audio":"AAC 48000 stereo"})
qa["sumSeconds"]=sum(x["seconds"] for x in qa["files"]); assert qa["sumSeconds"]==1889
Path("output/qa-rights.json").write_text(json.dumps(qa,indent=2,ensure_ascii=False))
print(json.dumps(qa,indent=2,ensure_ascii=False))
