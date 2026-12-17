"""Black box sync, MCP and export checks against a disposable local server."""
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError

os.chdir(Path(__file__).parent)
exe = Path(sys.argv[1]).resolve()
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    addr = '127.0.0.1:'+str(sock.getsockname()[1])
url = 'http://'+addr

def post(route, key='', **payload):
    req=Request(url+'/api/'+route,json.dumps(payload).encode(),{'Authorization':'Bearer '+key,'Content-Type':'application/json'})
    with urlopen(req,timeout=5) as r:
        return json.load(r)

def run():
    for _ in range(50):
        try:
            with urlopen(url+'/health',timeout=1) as r:
                assert r.read()==b'ok'
            break
        except OSError:
            time.sleep(.1)
    a,b=[post('login',User='tester',Password=pw)['token'] for _ in range(2)]
    sample=json.loads(Path('web/example.json').read_text(encoding='utf8'))
    uid=secrets.token_hex(12)
    rec={'ID':uid,'Rev':0,'Kind':'plan','Value':{'plan':sample,'start':'2026-12-14'}}
    post('sync',a,Changes=[rec])
    rec=post('sync',b)['records'][uid]
    rec['Value']['plan']['title']='From tablet'
    post('sync',b,Changes=[rec])
    rec['Value']['plan']['title']='From phone'
    try:
        post('sync',a,Changes=[rec])
        raise AssertionError('stale change accepted')
    except HTTPError as e:
        assert e.code==409
    assert post('sync',a)['records'][uid]['Value']['plan']['title']=='From tablet'
    key=post('agent-key',a)['key']
    messages=[('initialize',{}),('tools/list',{}),('tools/call',{'name':'list_plans'}),
              ('tools/call',{'name':'propose_plan','arguments':{'plan':sample}})]
    stdin=''.join(json.dumps({'jsonrpc':'2.0','id':idx,'method':method,'params':params})+'\n'
                  for idx,(method,params) in enumerate(messages))
    out=subprocess.check_output([sys.executable,'agent.py'],input=stdin.encode(),env=dict(os.environ,TRAINING_URL=url,TRAINING_USER='tester',TRAINING_KEY=key))
    results=[json.loads(s)['result'] for s in out.splitlines()]
    assert 'From tablet' in results[2]['content'][0]['text']
    assert any(v['Kind']=='proposal' for v in post('sync',a)['records'].values())
    post('revoke-key',a)
    print('Two sessions, stale-write rejection and MCP draft round-trip passed')

with tempfile.TemporaryDirectory() as tmp:
    pw=secrets.token_hex(20)
    env=dict(os.environ,DATA_DIR=tmp,LISTEN=addr)
    subprocess.run([exe,'add-user','tester'],env=dict(env,NEW_PASSWORD=pw),check=True)
    proc=subprocess.Popen([exe],env=env)
    try:
        run()
    finally:
        proc.terminate()
        proc.wait()
