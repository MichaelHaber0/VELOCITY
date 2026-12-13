#!/usr/bin/env python3
"""Build src/bodydata.js (game-ready skinned hero body) from a high-poly sculpt (OBJ).

usage: python3 tools/make_body.py path/to/body_obj.OBJ [target_reduction=0.955]
needs: numpy scipy fast-simplification

Pipeline: parse OBJ -> quadric decimation -> split eyeball shells -> compute skin weights against the
game's 14-bone rig (capsule-SDF bone choice + smoothstep joint blends + Laplacian smoothing) -> per-vertex
body zone + position-along-zone -> quantise -> base64 into a JS file loaded by src/character.js
"""
import sys, json, base64
import numpy as np
import fast_simplification as fs
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components

src = sys.argv[1]
red = float(sys.argv[2]) if len(sys.argv) > 2 else 0.955
V, F = [], []
for ln in open(src):
    if ln.startswith('v '): V.append(ln.split()[1:4])
    elif ln.startswith('f '):
        t = [int(x.split('/')[0]) - 1 for x in ln.split()[1:]]
        if len(t) == 3: F.append(t)
V = np.array(V, np.float32); F = np.array(F, np.int32)
v, f = fs.simplify(V, F, target_reduction=red, agg=7)
v = v.astype(np.float64); f = f.astype(np.int32); n = len(v)
print('decimated', n, 'verts', len(f), 'tris')

# --- components: main body vs eyeball shells --------------------------------------------------------
e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
adj = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)); adj = ((adj + adj.T) > 0).astype(np.float64).tocsr()
nc, lab = connected_components(adj, directed=False)
sizes = np.bincount(lab); main = sizes.argmax()
isEye = (lab != main)
eyes = v[isEye]; eyeL = eyes[eyes[:, 0] < 55].mean(0); eyeR = eyes[eyes[:, 0] >= 55].mean(0)
print('eye centres', eyeL, eyeR)

# --- landmarks (sculpt units, character's left = -x), measured from cross-sections -------------------------
XC = 55.0
def mir(p): return [2 * XC - p[0], p[1], p[2]]
LM = dict(
    pelvis=[55, 52, 48], spine=[55, 90, 50], neck=[55, 218, 38], head=[55, 248, 46], top=[55, 304, 60],
    shL=[-11, 202, 33], elL=[-33, 107, 28], wrL=[-55, 29, 58], tipL=[-58, -14, 60],
    hpL=[25, 50, 47], knL=[24, -78, 42], anL=[17, -190, 23], toeL=[15, -229, 85],
)
for k in ('sh', 'el', 'wr', 'tip', 'hp', 'kn', 'an', 'toe'): LM[k + 'R'] = mir(LM[k + 'L'])
P = {k: np.array(x, np.float64) for k, x in LM.items()}

# bones: 0 pelvis 1 spine 2 neck 3 head 4 shL 5 elL 6 hdL 7 shR 8 elR 9 hdR 10 hpL 11 knL 12 hpR 13 knR
# segments: (name, bone, A, B, r0, r1, side, parent, child, blendA, blendB, zone)
# side: -1 only x<XC, +1 only x>=XC, 0 any.  zone: 0 head 1 torso 2 upper arm 3 forearm 4 hand 5 pelvis 6 thigh 7 shin 8 foot 10 neck
S = []
def seg(name, bone, A, B, r0, r1, side, parent, child, bp, bc, zone):
    S.append(dict(name=name, bone=bone, A=P[A], B=P[B], r0=r0, r1=r1, side=side, parent=parent, child=child, bp=bp, bc=bc, zone=zone))
seg('pelvis', 0, 'pelvis', 'spine', 50, 44, 0, None, 1, 18, 18, 5)
seg('spine', 1, 'spine', 'neck', 44, 56, 0, 0, 2, 18, 16, 1)
seg('neck', 2, 'neck', 'head', 18, 17, 0, 1, 3, 16, 12, 10)
seg('head', 3, 'head', 'top', 34, 30, 0, 2, None, 12, 10, 0)
for sd, nm, sg in ((-1, 'L', 'L'), (1, 'R', 'R')):
    b = 4 if sd < 0 else 7
    seg('uarm' + nm, b, 'sh' + sg, 'el' + sg, 18, 15, sd, 1, None, 22, 14, 2)
    seg('farm' + nm, b + 1, 'el' + sg, 'wr' + sg, 15, 11, sd, None, None, 14, 9, 3)
    seg('hand' + nm, b + 2, 'wr' + sg, 'tip' + sg, 11, 9, sd, None, None, 9, 6, 4)
    h0 = 10 if sd < 0 else 12
    seg('thigh' + nm, h0, 'hp' + sg, 'kn' + sg, 30, 20, sd, 0, None, 26, 16, 6)
    seg('shin' + nm, h0 + 1, 'kn' + sg, 'an' + sg, 20, 14, sd, None, None, 16, 10, 7)
    seg('foot' + nm, h0 + 1, 'an' + sg, 'toe' + sg, 16, 8, sd, None, None, 10, 8, 8)
