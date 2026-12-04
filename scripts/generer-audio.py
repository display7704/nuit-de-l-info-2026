"""Recréer les pistes du musée avec Piper 1.3, lameenc et une voix SIWIS locale."""
import argparse
import json
import os
import subprocess
from pathlib import Path

import lameenc
import numpy as np
from piper import PiperVoice, SynthesisConfig


ROOT = Path(__file__).resolve().parents[1]
PRONUNCIATIONS = {
    'Hornsea 2': 'Horne-si deux',
    'COP21': 'Cop vingt et un',
    'l’OMS': 'l’Organisation mondiale de la santé',
}


def voiced_section(samples, sample_rate):
    """Garder la respiration et retirer le silence de synthèse aux extrémités."""
    audible = np.flatnonzero(np.abs(samples) > 0.003)
    if not audible.size:
        raise ValueError("La synthèse a produit une phrase silencieuse")
    pad = round(sample_rate * 0.065)
    samples = samples[max(0, audible[0]-pad):audible[-1]+pad+1].copy()
    n = min(round(sample_rate * 0.008), len(samples)//2)
    if n:
        fade = np.linspace(0, 1, n)
        samples[:n] *= fade
        samples[-n:] *= fade[::-1]
    return (np.clip(samples, -1, 1) * 29500).astype('<i2').tobytes()


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('model', type=Path, help='Fichier .onnx accompagné de son .onnx.json')
    model = args.parse_args().model
    # Les textes présentés dans le navigateur sont la source de chaque piste.
    node = os.environ.get('MUSEUM_NODE', 'node')
    script = "import {tracks} from './audio-textes.mjs'; process.stdout.write(JSON.stringify(tracks));"
    tracks = json.loads(subprocess.check_output([node, '--input-type=module', '-e', script], cwd=ROOT))
    voice = PiperVoice.load(model)
    config = SynthesisConfig(length_scale=1.03, noise_scale=0.56, noise_w_scale=0.72)
    hz = voice.config.sample_rate
    destination = ROOT / 'assets' / 'audio'
    destination.mkdir(parents=True, exist_ok=True)
    offsets = {}
    for key, paragraphs in tracks.items():
        pcm = bytearray(round(hz * 0.09) * 2)
        starts = []
        for paragraph in paragraphs:
            starts.append(round(len(pcm) / (2 * hz), 3))
            for word, pronunciation in PRONUNCIATIONS.items():
                paragraph = paragraph.replace(word, pronunciation)
            sentences = list(voice.synthesize(paragraph, syn_config=config))
            if not sentences:
                raise ValueError(f'Piste vide : {key}')
            for i, sentence in enumerate(sentences):
                if i:
                    pcm.extend(bytes(round(hz * 0.28) * 2))
                pcm.extend(voiced_section(sentence.audio_float_array, hz))
            pcm.extend(bytes(round(hz * 0.42) * 2))
        encoder = lameenc.Encoder()
        encoder.set_in_sample_rate(hz)
        encoder.set_channels(1)
        encoder.set_bit_rate(80)
        encoder.set_quality(2)
        data = encoder.encode(bytes(pcm)) + encoder.flush()
        (destination / f'{key}.mp3').write_bytes(data)
        offsets[key] = {'starts': starts, 'seconds': round(len(pcm) / (2 * hz), 2)}
        print(f'{key}: {offsets[key]["seconds"]:.1f} s, {len(data)//1024} Kio', flush=True)
    content = '// Repères de lecture mesurés dans les pistes SIWIS.\nexport const recordings = '
    (ROOT / 'audio-reperes.mjs').write_text(content+json.dumps(offsets, indent=2)+';\n', encoding='utf-8')


if __name__ == '__main__':
    main()
