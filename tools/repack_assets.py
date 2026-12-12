#!/usr/bin/env python3
"""Replace/add individual models inside game/assets.pack.js WITHOUT the original download folders.

usage:  python3 tools/repack_assets.py GLB_DIR            # every GLB in GLB_DIR replaces (or adds) the pack entry with the same name
        python3 tools/repack_assets.py --list              # names + sizes in the current pack
        python3 tools/repack_assets.py --extract OUT_DIR   # write every model in the pack to OUT_DIR/<name>.glb

Typical use after editing a Blender script (e.g. tools/blender_toy.py):
    python3 tools/blender_toy.py /tmp/out     # needs Blender's bpy (pip install bpy) -> /tmp/out/toy_figure.glb
    python3 tools/repack_assets.py /tmp/out   # patches game/assets.pack.js in place (entry order is preserved)
    node tools/build.mjs                      # rebuild game/game.js, manifest, ...
Do not hand-edit game/assets.pack.js; this tool is the supported way to refresh models. Then run tools/gen_asset_manifest.py.
"""
import base64, json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PACK = os.path.join(ROOT, 'game', 'assets.pack.js')
PRE, POST = 'window.ASSET_PACK=', ';\n'


def load():
    s = open(PACK).read()
    if not s.startswith(PRE):
        sys.exit('unexpected pack header')
    return json.loads(s[len(PRE):].rstrip().rstrip(';'))


def save(d):
    open(PACK, 'w').write(PRE + '{' + ','.join('"%s":"%s"' % (k, v) for k, v in d.items()) + '}' + POST)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    d = load()
    if a[0] == '--list':
        for k, v in d.items():
            print('%-34s %7d KB' % (k, len(v) * 3 // 4 // 1024))
        print(len(d), 'models')
    elif a[0] == '--extract':
        os.makedirs(a[1], exist_ok=True)
        for k, v in d.items():
            open(os.path.join(a[1], k + '.glb'), 'wb').write(base64.b64decode(v))
        print('extracted', len(d), 'models to', a[1])
    else:
        n_new = n_rep = 0
        for f in sorted(os.listdir(a[0])):
            if not f.endswith('.glb'):
                continue
            k = f[:-4]
            b = base64.b64encode(open(os.path.join(a[0], f), 'rb').read()).decode()
            if k in d:
                n_rep += 1
            else:
                n_new += 1
            d[k] = b
        save(d)
        print('replaced', n_rep, 'added', n_new, '->', os.path.getsize(PACK) // 1024, 'KB; now run: python3 tools/gen_asset_manifest.py && node tools/build.mjs')
