"""Build the exact local review bundle from the audited file allowlist."""
import hashlib
import json
import sys
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent


def main(destination):
    version = json.loads((ROOT / 'package.json').read_text())['version']
    if not version.replace('.', '').replace('-', '').isalnum():
        raise ValueError('Invalid release version')
    files = (ROOT / 'scripts/release-files.txt').read_text().splitlines()
    if files != sorted(set(files)):
        raise ValueError('Release list must be sorted and unique')
    name = f'X-Radar-Lite-v{version}.zip'
    output = Path(destination).resolve()
    output.mkdir(parents=True, exist_ok=True)
    archive = output / name
    temporary = archive.with_suffix('.tmp')
    try:
        with ZipFile(temporary, 'w', compression=ZIP_DEFLATED, compresslevel=9) as bundle:
            for item in files:
                relative = PurePosixPath(item)
                source = ROOT / relative
                if (relative.is_absolute() or '..' in relative.parts or not source.is_file()
                        or source.resolve() != source):
                    raise ValueError(f'Invalid release path: {item}')
                entry = ZipInfo(f'X-Radar-Lite/{item}', (2020, 1, 1, 0, 0, 0))
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, source.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
        temporary.replace(archive)
    finally:
        temporary.unlink(missing_ok=True)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (output / (name + '.sha256')).write_text(f'{digest}  {name}\n')
    print(f'{name}\nSHA-256 {digest}\n{len(files)} allowlisted files')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python3 scripts/release.py OUTPUT_DIRECTORY')
    main(sys.argv[1])
