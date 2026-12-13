#!/usr/bin/env python3
"""Bundle GLB files into game/assets.pack.js (base64) + CREDITS. usage: make_pack.py GLB_DIR SRC_DIR [names...]"""
import base64, json, os, sys
glb, src = sys.argv[1], sys.argv[2]; names = sys.argv[3:] or sorted(f[:-4] for f in os.listdir(glb) if f.endswith('.glb'))
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
parts = []; credits = []
for n in names:
    parts.append('"%s":"%s"' % (n, base64.b64encode(open(os.path.join(glb, n + '.glb'), 'rb').read()).decode()))
    try:
        i = json.load(open(os.path.join(src, n, 'info.json'))); credits.append('- %s (%s) by %s' % (i['name'], n, ', '.join((i.get('authors') or {'?': 1}).keys())))
    except Exception: credits.append('- ' + n)
open(os.path.join(root, 'game', 'assets.pack.js'), 'w').write('window.ASSET_PACK={' + ','.join(parts) + '};\n')
open(os.path.join(root, 'ASSET_CREDITS.md'), 'w').write('# Third-party 3D assets\n\nAll models below are from Poly Haven (https://polyhaven.com), released under CC0 (public domain).\nThey were decimated, texture-reduced and re-exported with Blender (GPL, free) by `tools/blender_pack.py`.\n\n' + '\n'.join(credits) + '\n')
print(len(names), 'assets', os.path.getsize(os.path.join(root, 'game', 'assets.pack.js')) // 1024, 'KB')
