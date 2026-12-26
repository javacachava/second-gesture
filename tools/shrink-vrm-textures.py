"""Small GLB/VRM helper: inspect embedded images, or shrink them.

Usage:
  python3 -I glb-tools.py inspect <file.vrm>
  python3 -I shrink-vrm-textures.py shrink <in.vrm> <out.vrm> <max-pixels> [jpeg-quality]

Only touches the embedded texture images. Every other byte of the model (meshes, morph targets,
skeleton and the VRM extension) is copied as is; bufferViews are re-packed with 4-byte alignment.
"""
import io
import json
import struct
import sys

from PIL import Image

JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942


def read_glb(path):
    with open(path, 'rb') as handle:
        data = handle.read()
    magic, version, length = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF' and version == 2, 'not a GLB 2.0 file'
    offset = 12
    doc = None
    binary = b''
    while offset < length:
        chunk_len, chunk_type = struct.unpack('<II', data[offset:offset + 8])
        body = data[offset + 8:offset + 8 + chunk_len]
        if chunk_type == JSON_CHUNK:
            doc = json.loads(body)
        elif chunk_type == BIN_CHUNK:
            binary = body
        offset += 8 + chunk_len
    return doc, binary


def pad4(blob, fill=b'\x00'):
    return blob + fill * ((4 - len(blob) % 4) % 4)


def write_glb(path, doc, binary):
    doc_bytes = pad4(json.dumps(doc, separators=(',', ':')).encode('utf8'), b' ')
    bin_bytes = pad4(binary)
    total = 12 + 8 + len(doc_bytes) + 8 + len(bin_bytes)
    with open(path, 'wb') as handle:
        handle.write(struct.pack('<4sII', b'glTF', 2, total))
        handle.write(struct.pack('<II', len(doc_bytes), JSON_CHUNK) + doc_bytes)
        handle.write(struct.pack('<II', len(bin_bytes), BIN_CHUNK) + bin_bytes)


def view_bytes(doc, binary, index):
    view = doc['bufferViews'][index]
    start = view.get('byteOffset', 0)
    return binary[start:start + view['byteLength']]


def inspect(path):
    doc, binary = read_glb(path)
    total = len(binary)
    image_total = 0
    for i, image in enumerate(doc.get('images', [])):
        blob = view_bytes(doc, binary, image['bufferView'])
        picture = Image.open(io.BytesIO(blob))
        image_total += len(blob)
        print(f"  image {i}: {image.get('mimeType')} {picture.size} {picture.mode} {len(blob)/1e6:.2f}MB name={image.get('name')}")
    print(f"  BIN {total/1e6:.2f}MB, images {image_total/1e6:.2f}MB, other {(total-image_total)/1e6:.2f}MB, "
          f"textures={len(doc.get('textures', []))} materials={len(doc.get('materials', []))} meshes={len(doc.get('meshes', []))}")


def shrink(src, dst, max_px, quality):
    doc, binary = read_glb(src)
    replacements = {}
    for image in doc.get('images', []):
        blob = view_bytes(doc, binary, image['bufferView'])
        picture = Image.open(io.BytesIO(blob))
        picture.load()
        width, height = picture.size
        if max(width, height) > max_px:
            scale = max_px / max(width, height)
            picture = picture.resize((max(1, round(width * scale)), max(1, round(height * scale))), Image.LANCZOS)
        has_alpha = picture.mode in ('RGBA', 'LA') and picture.getchannel('A').getextrema()[0] < 255
        out = io.BytesIO()
        if has_alpha:
            picture.convert('RGBA').save(out, format='PNG', optimize=True)
            image['mimeType'] = 'image/png'
        else:
            picture.convert('RGB').save(out, format='JPEG', quality=quality, optimize=True, progressive=False)
            image['mimeType'] = 'image/jpeg'
        replacements[image['bufferView']] = out.getvalue()
    new_bin = bytearray()
    for index, view in enumerate(doc['bufferViews']):
        blob = replacements.get(index)
        if blob is None:
            blob = view_bytes(doc, binary, index)
        while len(new_bin) % 4:
            new_bin.append(0)
        view['byteOffset'] = len(new_bin)
        view['byteLength'] = len(blob)
        new_bin.extend(blob)
    doc['buffers'][0]['byteLength'] = len(new_bin)
    write_glb(dst, doc, bytes(new_bin))


if __name__ == '__main__':
    command = sys.argv[1]
    if command == 'inspect':
        inspect(sys.argv[2])
    elif command == 'shrink':
        shrink(sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]) if len(sys.argv) > 5 else 90)
    else:
        raise SystemExit('unknown command')
