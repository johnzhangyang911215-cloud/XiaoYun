#!/usr/bin/env python3
"""Build the portable downloads and the offline, GitHub-ready XiaoYun tree."""
import hashlib
import os
import plistlib
import re
import shutil
import struct
import subprocess
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
DIST = ROOT / "dist"
SITE = ROOT / "docs"
DOWNLOADS = SITE / "downloads"
APP = DIST / "Codex 状态灯.app"
APK = DIST / "Pixel3-Codex.apk"
EXE = DIST / "XiaoYun.exe"
MAC_ZIP = "XiaoYun-macOS-4.0.zip"
WIN_ZIP = "XiaoYun-Windows-x64-4.0.zip"
PHONE = "XiaoYun-Pixel3-4.0.apk"
BUNDLES = ["XiaoYun-4.0-Share.zip", "XiaoYun-4.0-Copilot.zip"]
ROOT_FILES = [".gitignore", ".gitattributes", "README.md", "HANDOFF.md", "BUILD.md", "NOTICE.md",
              "THIRD_PARTY.md", "index.html", "说明.html", "Help.html", ".github/copilot-instructions.md",
              "art/model.py"]
# An allow-list prevents unrelated workspace files or private state being pulled into a release.
TREES = {
    "android": {".xml", ".java", ".png"},
    "mac": {".swift", ".png", ".plist"},
    "windows": {".go", ".mod", ".sum", ".ico", ".webp", ".manifest", ".txt", ".json"},
    "licenses": {".txt"},
    "tests": {".java", ".swift", ".js", ".py", ".xml"},
    "tools": {".sh", ".js", ".py", ".ps1", ".template"},
    "web": {".js", ".css", ".html", ".png"},
    "screens": {".webp"},
    "docs": {".js", ".css", ".html", ".png", ".webp", ".gif", ".mp4"},
}
PRIVATE = {"pass", "pair.bin", "phone.bin", "paired-ip", "paired-device", "display.json", "link.json", "settings.json"}
BLOCKED = {".jks", ".keystore", ".key", ".p12", ".pfx", ".pem", ".mobileprovision", ".log", ".bin",
           ".db", ".sqlite", ".env", ".syso", ".pyc", ".idsig"}

def require(cond, msg):
    if not cond:
        raise RuntimeError(str(msg))

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def checksums(folder, names, file="SHA256SUMS"):
    (folder/file).write_text("".join(sha(folder/name)+"  "+name+"\n" for name in names), encoding="utf-8")

def equal(one,two):
    require(one.is_file() and two.is_file() and sha(one)==sha(two), f"stale or missing file {two.name}")

def validate_path(rel):
    p=PurePosixPath(rel)
    require(not p.is_absolute() and all(part not in {"..",".build",".git","__MACOSX","__pycache__","node_modules"} for part in p.parts),rel)
    require(p.name not in PRIVATE and p.suffix.lower() not in BLOCKED and "\\" not in rel,rel)

def copy(src,dst):
    require(src.is_file() and not src.is_symlink(),src)
    dst.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src,dst)
    dst.chmod(0o755 if src.suffix==".sh" or src.name=="CodexLight" else 0o644)

