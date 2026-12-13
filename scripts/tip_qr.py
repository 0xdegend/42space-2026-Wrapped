# The tip address as a QR code: public/art/tip-qr.svg, drawn by the tip panel on the story's last screen.
#
#   python3 -I scripts/tip_qr.py
#
# Reads the address from lib/creator.ts, so the code and the page cannot disagree: run it again after changing the
# address there. No packages: the code is small enough to make here (version 3, 29 x 29, error correction M, which
# holds exactly the 42 characters of an address). It holds the bare address, the one form every wallet's scanner
# reads on every network.
import os
import re
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 29  # version 3
DATA, ECC = 44, 26  # codewords, error correction M, one block
INK, PAPER, QUIET = "#120917", "#ffffff", 4  # the standard asks for four clear modules around the code


def address():
    src = open(os.path.join(HERE, "lib", "creator.ts"), encoding="utf-8").read()
    found = re.search(r'address:\s*"(0x[0-9a-fA-F]{40})"', src)
    if not found:
        sys.exit("no address in lib/creator.ts")
    return found.group(1)


def codewords(text):
    """Byte mode: the mode, the length, the bytes, a terminator, then padding; and the Reed-Solomon remainder."""
    raw = text.encode("ascii")
    bits = [0, 1, 0, 0] + [(len(raw) >> i) & 1 for i in range(7, -1, -1)]
    for b in raw:
        bits += [(b >> i) & 1 for i in range(7, -1, -1)]
    if len(bits) > DATA * 8:
        sys.exit("too long for this code")
    bits += [0] * min(4, DATA * 8 - len(bits))
    bits += [0] * (-len(bits) % 8)
    data = [int("".join(map(str, bits[i : i + 8])), 2) for i in range(0, len(bits), 8)]
    for pad in (0xEC, 0x11) * DATA:
        if len(data) >= DATA:
            break
        data.append(pad)

    # GF(256) over x^8 + x^4 + x^3 + x^2 + 1
    exp, log = [0] * 512, [0] * 256
    x = 1
    for i in range(255):
        exp[i], log[x] = x, i
        x = (x << 1) ^ (0x11D if x & 0x80 else 0)
    for i in range(255, 512):
        exp[i] = exp[i - 255]
    mul = lambda a, b: 0 if a == 0 or b == 0 else exp[log[a] + log[b]]
    gen = [1]  # the product of (x + a^i), lowest power first
    for i in range(ECC):
        gen = [(gen[k - 1] if k else 0) ^ mul(gen[k] if k < len(gen) else 0, exp[i]) for k in range(len(gen) + 1)]
    gen = gen[::-1]  # highest power first; gen[0] is 1
    rem = [0] * ECC
    for d in data:
        factor = d ^ rem.pop(0)
        rem.append(0)
        for k in range(ECC):
            rem[k] ^= mul(gen[k + 1], factor)
    return data + rem


