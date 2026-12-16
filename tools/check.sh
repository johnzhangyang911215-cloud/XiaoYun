#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p .build/webtests preview
if ! test -r .build/webtests/node_modules/playwright-core/package.json; then
  npm install --prefix .build/webtests --ignore-scripts --no-fund --no-audit --save-exact playwright-core@1.51.1
fi
export NODE_PATH="$PWD/.build/webtests/node_modules"
node --check web/pet.js
python3 tools/demo.py
swiftc -swift-version 5 mac/Presence.swift mac/Stories.swift mac/Status.swift mac/Link.swift tests/main.swift -framework IOKit -o .build/test
.build/test
python3 tests/db_test.py
swiftc -swift-version 5 mac/Presence.swift mac/Stories.swift mac/Status.swift mac/Link.swift tests/Completions.swift -framework IOKit -o .build/check-mail
.build/check-mail
swiftc -swift-version 5 mac/Presence.swift mac/Stories.swift mac/Status.swift mac/Link.swift mac/HostUsage.swift mac/FloatingPet.swift tests/CloudCheck.swift -framework AppKit -framework IOKit -framework ImageIO -o .build/float-test
.build/float-test
node tests/web.js
tools/check-vision.sh
CACHE="${BUILD_CACHE:-$HOME/Library/Caches/CodexPixelBuild}"
JDK="${JAVA_HOME:-$CACHE/amazon-corretto-17.jdk/Contents/Home}"
"$JDK/bin/javac" -d .build/math-test android/src/cn/desk/codexlight/DeskBrightness.java tests/BrightnessCheck.java
"$JDK/bin/java" -cp .build/math-test cn.desk.codexlight.BrightnessCheck
node tests/brightness.js
node tests/load.js
node tests/vision.js
node tests/remote.js
node tests/stories.js
node tests/demo.js
node tools/gallery.js
node tests/site.js
codesign --verify --deep --strict --verbose=2 'dist/Codex 状态灯.app'
cmp dist/Pixel3-Codex.apk 'dist/Codex 状态灯.app/Contents/Resources/Pixel3-Codex.apk'
cmp 说明.html 'dist/Codex 状态灯.app/Contents/Resources/说明.html'
cmp Help.html 'dist/Codex 状态灯.app/Contents/Resources/Help.html'
diff -rq windows/frames 'dist/Codex 状态灯.app/Contents/Resources/frames'
python3 - <<'PY'
from pathlib import Path
import zipfile
with zipfile.ZipFile('dist/Pixel3-Codex.apk') as apk:
    assert apk.testzip() is None
    assert not any(name.endswith(('.jpg','.jpeg','.webm','.mp4')) for name in apk.namelist())
    assert 'lib/arm64-v8a/libtensorflowlite_jni.so' in apk.namelist()
    assert len([name for name in apk.namelist() if name.endswith('.tflite')])==3
    assert apk.read('assets/licenses/NOTICE.txt')==Path('THIRD_PARTY.md').read_bytes()

    for f in Path('web').rglob('*'):
        if f.is_file() and not f.name.startswith('.'):
            assert apk.read('assets/'+f.relative_to('web').as_posix())==f.read_bytes(),f
print('Packaged phone assets match sources')
PY
