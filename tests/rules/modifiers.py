#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Compare the arena's damage transcript with the provided DOS Gold calculation.

Only the user-supplied local copy is read. The emulator runs a bounded damage
calculation without DOS services. This test starts after the raw stack roll,
and omits the separate Genie lottery (which has its own test).
"""
from collections import Counter
import argparse
import hashlib
from pathlib import Path
import struct

from unicorn import Uc, UC_ARCH_X86, UC_MODE_32
from unicorn.x86_const import UC_X86_REG_ESP, UC_X86_REG_ESI, UC_X86_REG_EDI, UC_X86_REG_EIP, UC_X86_REG_FPCW


def observations(binary):
    memory = Uc(UC_ARCH_X86, UC_MODE_32)
    memory.mem_map(0, 0x500000)
    memory.mem_write(0x74ea4, binary[0x74ea4:0x139ea4])
    memory.mem_write(0, binary[0x139ea4:])
    actor, victim, board, stack = 0x200000, 0x200400, 0x210000, 0x300000

    def word(address, value):
        memory.mem_write(address, struct.pack('<I', value))

    def run(start, end):
        memory.emu_start(start, end, count=5000)
        if memory.reg_read(UC_X86_REG_EIP) != end:
            raise RuntimeError('Unexpected end of arithmetic block')

    def place(address, species, hex_number, facing):
        table = 1461340 + 26 * species
        record = binary[table:table + 26]
        word(address + 0x76, species)
        word(address + 0x7a, hex_number)
        word(address + 0x86, facing)
        memory.mem_write(address + 0xba, record)
        return record

    word(0x3ad88, board)
    for attacker in range(66):
        info = place(actor, attacker, 57, 1)
        raw = 17 * (info[14] + info[15]) // 2
        kinds = ['melee', 'moat', 'stone', 'slayer', 'blind']
        if info[16]:
            kinds += ['shot', 'shield', 'spent']
        for defender in range(66):
            for mode in kinds:
                shot = mode in ('shot', 'shield')
                head = 60 if shot else 58  # 51 and 49 on the playable 11 x 9 grid.
                wide = binary[1461340 + 26 * defender + 22] & 1
                place(victim, defender, head + wide, 0xffffffff)
                word(board + 0x325e, int(mode == 'moat'))
                word(stack + 0x24, int(shot))
                word(actor + 0xaa, 2 if mode == 'blind' else 0)
                memory.mem_write(actor + 0x112, bytes([mode == 'slayer']))
                memory.mem_write(victim + 0x114, bytes([mode == 'shield', mode == 'stone']))
                memory.mem_write(actor + 0xca, bytes([0 if mode == 'spent' else info[16]]))
                memory.mem_write(stack + 12, struct.pack('<f', raw))
                memory.reg_write(UC_X86_REG_ESP, stack)
                memory.reg_write(UC_X86_REG_ESI, actor)
                memory.reg_write(UC_X86_REG_EDI, victim)
                memory.reg_write(UC_X86_REG_FPCW, 0x37f)
                run(0x9b1c2, 0x9b3ed)
                run(0x9b437, 0x9b446)
                amount = struct.unpack('<I', memory.mem_read(stack + 8, 4))[0]
                yield f'damage {mode} {attacker} {defender} {amount}'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('game', type=Path, help='locally installed DOS HEROES2.EXE')
    parser.add_argument('transcript', type=Path, help='text output from tests/ai/arena.py --dump')
    parser.add_argument('--output', type=Path, help='write the numeric DOS transcript')
    args = parser.parse_args()
    binary = args.game.read_bytes()
    if hashlib.sha256(binary).hexdigest() != '255a6aca4c40f32dece105a65bea9ae5b3d83fbcf41a25dd139d2f1ef19e943f':
        raise SystemExit('Different DOS release. This test requires the matching executable.')
    expected = list(observations(binary))
    if args.output:
        args.output.write_text('\n'.join(expected) + '\n', encoding='ascii')
    rows = [r for r in args.transcript.read_text(encoding='ascii').splitlines() if r.startswith('damage ')]
    if len(expected) != 25146 or len(rows) != len(expected):
        raise SystemExit(f'Incomplete damage observations. DOS {len(expected)} and engine {len(rows)}')
    delta = [(a, b) for a, b in zip(expected, rows) if a != b]
    print(f'{len(rows)} comparisons, {len(delta)} mismatches')
    if delta:
        print(Counter(a.split()[1] for a, _ in delta), delta[:5])
        raise SystemExit(1)


if __name__ == '__main__':
    main()
