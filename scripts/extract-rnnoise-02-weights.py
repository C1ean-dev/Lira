#!/usr/bin/env python3
"""
Deterministic extractor for RNNoise 0.2 (model 0b50c45) weights and DSP tables.

Reads `src/rnnoise_data.c`, `src/rnnoise_tables.c`, `src/denoise.c`, and
`model_version` from `--ref-dir` (defaulting to `%TEMP%/rnnoise-v02-ref`),
validates every array shape and sparse index block, and writes:
  - native/rnnoise-rust/assets/rnnoise_02_weights.bin (16-byte aligned binary)
  - native/rnnoise-rust/src/tables.rs (EBAND_20MS, FFT_BITREV, FFT_TWIDDLES, HALF_WINDOW, DCT_TABLE)
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import struct
import tarfile
import tempfile
from pathlib import Path

EXPECTED_MODEL_ID = "0b50c45"
MAGIC = b"RN02"
FORMAT_VERSION = 1
MODEL_ID_U32 = 0x00B50C45
EXPECTED_BIN_SIZE = 1_312_608


def ensure_ref_sources(ref_dir: Path) -> None:
    data_c = ref_dir / "src" / "rnnoise_data.c"
    if data_c.exists():
        return
    tar_path = ref_dir / "rnnoise_data-0b50c45.tar.gz"
    if not tar_path.exists():
        raise FileNotFoundError(f"Missing both {data_c} and {tar_path}")
    with tarfile.open(tar_path, "r:gz") as tf:
        tf.extractall(ref_dir)
    if not data_c.exists():
        raise FileNotFoundError(f"Failed to extract {data_c} from {tar_path}")


def check_model_version(ref_dir: Path) -> None:
    mv_path = ref_dir / "model_version"
    if mv_path.exists():
        mv = mv_path.read_text(encoding="utf-8").strip()
        if mv != EXPECTED_MODEL_ID:
            raise ValueError(f"Unexpected model_version {mv!r}, expected {EXPECTED_MODEL_ID!r}")


def parse_c_array(text: str, symbol: str, expected_len: int | None = None) -> list[str]:
    pattern = re.compile(
        rf"\b{re.escape(symbol)}\[([^\]]*)\]\s*=\s*\{{(.*?)\}};",
        re.DOTALL,
    )
    match = pattern.search(text)
    if not match:
        raise ValueError(f"Array symbol {symbol!r} not found")
    declared = match.group(1).strip()
    body = re.sub(r"/\*.*?\*/", "", match.group(2), flags=re.DOTALL)
    # Split on comma and strip whitespace
    tokens = [tok.strip() for tok in body.split(",") if tok.strip()]
    if declared.isdigit():
        decl_len = int(declared)
        if len(tokens) != decl_len:
            raise ValueError(f"{symbol}: parsed {len(tokens)} items, declared [{decl_len}]")
    if expected_len is not None and len(tokens) != expected_len:
        raise ValueError(f"{symbol}: parsed {len(tokens)} items, expected {expected_len}")
    return tokens


def parse_c_pair_array(text: str, symbol: str, expected_len: int) -> list[tuple[float, float]]:
    pattern = re.compile(
        rf"\b{re.escape(symbol)}\[([^\]]*)\]\s*=\s*\{{(.*?)\}};",
        re.DOTALL,
    )
    match = pattern.search(text)
    if not match:
        raise ValueError(f"Pair array symbol {symbol!r} not found")
    body = match.group(2)
    pairs = re.findall(r"\{\s*([+-]?[^,}]+?)\s*,\s*([+-]?[^,}]+?)\s*\}", body)
    if len(pairs) != expected_len:
        raise ValueError(f"{symbol}: parsed {len(pairs)} pairs, expected {expected_len}")
    out: list[tuple[float, float]] = []
    for a, b in pairs:
        out.append((float(a.rstrip("fF")), float(b.rstrip("fF"))))
    return out


def to_floats(tokens: list[str]) -> list[float]:
    return [float(tok.rstrip("fF")) for tok in tokens]


def to_i8(tokens: list[str]) -> list[int]:
    vals = [int(tok) for tok in tokens]
    for v in vals:
        if v < -128 or v > 127:
            raise ValueError(f"int8 out of range: {v}")
    return vals


def to_u16_sparse_idx(tokens: list[str], nb_in: int = 384, nb_out: int = 1152) -> list[int]:
    vals = [int(tok) for tok in tokens]
    pos = 0
    rows_covered = 0
    total_blocks = 0
    while pos < len(vals):
        nb_blocks = vals[pos]
        if nb_blocks < 0 or nb_blocks > 65535:
            raise ValueError(f"Invalid block count {nb_blocks}")
        pos += 1
        if pos + nb_blocks > len(vals):
            raise ValueError("Truncated sparse index block")
        for _ in range(nb_blocks):
            col = vals[pos]
            if col < 0 or col + 3 >= nb_in or (col & 0x3) != 0:
                raise ValueError(f"Invalid sparse col position {col} for nb_in={nb_in}")
            pos += 1
        rows_covered += 8
        total_blocks += nb_blocks
    if rows_covered != nb_out:
        raise ValueError(f"Sparse index covered {rows_covered} rows, expected {nb_out}")
    if total_blocks != 4608:
        raise ValueError(f"Expected 4608 sparse blocks, got {total_blocks}")
    return vals


def pad_to_16(buf: bytearray) -> None:
    rem = len(buf) % 16
    if rem:
        buf.extend(b"\x00" * (16 - rem))


def build_weights_bin(data_c: str) -> bytes:
    buf = bytearray()
    buf.extend(struct.pack("<4sIII", MAGIC, FORMAT_VERSION, MODEL_ID_U32, 0))

    def push_f32(sym: str, expected_len: int) -> None:
        vals = to_floats(parse_c_array(data_c, sym, expected_len))
        buf.extend(struct.pack(f"<{expected_len}f", *vals))
        pad_to_16(buf)

    def push_i8(sym: str, expected_len: int) -> None:
        vals = to_i8(parse_c_array(data_c, sym, expected_len))
        buf.extend(struct.pack(f"<{expected_len}b", *vals))
        pad_to_16(buf)

    def push_u16_idx(sym: str, expected_len: int) -> None:
        vals = to_u16_sparse_idx(parse_c_array(data_c, sym, expected_len))
        buf.extend(struct.pack(f"<{expected_len}H", *vals))
        pad_to_16(buf)

    # conv1 (dense float: 195 -> 128)
    push_f32("conv1_weights_float", 24_960)
    push_f32("conv1_bias", 128)

    # conv2 (dense int8 8x4: 384 -> 384)
    push_i8("conv2_weights_int8", 147_456)
    push_f32("conv2_scale", 384)
    push_f32("conv2_bias", 384)

    # gru1_input, gru2_input, gru3_input (sparse int8 8x4: 384 -> 1152)
    for prefix in ("gru1_input", "gru2_input", "gru3_input"):
        push_i8(f"{prefix}_weights_int8", 147_456)
        push_u16_idx(f"{prefix}_weights_idx", 4_752)
        push_f32(f"{prefix}_scale", 1_152)
        push_f32(f"{prefix}_bias", 1_152)

    # gru1_recurrent, gru2_recurrent, gru3_recurrent (sparse int8 8x4 + diag: 384 -> 1152)
    for prefix in ("gru1_recurrent", "gru2_recurrent", "gru3_recurrent"):
        push_i8(f"{prefix}_weights_int8", 147_456)
        push_u16_idx(f"{prefix}_weights_idx", 4_752)
        push_f32(f"{prefix}_weights_diag", 1_152)
        push_f32(f"{prefix}_scale", 1_152)
        push_f32(f"{prefix}_bias", 1_152)

    # dense_out (dense float: 384 -> 32)
    push_f32("dense_out_weights_float", 12_288)
    push_f32("dense_out_bias", 32)

    # vad_dense (dense float: 384 -> 1)
    push_f32("vad_dense_weights_float", 384)
    push_f32("vad_dense_bias", 1)

    if len(buf) != EXPECTED_BIN_SIZE:
        raise RuntimeError(f"Expected {EXPECTED_BIN_SIZE} bytes, built {len(buf)} bytes")
    return bytes(buf)


def fmt_f32(v: float) -> str:
    # Pack/unpack float32 to match exact f32 representation from C literals
    f32 = struct.unpack("<f", struct.pack("<f", v))[0]
    if f32 == 0.0:
        return "-0.0_f32" if str(v).startswith("-") else "0.0_f32"
    return f"{f32:.9g}_f32"


def format_list(items: list[str], per_line: int, indent: str = "    ") -> str:
    lines = []
    for i in range(0, len(items), per_line):
        lines.append(indent + ", ".join(items[i : i + per_line]) + ",")
    return "\n".join(lines)


def build_tables_rs(tables_c: str, denoise_c: str) -> str:
    eband = [int(x) for x in parse_c_array(denoise_c, "eband20ms", 34)]
    bitrev = [int(x) for x in parse_c_array(tables_c, "fft_bitrev", 960)]
    twiddles = parse_c_pair_array(tables_c, "fft_twiddles", 960)
    half_window = to_floats(parse_c_array(tables_c, "rnn_half_window", 480))
    dct_table = to_floats(parse_c_array(tables_c, "rnn_dct_table", 1024))

    parts = [
        "// Auto-generated from upstream xiph/rnnoise v0.2 (src/rnnoise_tables.c & src/denoise.c).",
        "// Do not edit manually; regenerate via `python scripts/extract-rnnoise-02-weights.py`.",
        "",
        "pub const EBAND_20MS: [usize; 34] = [",
        format_list([str(x) for x in eband], 17),
        "];",
        "",
        "pub const FFT_BITREV: [u16; 960] = [",
        format_list([str(x) for x in bitrev], 16),
        "];",
        "",
        "pub const FFT_TWIDDLES: [(f32, f32); 960] = [",
        format_list([f"({fmt_f32(r)}, {fmt_f32(i)})" for r, i in twiddles], 4),
        "];",
        "",
        "pub const HALF_WINDOW: [f32; 480] = [",
        format_list([fmt_f32(x) for x in half_window], 6),
        "];",
        "",
        "pub const DCT_TABLE: [f32; 1024] = [",
        format_list([fmt_f32(x) for x in dct_table], 6),
        "];",
        "",
    ]
    return "\n".join(parts)


def main() -> None:
    default_ref = Path(tempfile.gettempdir()) / "rnnoise-v02-ref"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref-dir", type=Path, default=default_ref)
    args = parser.parse_args()

    ref_dir: Path = args.ref_dir
    ensure_ref_sources(ref_dir)
    check_model_version(ref_dir)

    repo_root = Path(__file__).resolve().parent.parent
    out_bin = repo_root / "native" / "rnnoise-rust" / "assets" / "rnnoise_02_weights.bin"
    out_tables = repo_root / "native" / "rnnoise-rust" / "src" / "tables.rs"
    out_bin.parent.mkdir(parents=True, exist_ok=True)
    out_tables.parent.mkdir(parents=True, exist_ok=True)

    data_c = (ref_dir / "src" / "rnnoise_data.c").read_text(encoding="utf-8", errors="replace")
    tables_c = (ref_dir / "src" / "rnnoise_tables.c").read_text(encoding="utf-8", errors="replace")
    denoise_c = (ref_dir / "src" / "denoise.c").read_text(encoding="utf-8", errors="replace")

    bin_bytes = build_weights_bin(data_c)
    out_bin.write_bytes(bin_bytes)

    tables_src = build_tables_rs(tables_c, denoise_c)
    out_tables.write_text(tables_src, encoding="utf-8")

    sha = hashlib.sha256(bin_bytes).hexdigest()
    print(f"Wrote {out_bin} ({len(bin_bytes):,} bytes, sha256={sha})")
    print(f"Wrote {out_tables} ({len(tables_src):,} chars)")


if __name__ == "__main__":
    main()
