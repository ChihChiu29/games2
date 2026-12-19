#!/usr/bin/env python3
"""Generate a cozy, upbeat, seamlessly looping Standard MIDI File (SMF Format 1)
for StepParty's walking background music (`res/raw/bgm_walk.mid`).

16 bars at 116 BPM in C Major (C -> Am -> F -> G -> Em -> Am -> Dm -> G7 -> ...),
using General MIDI voices (Celesta lead, Marimba chords, Acoustic Bass, soft
percussion) with clean Note-Offs on every track for gapless MediaPlayer looping.
"""

from __future__ import annotations

from pathlib import Path
import struct

ROOT = Path(__file__).resolve().parent.parent
OUT_MID = ROOT / "src" / "android" / "app" / "src" / "main" / "res" / "raw" / "bgm_walk.mid"

PPQ = 480  # ticks per quarter note
BPM = 116
TEMPO_US = int(60_000_000 / BPM)


def vlq(value: int) -> bytes:
    """Encode an integer as a MIDI variable-length quantity."""
    out = [value & 0x7F]
    value >>= 7
    while value:
        out.append((value & 0x7F) | 0x80)
        value >>= 7
    return bytes(reversed(out))


def make_track(events: list[tuple[int, bytes]]) -> bytes:
    """Build an MTrk chunk from absolute-tick (tick, raw_msg) tuples."""
    events_sorted = sorted(events, key=lambda e: e[0])
    body = bytearray()
    last_tick = 0
    for tick, msg in events_sorted:
        delta = max(0, tick - last_tick)
        body.extend(vlq(delta))
        body.extend(msg)
        last_tick = tick
    # End of track meta-event
    body.extend(vlq(0))
    body.extend(b"\xFF\x2F\x00")
    return b"MTrk" + struct.pack(">I", len(body)) + bytes(body)


def note_on(ch: int, pitch: int, vel: int) -> bytes:
    return bytes([0x90 | (ch & 0x0F), pitch & 0x7F, vel & 0x7F])


def note_off(ch: int, pitch: int) -> bytes:
    return bytes([0x80 | (ch & 0x0F), pitch & 0x7F, 0])


def program_change(ch: int, prog: int) -> bytes:
    return bytes([0xC0 | (ch & 0x0F), prog & 0x7F])


def control_change(ch: int, cc: int, val: int) -> bytes:
    return bytes([0xB0 | (ch & 0x0F), cc & 0x7F, val & 0x7F])


def add_note(events: list[tuple[int, bytes]], ch: int, beat: float, dur_beats: float, pitch: int, vel: int) -> None:
    t0 = int(round(beat * PPQ))
    t1 = int(round((beat + dur_beats) * PPQ))
    if t1 <= t0:
        t1 = t0 + 10
    events.append((t0, note_on(ch, pitch, vel)))
    events.append((t1, note_off(ch, pitch)))


