# Second Gesture: character credits and licence

The studio bundles six 3D characters. All of them are published under CC0 1.0 (public domain dedication) in the
100Avatars series, which the Open Source Avatars registry lists with licence `CC0`. CC0 does not require attribution;
this page records where each file comes from and what was changed, so the provenance can be checked.

The characters are stylised figures. None of them is a likeness of a real person.

## Sources

- Registry: <https://github.com/ToxSam/open-source-avatars>, read at commit `0f9a1b2fd99894736563d55b2c9dc9125700d081`.
  `data/projects.json` lists `100avatars-r1` and `100avatars-r3` with licence CC0; the per-avatar records are in
  `data/avatars/100avatars-r1.json` and `data/avatars/100avatars-r3.json`.
- Licence text: <https://creativecommons.org/publicdomain/zero/1.0/>
- Each file also carries its own licence in the VRM `meta` block: `licenseName` is `CC0`, `allowedUserName` is
  `Everyone` and `commercialUssageName` is `Allow` (the spelling is the VRM 0.x field name). The `author` field of the five
  round 3 files holds a wallet address, and the Polybot file names Polygonal Mind.

## Files

| Character | Series and number | Source file | Original size and SHA-256 | Served file | Served size and SHA-256 |
| --- | --- | --- | --- | --- | --- |
| Polybot | 100Avatars R1, 051 | <https://arweave.net/DUR8v-IugXppdMBxPdE1rDO2dZCJJ7ZgBTXSRgPJFNo> | 997,048 B, `e255bace0d7de8b5fc90756efc83e167080e6db97692f23623fec5f1c67c423d` | `polybot.vrm` | identical to the original |
| Juanita | 100Avatars R3, 252 | <https://arweave.net/nyMyZZx5lN2DXsmBgbGQSnt3PuXYN7AAjz9QJrjitLo> | 6,097,529 B, `95d9f7cbf72ee5d46d15f932c8ee5d1986d70242589ad2efadfe81a2089da98f` | `juanita.vrm` | 3,198,884 B, `3e701b04f2826de92a5758114c5fb6f849f9b954f16f41765cf01e3005531570` |
| Cyberpal | 100Avatars R3, 208 | <https://arweave.net/zNTLqtifNdl38MpdNXACcvSMFVu6-s7d6pJQDm7E7Us> | 5,194,392 B, `2c6b9f8f417e2cfe9770cdd279bfadaca34fd54f68de39192aca86bbfd886c30` | `cyberpal.vrm` | 2,785,912 B, `96cdc701e6091a68be0498aa3dc9b7b70360fb57946ffb92a6817b7452c497d7` |
| Vladi | 100Avatars R3, 232 | <https://arweave.net/RFKE0Snx7V32gjvV82GcXT9-R7rDySQaKWlf1a2oYUc> | 3,625,815 B, `f9a67a8168c146909e86287c2345393c070230dc6b28477bfe3d1bd2ac80e6a3` | `vladi.vrm` | 2,075,620 B, `49f342a95cbf39e6e2b9a3a20243bfafdb3e056d5c02bb418492ac7c76f49e68` |
| Cute Moth | 100Avatars R3, 267 | <https://arweave.net/LWj4C9ClGs0ChP7oHDEEWPbGTo0HAWNMjhIRlyMkRHg> | 1,801,299 B, `81cfbb98d4214b930db7b4916c854c5d31f952b18ce2887118c3ddcdc5fe930d` | `cutemoth.vrm` | 1,268,688 B, `bbe62a8a0152e27828c1064056d5e7821395e9b7c2aa000fb4edafdf49c02e82` |
| Kiba | 100Avatars R3, 213 | <https://arweave.net/Nf6SIdJuYGYzUMJKNgKq44Zr-lCZS4No_FYtR6BFBYM> | 3,786,144 B, `0d1169442836b3a348f8d9c17672bec1d7501d92b83e040ca1d0c5eb3cee225c` | `kiba.vrm` | 1,583,536 B, `c53b778fd33d27c1b2d86cab079fe38a29ab4ef52167848f24ed5921ef4295c4` |

## Changes made to the files

- Polybot is served exactly as published.
- The five round 3 files were made smaller so the page loads quickly: each embedded texture was scaled down to at most
  1024 pixels on its longest side (JPEG quality 88 when the texture has no transparency, PNG otherwise). Meshes, morph
  targets, skeletons and the VRM extension were not touched. The script is `tools/shrink-vrm-textures.py` in the
  project source.
- The thumbnails in `thumbs/` are screenshots of each character rendered by this project, cropped to the head.

## Software that reads the files

The models are loaded with three.js and `@pixiv/three-vrm` (both MIT licence). The interface fonts, Archivo and Geist
Mono, are under the SIL Open Font License; see `../FONTS-LICENSE.txt`.
