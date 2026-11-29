"""Generate the PWA icons (blue rounded square with a white cross) without dependencies."""
import struct
import zlib
from pathlib import Path

BLUE = (31, 111, 235)
WHITE = (255, 255, 255)
OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "icons"


def pixel(x: int, y: int, size: int) -> tuple[int, int, int]:
    # Full-bleed background: iOS applies its own rounded mask.
    c = size / 2
    arm, half = size * 0.30, size * 0.09
    if (abs(x - c) <= half and abs(y - c) <= arm) or (abs(y - c) <= half and abs(x - c) <= arm):
        return WHITE
    return BLUE


def write_png(path: Path, size: int) -> None:
    rows = b"".join(
        b"\x00" + b"".join(bytes(pixel(x, y, size)) for x in range(size)) for y in range(size)
    )

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(rows, 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for size in (180, 192, 512):
        write_png(OUT / f"icon-{size}.png", size)
        print(f"icon-{size}.png")
