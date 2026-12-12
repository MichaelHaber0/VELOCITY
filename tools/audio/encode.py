"""ffmpeg/libvorbis encoding with a decode-verify loop (decoded peak must stay <= -1.0 dBFS and unclipped)."""
import subprocess
import numpy as np
import soundfile as sf

DECODED_PEAK_LIMIT_DB = -1.0
# Chromium's decodeAudioData (ffmpeg Vorbis) drops up to one short Vorbis block-hop at the very end of a stream: measured on the whole
# library in headless Chromium, the decoded buffer is shorter than the file by 0..129 samples at 32/44.1/48 kHz and by 0..257 samples at
# 24 kHz (libvorbis uses larger blocks at low rates); start aligned to 1e-8. So every file carries extra samples (enc_pad): zeros for
# one-shots, the first samples of the loop (wrap-around continuation) for loops. The engine sets loopEnd to the true loop length, and
# the manifest records pad_samples / body_samples per file. tests/audio + tools/audio/gameplay_audio_test.js verify the decoded length.
ENC_PAD = 160


def enc_pad(sr):
    return ENC_PAD if sr >= 30000 else 2 * ENC_PAD   # 24 kHz voices lose up to 257 samples; 22 kHz music stems were measured at 0 but get the same margin


def _enc(wav, ogg, sr, ch, q):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                    '-c:a', 'libvorbis', '-q:a', str(q), '-ar', str(sr), '-ac', str(ch), str(ogg)], check=True)


def pad_tail(y, loop=False, pad=ENC_PAD):
    if loop:
        reps = int(np.ceil(pad / len(y)))
        ext = np.concatenate([y] * reps, axis=0)[:pad]
    else:
        ext = np.zeros((pad,) + y.shape[1:])
    return np.concatenate([y, ext], axis=0)


def encode_verified(x, sr, q, wav_path, ogg_path, max_iter=4, loop=False, pad=None):
    """x: float array (n,) or (n, ch). Writes master wav + ogg; scales x down if the decoded ogg overshoots. Returns (x_final, info)."""
    ch = 1 if x.ndim == 1 else x.shape[1]
    pad = enc_pad(sr) if pad is None else pad
    scale = 1.0
    for it in range(max_iter):
        y = x * scale
        sf.write(str(wav_path), pad_tail(y, loop, pad), sr, subtype='FLOAT')
        _enc(wav_path, ogg_path, sr, ch, q)
        dec, fs = sf.read(str(ogg_path), always_2d=False)
        assert fs == sr, (fs, sr)
        pk = float(np.max(np.abs(dec)))
        pk_db = 20 * np.log10(max(pk, 1e-12))
        if pk_db <= DECODED_PEAK_LIMIT_DB - 0.05 and np.sum(np.abs(dec) >= 0.9999) == 0:
            return y, dict(decoded_peak_db=pk_db, iterations=it + 1, scale=scale, samples=len(dec), pad=pad, body_samples=len(y))
        scale *= 10 ** ((DECODED_PEAK_LIMIT_DB - 0.4 - pk_db) / 20)
    raise RuntimeError(f'could not bring {ogg_path} under {DECODED_PEAK_LIMIT_DB} dBFS')
