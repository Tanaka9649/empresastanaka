"""Transcreve um áudio em português com tempos por palavra (faster-whisper, CPU).
Uso: python transcrever.py entrada.wav saida.json [modelo]"""
import json
import sys

from faster_whisper import WhisperModel

entrada, saida = sys.argv[1], sys.argv[2]
modelo = sys.argv[3] if len(sys.argv) > 3 else "small"

model = WhisperModel(modelo, device="cpu", compute_type="int8")
segments, _ = model.transcribe(entrada, language="pt", word_timestamps=True, vad_filter=True)

palavras = []
for seg in segments:
    for w in seg.words or []:
        t = w.word.strip()
        if t:
            palavras.append({"t": t, "ini": round(w.start, 2), "fim": round(w.end, 2)})

with open(saida, "w", encoding="utf-8") as f:
    json.dump(palavras, f, ensure_ascii=False)
print(len(palavras))
