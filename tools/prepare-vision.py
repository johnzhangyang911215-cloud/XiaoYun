"""Pin, verify and unpack the on-device inference libraries. No runtime downloads."""
import hashlib,os,subprocess,zipfile,re
from pathlib import Path
base=Path(__file__).resolve().parents[1]
out=base/'.build/vision'
cache=Path(os.getenv('BUILD_CACHE',Path.home()/'Library/Caches/CodexPixelBuild'))/'vision-v1'
cache.mkdir(parents=True,exist_ok=True)
for folder in ['assets/vision','assets/licenses','lib/arm64-v8a','src']:
    (out/folder).mkdir(exist_ok=True,parents=True)
def ensure(name,url,digest):
    p=cache/name
    def valid(f):return f.is_file() and hashlib.sha256(f.read_bytes()).hexdigest()==digest
    if not valid(p):
        t=p.with_suffix(p.suffix+'.part')
        subprocess.run(['curl','-fsSL','--retry','3','--proto','=https','--proto-redir','=https','--max-time','160',url,'-o',str(t)],check=True)
        if not valid(t):raise ValueError('SHA-256 mismatch for '+name)
        t.replace(p)
    return p
model=ensure('face_landmarker.task','https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task','64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff')
with zipfile.ZipFile(model) as z:
    for item in ['face_detector','face_landmarks_detector','face_blendshapes']:
        (out/'assets/vision'/(item+'.tflite')).write_bytes(z.read(item+'.tflite'))
for artifact,digest in [('tensorflow-lite','34b065817e294e7dd3569504e8b9454938ceae453b6a459da54d5f6e45d3c94e'),('tensorflow-lite-api','885b95bc9e47a4aa5cf8e71523aed9b05e397cfef1ea09773f13fea8b649fcee')]:
    name=artifact+'-2.16.1.aar'
    path=ensure(name,'https://repo.maven.apache.org/maven2/org/tensorflow/'+artifact+'/2.16.1/'+name,digest)
    with zipfile.ZipFile(path) as z:
        (out/(artifact+'.jar')).write_bytes(z.read('classes.jar'))
        (out/'assets/licenses'/(artifact+'.txt')).write_bytes(z.read('LICENSE'))
        if artifact=='tensorflow-lite':
            lib='arm64-v8a/libtensorflowlite_jni.so'
            (out/'lib'/lib).write_bytes(z.read('jni/'+lib))
mp='https://raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.21/'
license_file=ensure('mp-license',mp+'LICENSE','8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8')
(out/'assets/licenses/mediapipe.txt').write_bytes(license_file.read_bytes())
source=ensure('indices.cc',mp+'mediapipe/tasks/cc/vision/face_landmarker/face_blendshapes_graph.cc','c292a7cb37f3b894255defa0a077ea69872e225560d4388a61c67c409ef92a6a')
indices=re.findall(r'\d+',source.read_text().split('kLandmarksSubsetIdxs = {',1)[1].split('}',1)[0])
if len(indices)!=146 or max(map(int,indices))!=477:raise ValueError('Unexpected model mapping')
(out/'src/FaceIndex.java').write_text("""// Copyright 2023 The MediaPipe Authors. Apache-2.0. Extracted and converted to Java.
package cn.desk.codexlight;
final class FaceIndex { static final int[] POINTS = {"""+','.join(indices)+"}; }\n")
(out/'assets/licenses/NOTICE.txt').write_text((base/'THIRD_PARTY.md').read_text())
print('Verified local MediaPipe models, point map and TensorFlow Lite 2.16.1 for arm64.')
