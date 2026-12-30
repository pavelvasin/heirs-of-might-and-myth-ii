#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Record the DOS Gold line-of-fire penalty with individual wall sections present."""
from pathlib import Path
import argparse
import hashlib
import struct
from unicorn import Uc, UC_ARCH_X86, UC_MODE_32
from unicorn.x86_const import (UC_X86_REG_EAX, UC_X86_REG_EBX, UC_X86_REG_ECX, UC_X86_REG_EDX,
                              UC_X86_REG_ESP, UC_X86_REG_EIP, UC_X86_REG_FPCW)


def record(binary):
    if hashlib.sha256(binary).hexdigest() != '255a6aca4c40f32dece105a65bea9ae5b3d83fbcf41a25dd139d2f1ef19e943f':
        raise SystemExit('This arithmetic test requires Gold 1.01 DOS build 33438.')
    m = Uc(UC_ARCH_X86, UC_MODE_32)
    m.mem_map(0, 0x500000)
    m.mem_write(0x74ea4, binary[0x74ea4:0x139ea4])
    m.mem_write(0, binary[0x139ea4:])
    board, stack, end = 0x210000, 0x300000, 0x400000
    m.mem_write(stack, struct.pack('<I', end))
    m.mem_write(board + 0xf333, struct.pack('<I', 1))
    # Each position gets one bit per independent obstruction, top to bottom.
    # Also check a fully open wall and an intact wall as separate controls.
    masks = [1 << i for i in range(9)] + [0, 511]
    cells = [i + 1 + 2 * (i // 11) for i in range(99)]
    result = [0] * (99 * 99)
    for bit, mask in enumerate(masks):
        segments = [1, 3, 5, 7, 0, 2, 6, 8]
        states = bytes(0 if mask & (1 << row) else 2 for row in segments)
        m.mem_write(board + 0x3262, states)
        m.mem_write(board + 0x325a, struct.pack('<I', 4 if mask & 16 else 0))
        for a, start in enumerate(cells):
            for b, target in enumerate(cells):
                m.reg_write(UC_X86_REG_ESP, stack)
                m.reg_write(UC_X86_REG_EAX, board)
                m.reg_write(UC_X86_REG_EDX, 0)
                m.reg_write(UC_X86_REG_EBX, start)
                m.reg_write(UC_X86_REG_ECX, target)
                m.reg_write(UC_X86_REG_FPCW, 0x37f)
                m.emu_start(0x96f89, end, count=16000)
                if m.reg_read(UC_X86_REG_EIP) != end:
                    raise RuntimeError('Line-of-fire calculation did not return')
                hit = m.reg_read(UC_X86_REG_EAX)
                if hit not in (0, 1):
                    raise RuntimeError('Invalid result')
                result[99 * a + b] |= hit << bit
    for k in range(0, len(result), 99):
        yield ''.join(f'{v:03x}' for v in result[k:k + 99])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('game', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    rows = list(record(args.game.read_bytes()))
    args.output.write_text('\n'.join(rows) + '\n', encoding='ascii')
    print('Recorded 99 × 99 × 11 wall tests')