def matrix(words, mask):
    m = [[False] * SIZE for _ in range(SIZE)]  # m[y][x]
    fixed = [[False] * SIZE for _ in range(SIZE)]

    def put(x, y, dark):
        m[y][x], fixed[y][x] = dark, True

    for i in range(SIZE):  # timing
        put(6, i, i % 2 == 0)
        put(i, 6, i % 2 == 0)
    for cx, cy in ((3, 3), (SIZE - 4, 3), (3, SIZE - 4)):  # finders, with their light border
        for dy in range(-4, 5):
            for dx in range(-4, 5):
                x, y = cx + dx, cy + dy
                if 0 <= x < SIZE and 0 <= y < SIZE:
                    put(x, y, max(abs(dx), abs(dy)) not in (2, 4))
    for dy in range(-2, 3):  # the one alignment mark of version 3
        for dx in range(-2, 3):
            put(22 + dx, 22 + dy, max(abs(dx), abs(dy)) != 1)

    def fmt(mask_):
        data = (0 << 3) | mask_  # error correction M is 0
        rem = data
        for _ in range(10):
            rem = (rem << 1) ^ ((rem >> 9) * 0x537)
        bits = ((data << 10) | rem) ^ 0x5412
        bit = lambda i: (bits >> i) & 1 == 1
        for i in range(6):
            put(8, i, bit(i))
        put(8, 7, bit(6))
        put(8, 8, bit(7))
        put(7, 8, bit(8))
        for i in range(9, 15):
            put(14 - i, 8, bit(i))
        for i in range(8):
            put(SIZE - 1 - i, 8, bit(i))
        for i in range(8, 15):
            put(8, SIZE - 15 + i, bit(i))
        put(8, SIZE - 8, True)

    fmt(0)  # reserves the cells; the real bits go in below
    stream = [(w >> i) & 1 for w in words for i in range(7, -1, -1)]
    i = 0
    right = SIZE - 1
    while right >= 1:
        if right == 6:
            right = 5
        for vert in range(SIZE):
            for j in range(2):
                x = right - j
                up = ((right + 1) & 2) == 0
                y = SIZE - 1 - vert if up else vert
                if not fixed[y][x]:
                    m[y][x] = i < len(stream) and stream[i] == 1
                    i += 1
        right -= 2
    rule = [
        lambda x, y: (x + y) % 2 == 0,
        lambda x, y: y % 2 == 0,
        lambda x, y: x % 3 == 0,
        lambda x, y: (x + y) % 3 == 0,
        lambda x, y: (x // 3 + y // 2) % 2 == 0,
        lambda x, y: x * y % 2 + x * y % 3 == 0,
        lambda x, y: (x * y % 2 + x * y % 3) % 2 == 0,
        lambda x, y: ((x + y) % 2 + x * y % 3) % 2 == 0,
    ][mask]
    for y in range(SIZE):
        for x in range(SIZE):
            if not fixed[y][x] and rule(x, y):
                m[y][x] = not m[y][x]
    fmt(mask)
    return m


def penalty(m):
    """The standard's four rules: the mask that scores lowest is the easiest to read."""
    score = 0
    lines = m + [list(col) for col in zip(*m)]
    for line in lines:
        run = 1
        for a, b in zip(line, line[1:]):
            run = run + 1 if a == b else 1
            if run == 5:
                score += 3
            elif run > 5:
                score += 1
        s = "".join("1" if v else "0" for v in line)
        for pat in ("10111010000", "00001011101"):
            start = s.find(pat)
            while start >= 0:
                score += 40
                start = s.find(pat, start + 1)
    for y in range(SIZE - 1):
        for x in range(SIZE - 1):
            if m[y][x] == m[y][x + 1] == m[y + 1][x] == m[y + 1][x + 1]:
                score += 3
    dark = sum(map(sum, m)) * 100 // (SIZE * SIZE)
    return score + abs(dark - 50) // 5 * 10


def svg(m):
    side = SIZE + 2 * QUIET
    path = []
    for y, row in enumerate(m):
        x = 0
        while x < SIZE:
            if row[x]:
                x0 = x
                while x < SIZE and row[x]:
                    x += 1
                path.append(f"M{x0 + QUIET} {y + QUIET}h{x - x0}v1h-{x - x0}z")
            else:
                x += 1
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {side} {side}" shape-rendering="crispEdges">'
        f'<path fill="{PAPER}" d="M0 0h{side}v{side}h-{side}z"/><path fill="{INK}" d="{"".join(path)}"/></svg>\n'
    )


if __name__ == "__main__":
    text = address()
    words = codewords(text)
    best = min(range(8), key=lambda k: penalty(matrix(words, k)))
    out = os.path.join(HERE, "public", "art", "tip-qr.svg")
    open(out, "w", encoding="utf-8").write(svg(matrix(words, best)))
    print(f"{text} -> {os.path.relpath(out, HERE)} (mask {best})")
    if "--dump" in sys.argv:  # the modules as text, for checking against another encoder
        for k in range(8):
            print(k, "".join("1" if v else "0" for row in matrix(words, k) for v in row))
