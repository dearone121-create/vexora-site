import zlib, struct

W = H = 200
base = [(5,7),(10.3,7),(16,17.7),(21.7,7),(27,7),(16,27)]
scale = W / 32
poly = [(x*scale, y*scale) for x, y in base]

def inside(x, y):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj-xi)*(y-yi)/(yj-yi) + xi):
            c = not c
        j = i
    return c

raw = b""
for y in range(H):
    row = b"\x00"
    for x in range(W):
        if inside(x, y):
            g = (x + y) / (W + H)
            row += bytes([int(155+(37-155)*g), int(234+(99-234)*g), int(255+(235-255)*g), 255])
        else:
            row += b"\x00\x00\x00\x00"
    raw += row

def chunk(t, d):
    return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t+d) & 0xffffffff)

data = b"\x89PNG\r\n\x1a\n"
data += chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))
data += chunk(b"IDAT", zlib.compress(raw, 9))
data += chunk(b"IEND", b"")
open("logo-transparent.png", "wb").write(data)
print("done")