# link blends explicitly (index based)
idx = {s['name']: i for i, s in enumerate(S)}
S[idx['uarmL']]['parent'] = idx['spine']; S[idx['uarmR']]['parent'] = idx['spine']
S[idx['uarmL']]['child'] = idx['farmL']; S[idx['uarmR']]['child'] = idx['farmR']
S[idx['farmL']]['parent'] = idx['uarmL']; S[idx['farmR']]['parent'] = idx['uarmR']
S[idx['farmL']]['child'] = idx['handL']; S[idx['farmR']]['child'] = idx['handR']
S[idx['handL']]['parent'] = idx['farmL']; S[idx['handR']]['parent'] = idx['farmR']
S[idx['thighL']]['parent'] = idx['pelvis']; S[idx['thighR']]['parent'] = idx['pelvis']
S[idx['thighL']]['child'] = idx['shinL']; S[idx['thighR']]['child'] = idx['shinR']
S[idx['shinL']]['parent'] = idx['thighL']; S[idx['shinR']]['parent'] = idx['thighR']
S[idx['shinL']]['child'] = idx['footL']; S[idx['shinR']]['child'] = idx['footR']
S[idx['footL']]['parent'] = idx['shinL']; S[idx['footR']]['parent'] = idx['shinR']
for i, s in enumerate(S):
    if s['parent'] is not None and not isinstance(s['parent'], (int, np.integer)): s['parent'] = idx[s['parent']] if isinstance(s['parent'], str) else s['parent']
S[idx['pelvis']]['parent'] = None; S[idx['pelvis']]['child'] = idx['spine']
S[idx['spine']]['parent'] = idx['pelvis']; S[idx['spine']]['child'] = idx['neck']
S[idx['neck']]['parent'] = idx['spine']; S[idx['neck']]['child'] = idx['head']
S[idx['head']]['parent'] = idx['neck']; S[idx['head']]['child'] = None
NB = 14

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# per segment: sdf, raw t (length units), normalised t
sdf = np.full((n, len(S)), 1e9); traw = np.zeros((n, len(S))); tn = np.zeros((n, len(S)))
for k, s in enumerate(S):
    d = s['B'] - s['A']; L = np.linalg.norm(d); u = d / L
    t = (v - s['A']) @ u; tc = np.clip(t, 0, L); cp = s['A'] + np.outer(tc, u); dist = np.linalg.norm(v - cp, axis=1)
    r = s['r0'] + (s['r1'] - s['r0']) * (tc / L)
    val = dist - r
    if s['side'] < 0: val = np.where(v[:, 0] < XC, val, 1e9)
    elif s['side'] > 0: val = np.where(v[:, 0] >= XC, val, 1e9)
    sdf[:, k] = val; traw[:, k] = t; tn[:, k] = tc / L
win = sdf.argmin(1)
W = np.zeros((n, NB))
for i in range(n):
    k = win[i]; s = S[k]; t = traw[i, k]; L = np.linalg.norm(s['B'] - s['A'])
    a = smooth(-s['bp'], s['bp'], t) if s['parent'] is not None else 1.0
    b = smooth(L - s['bc'], L + s['bc'], t) if s['child'] is not None else 0.0
    ws = a * (1 - b); wp = (1 - a); wc = b
    W[i, s['bone']] += ws
    if s['parent'] is not None: W[i, S[s['parent']]['bone']] += wp
    if s['child'] is not None: W[i, S[s['child']]['bone']] += wc
zone = np.array([S[k]['zone'] for k in win]); zt = tn[np.arange(n), win]
# eyeballs rigid to the head bone, zone 9
W[isEye] = 0; W[isEye, 3] = 1; zone[isEye] = 9; zt[isEye] = 0

# Laplacian smoothing of weights (not across eyes)
deg = np.asarray(adj.sum(1)).ravel(); A = csr_matrix(adj.multiply(1 / np.maximum(deg, 1)[:, None]))
for _ in range(5):
    Wn = A @ W; W = 0.45 * W + 0.55 * Wn; W[isEye] = 0; W[isEye, 3] = 1
# top-4
ti = np.argsort(-W, axis=1)[:, :4]; tw = np.take_along_axis(W, ti, 1); tw = tw / np.maximum(tw.sum(1, keepdims=True), 1e-9)
print('zone histogram', np.bincount(zone, minlength=11))

# --- quantise & pack ---------------------------------------------------------------------------------------
pos = np.round(v * 100).astype(np.int16)
blob = b''.join([pos.tobytes(), f.astype(np.uint16).tobytes(), ti.astype(np.uint8).tobytes(),
                 np.round(tw * 255).astype(np.uint8).tobytes(), zone.astype(np.uint8).tobytes(), np.round(zt * 255).astype(np.uint8).tobytes()])
meta = dict(n=int(n), t=int(len(f)), xc=XC, lm={k: [float(c) for c in x] for k, x in LM.items()}, eyeL=[float(c) for c in eyeL], eyeR=[float(c) for c in eyeR],
            ymin=float(v[:, 1].min()), ymax=float(v[:, 1].max()))
out = '// AUTO-GENERATED by tools/make_body.py from a sculpted body mesh. Do not edit.\n' \
      'const BODY_META = ' + json.dumps(meta) + ';\nconst BODY_B64 = "' + base64.b64encode(blob).decode() + '";\n'
open('src/bodydata.js', 'w').write(out)
print('wrote src/bodydata.js', len(out) // 1024, 'KB')
