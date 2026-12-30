#!/usr/bin/env python3
"""Exercise actual v1 loopback upgrade protocol; mock open(1) only to avoid GUI.
Usage: pass old (v1) desktop-playout directory. Busy fixture stubs media preparation.
"""
import os,pathlib,re,shutil,socket,subprocess,sys,tempfile,time,http.client,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parents[1]
ORIGIN='http://127.0.0.1:18756';PORT=18756

def req(method,path,body=None,headers=None):
    c=http.client.HTTPConnection('127.0.0.1',PORT,timeout=3)
    try:c.request(method,path,body=body,headers=headers or {});r=c.getresponse();return r.status,r.read()
    finally:c.close()

def ping(wanted):
    for _ in range(40):
        try:
            status,body=req('GET','/ping')
            if status==200 and body==wanted:return
        except OSError:pass
        time.sleep(.1)
    raise AssertionError('unexpected panel version')

def post(path,expected):
    status,page=req('GET','/'); assert status==200
    tok=set(re.findall(rb'<input type="hidden" name="token" value="([a-f0-9]{64})">',page)); assert len(tok)==1
    s,b=req('POST',path,urllib.parse.urlencode({'token':tok.pop().decode()}),{'Origin':ORIGIN,'Content-Type':'application/x-www-form-urlencoded'})
    assert s==expected,(path,s,b)

def run(old,busy):
    with socket.socket() as s:assert s.connect_ex(('127.0.0.1',PORT))!=0,'Existing service';
    with tempfile.TemporaryDirectory() as d:
        d=pathlib.Path(d);od=d/'old';new=d/'new';oldbase=d/'oldbase';oldbase.mkdir();shutil.copytree(old,od);shutil.copytree(ROOT/'desktop-playout',new)
        if busy:
            # Same old helper, but replace only preparation callback with a harmless delay.
            # This never downloads media/starts an encoder; actual busy /quit guard remains intact.
            p=od/'kayalicast24.pl';code=p.read_text();needle="spawn_child('preparing',\\&prepare)";assert needle in code;p.write_text(code.replace(needle,"spawn_child('preparing',sub{sleep 5})"))
        # Test the launcher itself, no web-browser interaction.
        l=new/'KayaliCast24.command';l.write_text(l.read_text().replace('/usr/bin/open','/bin/true'))
        proc=subprocess.Popen(['/usr/bin/perl',str(od/'kayalicast24.pl'),str(oldbase)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            oldversion=next(v for v in [b'KayaliCast24-v1\n',b'KayaliCast24-v2\n'] if v.strip() in (od/'kayalicast24.pl').read_bytes());ping(oldversion)
            if busy:post('/prepare',303)
            env=dict(os.environ,HOME=str(d/'home'));r=subprocess.run(['/bin/bash',str(l)],env=env,timeout=25,capture_output=True,text=True)
            assert r.returncode==0,r
            if busy:
                oldversion=next(v for v in [b'KayaliCast24-v1\n',b'KayaliCast24-v2\n'] if v.strip() in (od/'kayalicast24.pl').read_bytes());ping(oldversion);assert proc.poll() is None
                assert 'meşgul' in r.stdout, r.stdout
                time.sleep(5.5);post('/quit',200);proc.wait(timeout=3)
            else:
                ping(b'KayaliCast24-v3\n');proc.wait(timeout=3);assert proc.returncode==0
                post('/quit',200)
            print('PASS: '+('busy v1 refuses upgrade, remains alive' if busy else 'idle original v1 quits and v2 launcher starts'))
        finally:
            if proc.poll() is None:proc.terminate();proc.wait(timeout=3)
            # Reached only in this isolated test; no encoder can be active.
            try:
                status,body=req('GET','/ping')
                if status==200 and body==b'KayaliCast24-v3\n':post('/quit',200)
            except OSError:pass
if __name__=='__main__':
    old=pathlib.Path(sys.argv[1]).resolve()
    run(old,False);time.sleep(.5);run(old,True)