def build_midi() -> bytes:
    # Track 0: Tempo & time signature
    tempo_events: list[tuple[int, bytes]] = [
        (0, b"\xFF\x58\x04\x04\x02\x18\x08"),  # 4/4 time
        (0, b"\xFF\x51\x03" + TEMPO_US.to_bytes(3, "big")),
    ]

    # Track 1 (Ch 0): Cheerful Celesta / Music Box lead melody (16 bars = 64 beats)
    # MIDI note numbers: C5=72, D5=74, E5=76, F5=77, G5=79, A5=81, B5=83, C6=84
    melody_events: list[tuple[int, bytes]] = [
        (0, program_change(0, 8)),         # GM 8: Celesta
        (0, control_change(0, 7, 102)),    # Channel volume
        (0, control_change(0, 10, 64)),    # Center pan
    ]
    melody_notes = [
        # Bar 1-4 (C - G - Am - F): bouncy sunny walk
        (0.0, 0.45, 76, 88), (0.5, 0.45, 79, 86), (1.0, 0.90, 84, 94), (2.0, 0.45, 83, 84), (2.5, 0.45, 79, 82), (3.0, 0.85, 76, 86),
        (4.0, 0.45, 74, 84), (4.5, 0.45, 76, 86), (5.0, 0.90, 79, 92), (6.0, 0.45, 77, 84), (6.5, 0.45, 74, 82), (7.0, 0.85, 79, 86),
        (8.0, 0.45, 81, 90), (8.5, 0.45, 84, 92), (9.0, 0.90, 83, 90), (10.0, 0.45, 79, 84), (10.5, 0.45, 76, 82), (11.0, 0.85, 72, 84),
        (12.0, 0.45, 77, 88), (12.5, 0.45, 81, 90), (13.0, 0.90, 79, 92), (14.0, 0.45, 76, 84), (14.5, 0.45, 74, 82), (15.0, 0.85, 72, 86),

        # Bar 5-8 (C - Em - F - G7): playful skip
        (16.0, 0.45, 72, 84), (16.5, 0.45, 76, 86), (17.0, 0.45, 79, 90), (17.5, 0.45, 84, 94), (18.0, 0.90, 81, 90), (19.0, 0.85, 79, 86),
        (20.0, 0.45, 76, 84), (20.5, 0.45, 79, 88), (21.0, 0.90, 83, 92), (22.0, 0.45, 81, 86), (22.5, 0.45, 79, 84), (23.0, 0.85, 76, 86),
        (24.0, 0.45, 77, 88), (24.5, 0.45, 79, 88), (25.0, 0.90, 81, 92), (26.0, 0.45, 84, 94), (26.5, 0.45, 81, 88), (27.0, 0.85, 77, 86),
        (28.0, 0.45, 79, 90), (28.5, 0.45, 77, 86), (29.0, 0.45, 74, 84), (29.5, 0.45, 71, 82), (30.0, 1.75, 74, 88),

        # Bar 9-12 (Am - F - C - G): cozy B-section
        (32.0, 0.45, 81, 88), (32.5, 0.45, 83, 88), (33.0, 0.90, 84, 94), (34.0, 0.45, 81, 86), (34.5, 0.45, 79, 84), (35.0, 0.85, 76, 86),
        (36.0, 0.45, 77, 88), (36.5, 0.45, 81, 90), (37.0, 0.90, 84, 94), (38.0, 0.45, 81, 86), (38.5, 0.45, 77, 84), (39.0, 0.85, 76, 84),
        (40.0, 0.45, 76, 86), (40.5, 0.45, 79, 90), (41.0, 0.90, 84, 94), (42.0, 0.45, 86, 92), (42.5, 0.45, 84, 90), (43.0, 0.85, 79, 86),
        (44.0, 0.45, 79, 88), (44.5, 0.45, 81, 90), (45.0, 0.90, 83, 92), (46.0, 0.45, 79, 86), (46.5, 0.45, 77, 84), (47.0, 0.85, 74, 86),

        # Bar 13-16 (F - G - Em - Am - Dm - G7 - C): happy turnaround back to bar 1
        (48.0, 0.45, 77, 88), (48.5, 0.45, 81, 90), (49.0, 0.90, 84, 94), (50.0, 0.45, 83, 88), (50.5, 0.45, 81, 86), (51.0, 0.85, 79, 88),
        (52.0, 0.45, 76, 86), (52.5, 0.45, 79, 88), (53.0, 0.90, 81, 90), (54.0, 0.45, 79, 86), (54.5, 0.45, 76, 84), (55.0, 0.85, 72, 84),
        (56.0, 0.45, 74, 86), (56.5, 0.45, 77, 88), (57.0, 0.45, 81, 90), (57.5, 0.45, 79, 88), (58.0, 0.90, 74, 86), (59.0, 0.85, 79, 88),
        (60.0, 0.45, 84, 94), (60.5, 0.45, 79, 86), (61.0, 0.45, 76, 84), (61.5, 0.45, 79, 86), (62.0, 1.75, 72, 90),
    ]
    for beat, dur, pitch, vel in melody_notes:
        add_note(melody_events, 0, beat, dur, pitch, vel)

    # Track 2 (Ch 1): Warm Marimba offbeat chord accompaniment
    chord_events: list[tuple[int, bytes]] = [
        (0, program_change(1, 12)),        # GM 12: Marimba
        (0, control_change(1, 7, 74)),
        (0, control_change(1, 10, 48)),    # Slight left pan
    ]
    # 16 bars of chords (root + 3rd + 5th around C4=60)
    progression = [
        (60, 64, 67),  # 1: C
        (55, 59, 62),  # 2: G
        (57, 60, 64),  # 3: Am
        (53, 57, 60),  # 4: F
        (60, 64, 67),  # 5: C
        (52, 55, 59),  # 6: Em
        (53, 57, 60),  # 7: F
        (55, 59, 65),  # 8: G7
        (57, 60, 64),  # 9: Am
        (53, 57, 60),  # 10: F
        (60, 64, 67),  # 11: C
        (55, 59, 62),  # 12: G
        (53, 57, 60),  # 13: F
        (52, 55, 59),  # 14: Em
        (50, 53, 57),  # 15: Dm
        (60, 64, 67),  # 16: C
    ]
    for bar_idx, chord in enumerate(progression):
        base = bar_idx * 4.0
        # Gentle walking-pace chord pulses on beats 0.5, 1.5, 2.5, 3.5
        for sub in (0.5, 1.5, 2.5, 3.5):
            for n in chord:
                add_note(chord_events, 1, base + sub, 0.32, n, 58)

    # Track 3 (Ch 2): Bouncy Acoustic Bass walking line
    bass_events: list[tuple[int, bytes]] = [
        (0, program_change(2, 32)),        # GM 32: Acoustic Bass
        (0, control_change(2, 7, 82)),
        (0, control_change(2, 10, 78)),    # Slight right pan
    ]
    bass_roots = [48, 43, 45, 41, 48, 40, 41, 43, 45, 41, 48, 43, 41, 40, 38, 48]
    for bar_idx, root in enumerate(bass_roots):
        base = bar_idx * 4.0
        fifth = root + 7 if root + 7 <= 55 else root - 5
        add_note(bass_events, 2, base + 0.0, 0.75, root, 78)
        add_note(bass_events, 2, base + 2.0, 0.75, fifth, 72)

    # Track 4 (Ch 9): Soft walking percussion (GM Drum Channel 9: 76 Hi Woodblock, 77 Low Woodblock, 82 Shaker)
    perc_events: list[tuple[int, bytes]] = [
        (0, control_change(9, 7, 56)),
    ]
    for bar_idx in range(16):
        base = bar_idx * 4.0
        add_note(perc_events, 9, base + 0.0, 0.15, 77, 52)  # Soft low woodblock on 1
        add_note(perc_events, 9, base + 1.0, 0.15, 82, 42)  # Shaker on 2
        add_note(perc_events, 9, base + 2.0, 0.15, 76, 48)  # Soft high woodblock on 3
        add_note(perc_events, 9, base + 3.0, 0.15, 82, 42)  # Shaker on 4
        if bar_idx % 4 == 3:
            add_note(perc_events, 9, base + 3.5, 0.15, 76, 44)  # Little pickup tap

    # Ensure every track spans exactly 64 beats cleanly (add a harmless meta marker at tick 64*PPQ on Track 0)
    end_tick = 64 * PPQ
    tempo_events.append((end_tick, b"\xFF\x06\x04loop"))

    tracks = [
        make_track(tempo_events),
        make_track(melody_events),
        make_track(chord_events),
        make_track(bass_events),
        make_track(perc_events),
    ]
    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), PPQ)
    return header + b"".join(tracks)


def main() -> None:
    OUT_MID.parent.mkdir(parents=True, exist_ok=True)
    data = build_midi()
    OUT_MID.write_bytes(data)
    print(f"Generated {OUT_MID} ({len(data)} bytes, 16 bars @ {BPM} BPM)")


if __name__ == "__main__":
    main()
