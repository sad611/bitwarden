#!/usr/bin/env python3
"""Simula o "Copiar senha" do cofre, para a demo do sniffer ANTES/DEPOIS da
mitigacao — sem precisar do app rodando (que exige Docker/Postgres).

Escreve no clipboard do Windows via API nativa (ctypes), de forma PERSISTENTE:
o valor fica no clipboard do SO mesmo depois deste processo sair — exatamente
como um navegador faz ao copiar. Assim a demo e' fiel.

- Sem mitigacao (--clear 0): escreve a senha e sai; ela PERMANECE no clipboard.
- Com mitigacao (--clear N): escreve, espera N s e LIMPA — igual ao frontend
  (vault-item-card.ts) passou a fazer.

Windows + stdlib apenas. SOMENTE local, educacional.
Uso:  python simulate_copy.py [--password P] [--clear N] [--label X]
"""
import argparse
import ctypes
import time
from ctypes import wintypes

CF_UNICODETEXT = 13
GMEM_MOVEABLE = 0x0002

u32 = ctypes.windll.user32
k32 = ctypes.windll.kernel32
# argtypes/restypes corretos (handles sao ponteiros de 64 bits)
k32.GlobalAlloc.restype = ctypes.c_void_p
k32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
k32.GlobalLock.restype = ctypes.c_void_p
k32.GlobalLock.argtypes = [ctypes.c_void_p]
k32.GlobalUnlock.argtypes = [ctypes.c_void_p]
u32.OpenClipboard.argtypes = [wintypes.HWND]
u32.SetClipboardData.restype = ctypes.c_void_p
u32.SetClipboardData.argtypes = [wintypes.UINT, ctypes.c_void_p]


def set_clipboard(text):
    if not u32.OpenClipboard(None):
        raise ctypes.WinError()
    try:
        u32.EmptyClipboard()
        if text:
            data = text.encode("utf-16-le") + b"\x00\x00"
            h = k32.GlobalAlloc(GMEM_MOVEABLE, len(data))
            p = k32.GlobalLock(h)
            ctypes.memmove(p, data, len(data))
            k32.GlobalUnlock(h)
            u32.SetClipboardData(CF_UNICODETEXT, h)  # o sistema assume a posse
    finally:
        u32.CloseClipboard()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--password", default="Gh!7xQ2$wZ9pL#4k")
    ap.add_argument("--clear", type=float, default=0, help="segundos ate limpar (0 = sem mitigacao)")
    ap.add_argument("--label", default="")
    args = ap.parse_args()
    tag = f"[{args.label}] " if args.label else ""

    set_clipboard(args.password)
    print(f"{tag}senha copiada (persistente): {args.password!r}")

    if args.clear > 0:
        print(f"{tag}mitigacao LIGADA: limpando o clipboard em {args.clear:g}s...")
        time.sleep(args.clear)
        set_clipboard("")
        print(f"{tag}clipboard limpo.")
    else:
        print(f"{tag}mitigacao DESLIGADA: a senha PERMANECE no clipboard apos o processo sair.")


if __name__ == "__main__":
    main()
