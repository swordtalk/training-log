"""Run with JDK 8, Android SDK Build Tools 30.0.3 and platform android-30."""
import os, subprocess, tempfile, zipfile, secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
tools = Path(os.environ['ANDROID_BUILD_TOOLS']).resolve()
jar = Path(os.environ['ANDROID_JAR']).resolve()
java = Path(os.environ['JAVA_HOME'])/'bin'
out = root/'out'
out.mkdir(exist_ok=True)
key = Path(os.environ.get('SIGNING_KEY',out/'local.jks')).resolve()
password = out/'local.password'
apk = out/'training-log-0.1.0-alpha.apk'

def run(*args):
    def short(s):
        if isinstance(s,Path) and not str(s).isascii():
            try:
                return os.path.relpath(s,root)
            except ValueError:
                pass
        return str(s)
    subprocess.run([str(args[0]),*[short(s) for s in args[1:]]],check=True)

if not key.exists():
    if 'SIGNING_KEY' in os.environ:
        raise RuntimeError("Specified signing key does not exist")
    with password.open('x') as f:
        f.write(secrets.token_hex(24))
    password.chmod(0o600)
    os.environ['STORE_PASS'] = password.read_text().strip()
    run(java/'keytool','-genkeypair','-keystore',key,'-storetype','JKS','-alias','training',
        '-storepass:env','STORE_PASS','-keypass:env','STORE_PASS','-dname','CN=Training Log Alpha',
        '-keyalg','RSA','-keysize','3072','-validity','10000')
    key.chmod(0o600)
elif 'STORE_PASS' not in os.environ:
    os.environ['STORE_PASS'] = password.read_text().strip()
with tempfile.TemporaryDirectory(dir=out) as work:
    w=Path(work)
    run(java/'javac','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',
        str(jar)+os.pathsep+str(tools/'core-lambda-stubs.jar'),
        '-d',w,'android/MainActivity.java')
    run(java/'java','-cp',tools/'lib/d8.jar','com.android.tools.r8.D8','--min-api','26',
        '--lib',jar,'--output',w,*w.rglob('*.class'))
    run(tools/'aapt','package','-f','-M','android/AndroidManifest.xml','-I',jar,
        '-S','android/res','-A','web','-F',w/'base.apk')
    with zipfile.ZipFile(w/'base.apk','a',zipfile.ZIP_DEFLATED) as z:
        z.write(w/'classes.dex','classes.dex')
    run(tools/'zipalign','-f','4',w/'base.apk',w/'aligned.apk')
    signer=[java/'java','-jar',tools/'lib/apksigner.jar']
    run(*signer,'sign','--ks',key,'--ks-pass','env:STORE_PASS','--out',apk,w/'aligned.apk')
    run(*signer,'verify','--verbose',apk)
    run(tools/'aapt','dump','badging',apk)
