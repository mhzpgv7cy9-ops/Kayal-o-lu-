#!/usr/bin/env python3
"""Real loopback panel test: no YouTube connection, no encoder, no media fetch."""
import http.client, os, pathlib, re, socket, subprocess, tempfile, time, urllib.parse, zipfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
HOST='127.0.0.1:18756'
ORIGIN='http://'+HOST
TYPE='application/x-www-form-urlencoded'
PORT=18756

def request(method,path,body=None,headers=None):
    c=http.client.HTTPConnection('127.0.0.1',PORT,timeout=3)
    try:
        c.request(method,path,body=body,headers=headers or {})
        r=c.getresponse(); data=r.read(); return r.status,dict(r.getheaders()),data
    finally: c.close()

def send(token,path='/stop',expected=303,origin=ORIGIN,site=None,body=None,host=None,ctype=TYPE):
    h={'Content-Type':ctype}
    if origin is not None: h['Origin']=origin
    if site is not None: h['Sec-Fetch-Site']=site
    if host is not None: h['Host']=host
    status,headers,data=request('POST',path,body if body is not None else urllib.parse.urlencode({'token':token}),h)
    assert status==expected, (path,expected,status,data)
    assert headers.get('Content-Type')=='text/plain; charset=utf-8',headers
    assert headers.get('Referrer-Policy')=='same-origin',headers
    return data

def run():
    # Verify test port is unused. Never touch any already-running process.
    with socket.socket() as probe:
        assert probe.connect_ex(('127.0.0.1',PORT))!=0, 'Existing local service: do not run this test'
    with tempfile.TemporaryDirectory() as d:
        p=subprocess.Popen(['/usr/bin/perl',str(ROOT/'desktop-playout/kayalicast24.pl'),d],stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
        try:
            for _ in range(40):
                if p.poll() is not None: raise AssertionError(p.stderr.read())
                try:
                    status,_,body=request('GET','/ping')
                    if status==200 and body==b'KayaliCast24-v3\n':break
                except OSError:pass
                time.sleep(.1)
            else:raise AssertionError('panel not ready')
            status,headers,body=request('GET','/')
            assert status==200 and headers['Referrer-Policy']=='same-origin' and headers['Cache-Control']=='no-store'
            tokens=set(re.findall(rb'<input type="hidden" name="token" value="([a-f0-9]{64})">',body)); assert len(tokens)==1
            tok=tokens.pop().decode()
            # /stop is a no-op while idle. /start must be blocked here due to missing archive.
            send(tok)
            send(tok,site='same-origin')
            send(tok,origin='null',site='same-origin')
            send(tok,origin=None,site='same-origin')
            send(tok,origin='null',site='cross-site',expected=403)
            send(tok,origin=None,expected=403)
            send(tok,origin='null',expected=403)
            send(tok,origin='https://evil.example',site='same-origin',expected=403)
            send(tok,origin=ORIGIN,site='cross-site',expected=403)
            send(tok,origin=ORIGIN,site='same-site',expected=403)
            send(tok,origin=ORIGIN,site='none',expected=403)
            send(tok,host='localhost:18756',expected=403)
            send(tok,ctype='application/x-www-form-urlencoded-evil',expected=403)
            send(tok,ctype='application/x-www-form-urlencoded; charset=UTF-8')
            send(tok,body='token=%zz',expected=400)
            send(tok,body='token='+tok+'&token='+tok,expected=400)
            send(tok,body='',expected=400)
            send('bad',expected=403)
            send(tok,path='/start',expected=409)
            send(tok,path='/nosuch',expected=404)
            # Current origin policy and token protect all state-changing routes.
            send(tok,path='/prepare',origin='https://evil.example',expected=403)
            send(tok,path='/quit',origin='null',site='cross-site',expected=403)
            data=send(tok,path='/quit',origin='null',site='same-origin',expected=200)
            assert 'kapatıldı' in data.decode('utf-8')
            p.wait(timeout=3); assert p.returncode==0
        finally:
            if p.poll() is None: p.terminate(); p.wait(timeout=3)
    with zipfile.ZipFile(ROOT/'public/downloads/KayaliCast24-Mac.zip') as z:
        assert z.testzip() is None
        for name in ('KayaliCast24.command','kayalicast24.pl','OKU-BENI.txt','hourly-playout.pl'):
            assert z.read(name)==(ROOT/'desktop-playout'/name).read_bytes()
        assert z.getinfo('KayaliCast24.command').external_attr>>16 & 0o111
    print('PASS: 23 real HTTP boundary/auth checks + ZIP source integrity; no stream or prepare started')
if __name__=='__main__':run()
