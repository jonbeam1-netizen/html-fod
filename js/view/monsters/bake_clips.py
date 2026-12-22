"""Cuts the moves of the human-shaped monsters out of the full pack and writes js/view/monsters/clips.json + clips.bin
(same format as assets/anim/humanoid.bin, read by decode() in js/view/anim.js). Source: Quaternius Universal Animation Library 1 + 2 (CC0).
   python -I tools/anim/bake.py --all            once: every clip into tools/out/anim/
   python -I js/view/monsters/bake_clips.py      this table"""
import json, os, struct
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..', '..'); SRC = os.path.join(ROOT, 'tools/out/anim')
# our name: clip in the pack, or a list of pieces (clip, from s, to s) put one after the other; None = to the end. Walks and runs of the living come from the main set.
def dirs(o, src): return {o + '_' + a: src % b for a, b in (('f', 'Fwd'), ('fl', 'Fwd_L'), ('fr', 'Fwd_R'), ('b', 'Bwd'), ('bl', 'Bwd_L'), ('br', 'Bwd_R'))}
TABLE = {
  **dirs('z', 'Zombie_Walk_%s_Loop'), 'zrun_f': 'Zombie_Run_Fwd_Loop', 'zrun_b': 'Zombie_Run_Bwd_Loop', 'sprint_f': 'Sprint_Loop',
  'zidle': 'Zombie_Idle_Loop', 'idle': 'Idle_Loop', 'guard': 'Idle_Shield_Loop', 'ready': 'Sword_Idle', 'look': 'Idle_LookAround_Loop', 'tired': 'Idle_Tired_Loop',
  'broken': [('Idle_Shield_Break', 0.07, None)], 'hit0': 'Hit_Chest', 'hit1': 'Hit_Head', 'hit2': 'Hit_Shoulder_L', 'hit3': 'Hit_Shoulder_R', 'hit4': 'Hit_Stomach',
  'rise': 'LayToIdle', 'dig': [('Zombie_Spawn', 0.6, None)],
  'chop': [('TreeChopping_Loop', 0.43, 0.97), ('TreeChopping_Loop', 0.0333, 0.32)], 'mine': [('Mining_Loop', 0.5, 0.9), ('Mining_Loop', 0.0333, 0.4)],
  'scratch': 'Zombie_Scratch', 'slashA': [('Sword_Regular_A', 0, None), ('Sword_Regular_A_Rec', 0.0333, None)], 'heavyC': [('Sword_Heavy_C', 0, None), ('Sword_Heavy_C_Rec', 0.0333, None)],
  'swing': 'Sword_Attack', 'over': [('Sword_Regular_C', 0.1, None)], 'pound': 'Sword_GroundPound', 'throw': 'OverhandThrow', 'punch': 'Punch_Cross',
  'bow': [('Bow_Notch', 0, 1.2), ('Bow_Shoot', 0.0333, None)], 'spell': [('Spell_Double_Enter', 0, None), ('Spell_Double_Shoot_Loop', 0.0333, None), ('Spell_Double_Exit', 0.0333, None)], 'burst': 'MonsterTransformation',
}
def main():
    J = json.load(open(os.path.join(SRC, 'clips.json'))); D = open(os.path.join(SRC, 'humanoid.bin'), 'rb').read(); st = (3 + len(J['bones']) * 3) * 2; out = bytearray(); clips = {}
    for name, parts in TABLE.items():
        o0 = len(out) // 2; n = 0; d = 0.0; loop = isinstance(parts, str) and J['clips'][parts].get('loop')
        for src, a, b in ([(parts, 0, None)] if isinstance(parts, str) else parts):
            c = J['clips'][src]; fps = (c['n'] - 1) / c['d']; i = round(a * fps); k = c['n'] - 1 if b is None else min(c['n'] - 1, round(b * fps)); o = c['o'] * 2; out += D[o + i * st:o + (k + 1) * st]; d += (k - i + (1 if n else 0)) / fps; n += k - i + 1
        clips['m_' + name] = {'o': o0, 'n': n, 'd': round(d, 4), **({'loop': 1} if loop else {})}
    json.dump({'source': 'Quaternius Universal Animation Library 1 + 2 (CC0), cut by bake_clips.py', 'bones': J['bones'], 'clips': clips}, open(os.path.join(HERE, 'clips.json'), 'w'), separators=(',', ':')); open(os.path.join(HERE, 'clips.bin'), 'wb').write(out); print(len(clips), 'clips', len(out) // 1024, 'KB')
main()