def archive(output,folder,include_name=False):
    base=folder.parent if include_name else folder
    with zipfile.ZipFile(output,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for f in sorted(folder.rglob("*")):
            require(not f.is_symlink(),f)
            if f.is_dir() or f.name==".DS_Store":continue
            rel=f.relative_to(base).as_posix()
            validate_path(rel)
            # Keep executable bits and Chinese paths, omit extended attributes and resource forks.
            info=zipfile.ZipInfo(rel,(2026,12,16,0,0,0))
            info.create_system=3
            info.external_attr=(0o100755 if f.name=="CodexLight" or f.suffix==".sh" else 0o100644)<<16
            info.compress_type=zipfile.ZIP_DEFLATED
            data=f.read_bytes()
            private_root=(str(Path.home())+"/").encode()
            if len(private_root)>8:require(private_root not in data,"local path in "+rel)
            z.writestr(info,data)
    with zipfile.ZipFile(output) as z:
        require(z.testzip() is None,output.name)
        require(len(z.namelist())==len(set(z.namelist())),"duplicate archive names")
        for item in z.infolist():
            require(z.read(item)==(base/item.filename).read_bytes(),item.filename)
    print(output.name, f"{output.stat().st_size/1e6:.2f} MB",flush=True)

def check_app(app):
    subprocess.run(["codesign","--verify","--deep","--strict",str(app)],check=True)
    meta=plistlib.loads((app/"Contents/Info.plist").read_bytes())
    require(meta["CFBundleShortVersionString"]=="4.0","wrong Mac version")
    binary=app/"Contents/MacOS/CodexLight"
    require(os.access(binary,os.X_OK),"Mac executable permission")
    arches=subprocess.check_output(["lipo","-archs",str(binary)],text=True).split()
    require(set(arches)=={"x86_64","arm64"},"Mac is not universal")
    r=app/"Contents/Resources"
    equal(APK,r/"Pixel3-Codex.apk")
    for f in ("说明.html","Help.html"):equal(Path(f),r/f)
    for folder in ["screens","windows/frames"]:
        src=Path(folder)
        for f in src.glob("*"):
            if f.is_file() and not f.name.startswith("."):equal(f,r/src.name/f.name)
    for f in app.rglob("*"):
        if not f.is_file() or f.name==".DS_Store":continue
        rel=f.relative_to(app).as_posix()
        known=rel in {"Contents/MacOS/CodexLight","Contents/Info.plist","Contents/_CodeSignature/CodeResources",
                     "Contents/Resources/AppIcon.icns","Contents/Resources/说明.html",
                     "Contents/Resources/Help.html","Contents/Resources/Pixel3-Codex.apk"}
        require(known or rel.startswith(("Contents/Resources/frames/","Contents/Resources/screens/")),rel)
        if not known:equal(f,Path("windows/frames" if "/frames/" in rel else "screens")/f.name)

def check_native():
    check_app(APP)
    raw=EXE.read_bytes()
    offset=struct.unpack_from("<I",raw,60)[0]
    require(raw[:2]==b"MZ" and raw[offset:offset+6]==b"PE\0\0\x64\x86","not a Windows x64 executable")
    require(struct.unpack_from("<H",raw,offset+24+68)[0]==2,"not a GUI executable")
    require(b"asInvoker" in raw and b"PerMonitorV2" in raw,"missing PE manifest")
    require(b".rsrc" in raw and b"XiaoYun" in raw,"missing Windows resources")
    for f in Path("windows/frames").glob("*.webp"):
        require(f.read_bytes() in raw,"stale EXE frame "+f.name)
    with zipfile.ZipFile(APK) as z:
        require(z.testzip() is None,"APK corruption")
        for f in Path("web").rglob("*"):
            if f.is_file() and not f.name.startswith("."):
                require(z.read("assets/"+f.relative_to("web").as_posix())==f.read_bytes(),f)
        require(z.read("assets/licenses/NOTICE.txt")==Path("THIRD_PARTY.md").read_bytes(),"APK notices")
    cache=Path(os.getenv("BUILD_CACHE",Path.home()/"Library/Caches/CodexPixelBuild"))
    tools=Path(os.getenv("ANDROID_BUILD_TOOLS",cache/"android-15"))
    env=os.environ.copy()
    env.setdefault("JAVA_HOME",str(cache/"amazon-corretto-17.jdk/Contents/Home"))
    env["PATH"]=env["JAVA_HOME"]+"/bin:"+env["PATH"]
    subprocess.run([str(tools/"apksigner"),"verify",str(APK)],check=True,env=env)
    target=subprocess.check_output([str(tools/"aapt2"),"dump","badging",str(APK)],text=True,env=env)
    require("name='cn.desk.codexlight'" in target and "versionName='4.0'" in target,"Android version")
    equal(Path("web/pet.js"),SITE/"pet.js")
    for f in Path("web/pet").glob("*.png"):equal(f,SITE/"pet"/f.name)
    equal(Path("screens/story-desk.webp"),SITE/"media/desk.webp")

def tree(out):
    for name in ROOT_FILES+["docs/.nojekyll"]:copy(Path(name),out/name)
    for folder,suffixes in TREES.items():
        for f in Path(folder).rglob("*"):
            require(not f.is_symlink(),f)
            if f.parts[:2]==("docs","downloads") or f.is_dir() or f.name.startswith(".") or "__pycache__" in f.parts:continue
            if f.suffix in {".syso",".pyc"}:continue
            validate_path(f.as_posix())
            require(f.suffix in suffixes and (f.suffix!=".json" or f.as_posix()=="windows/frames/atlas.json"),f)
            copy(f,out/f)

def release_text(root,enabled):
    file=root/"README.md"
    start,end="<!-- release:start -->","<!-- release:end -->"
    text=file.read_text(encoding="utf-8")
    block=(root/"tools/release-links.template").read_text(encoding="utf-8").strip() if enabled else (
        "此份源码不含安装文件。请参阅 [构建步骤](BUILD.md)。  \n"
        "This source edition contains no installers. See [build instructions](BUILD.md).")
    file.write_text(text.split(start)[0]+start+"\n"+block+"\n"+end+text.split(end)[-1],encoding="utf-8")
    (root/"docs/release.js").write_text("window.XIAOYUN_DOWNLOADS = "+str(enabled).lower()+";\n",encoding="utf-8")
    for href in re.findall(r"\]\(([^)]+)\)",file.read_text(encoding="utf-8")):
        if not href.startswith(("http:","https:","#")):require((root/href).exists(),href)

def main():
    (ROOT/".build").mkdir(exist_ok=True)
    check_native()
    with tempfile.TemporaryDirectory(prefix="release-",dir=ROOT/".build") as tmp:
        stage=Path(tmp)
        root=stage/"XiaoYun"
        tree(root)
        release_text(root,False)
        archive(stage/BUNDLES[1],root,True)
        dl=root/"docs/downloads";dl.mkdir()
        archive(dl/MAC_ZIP,APP,True)
        win=stage/"windows-portable"
        copy(EXE,win/EXE.name)
        copy(Path("windows/README.txt"),win/"README.txt")
        for f in Path("licenses").glob("*.txt"):copy(f,win/"licenses"/f.name)
        archive(dl/WIN_ZIP,win)
        copy(APK,dl/PHONE)
        checksums(dl,[MAC_ZIP,WIN_ZIP,PHONE])
        release_text(root,True)
        archive(stage/BUNDLES[0],root,True)
        check=stage/"verify"
        subprocess.run(["ditto","-x","-k",str(stage/BUNDLES[0]),str(check)],check=True)
        reloaded=check/"XiaoYun"
        require(os.access(reloaded/"tools/package.sh",os.X_OK),"script mode")
        packed=reloaded/"docs/downloads"
        for file in [MAC_ZIP,WIN_ZIP,PHONE,"SHA256SUMS"]:equal(packed/file,dl/file)
        subprocess.run(["ditto","-x","-k",str(packed/MAC_ZIP),str(check/"mac")],check=True)
        check_app(check/"mac"/APP.name)
        with zipfile.ZipFile(packed/WIN_ZIP) as z:require(z.read("XiaoYun.exe")==EXE.read_bytes(),"Windows ZIP")
        with zipfile.ZipFile(stage/BUNDLES[1]) as z:
            require(not any(n.endswith((".exe",".zip",".apk")) for n in z.namelist()),"unexpected binary")
        checksums(stage,BUNDLES,"XiaoYun-4.0-SHA256SUMS")
        largest=max((f.stat().st_size,f.name) for f in root.rglob("*") if f.is_file())
        print("Largest repository file",largest[1],f"{largest[0]/1048576:.2f} MiB")
        DOWNLOADS.mkdir(exist_ok=True)
        for f in dl.iterdir():os.replace(f,DOWNLOADS/f.name)
        release_text(ROOT,True)
        for file in BUNDLES+["XiaoYun-4.0-SHA256SUMS"]:os.replace(stage/file,DIST/file)
        checksums(DIST,BUNDLES+[EXE.name,APK.name]+(["小云试玩.html"] if (DIST/"小云试玩.html").is_file() else []))
        print("Verified full bundle, source edition, Mac signature and architecture, Windows PE and phone APK.")
if __name__=="__main__":main()
