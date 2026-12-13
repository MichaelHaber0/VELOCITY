#!/bin/sh
# Regenerates the far-distance LOD models (toy_tree_*_lod) from the models currently in game/assets.pack.js and puts them back into the pack.
# Run it after re-modelling any toy_tree_* (tools/blender_toytrees.py + tools/repack_assets.py), otherwise the LODs keep showing the old trees at distance.
# usage: tools/make_lods.sh            (needs Blender's bpy: BLENDER_PY=/path/to/python if it is not `python3`)
set -e
cd "$(dirname "$0")/.."
PY="${BLENDER_PY:-python3}"
T="$(mktemp -d)"
python3 tools/repack_assets.py --extract "$T/all" > /dev/null
"$PY" tools/blender_lod.py "$T/all" "$T/out"
python3 tools/repack_assets.py "$T/out"
python3 tools/gen_asset_manifest.py
node tools/build.mjs
rm -rf "$T"
