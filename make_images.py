import zlib, struct

def png(path, w, h, px):
    raw = b""
    for y in range(h):
        raw += b"\x00" + bytes(px[y*w*3:(y+1)*w*3])
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n"
    data += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw, 9))
    data += chunk(b"IEND", b"")
    open(path, "wb").write(data)
    print(path, w, h)

def inside(x, y, poly):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            c = not c
        j = i
    return c

def draw(w, h, scale, ox, oy):
    # V polygon from logo.svg, viewBox 32x32
    base = [(5,7),(10.3,7),(16,17.7),(21.7,7),(27,7),(16,27)]
    poly = [(ox + x*scale, oy + y*scale) for x, y in base]
    px = bytearray(w*h*3)
    for y in range(h):
        for x in range(w):
            i = (y*w + x) * 3
            # dark background #071426 with slight vertical gradient
            t = y / h
            px[i]   = int(7 + 10*t)
            px[i+1] = int(20 + 18*t)
            px[i+2] = int(38 + 30*t)
            if inside(x, y, poly):
                g = (x + y) / (w + h)
                px[i]   = int(155 + (37-155)*g)
                px[i+1] = int(234 + (99-234)*g)
                px[i+2] = int(255 + (235-255)*g)
    return px

png("logo.png", 512, 512, draw(512, 512, 16, 0, 0))
png("banner.png", 1360, 430, draw(1360, 430, 12.5, 480, 15))
