"""Build a single-file demo, including the same rig as the Android package."""
from pathlib import Path
from base64 import b64encode
import json

root=Path(__file__).resolve().parent.parent
web=root/'web'
dist=root/'dist'
dist.mkdir(exist_ok=True)
page=(web/'index.html').read_text()
style=(web/'pet.css').read_text()
source=(web/'pet.js').read_text()
assert page.count('<script src="pet.js"></script>')==1 and source.count("img.src='pet/'+name+'.png'")==1
assets={p.stem:"data:image/png;base64,"+b64encode(p.read_bytes()).decode("ascii") for p in sorted((web/'pet').glob('*.png'))}
assert len(assets)==20
source=source.replace("img.src='pet/'+name+'.png'", "img.src=embedded[name]")
source=source.replace("'use strict';","'use strict';const embedded="+json.dumps(assets,separators=(',',':'))+";")
page=page.replace('<link rel="stylesheet" href="pet.css">','<style>'+style+'</style>')
page=page.replace('<script src="pet.js"></script>','<script>'+source+'</script>')
page=page.replace('<title>Codex 状态灯 · 小云</title>','<title>小云 · 离线试玩</title>')
(dist/'小云试玩.html').write_text(page)
