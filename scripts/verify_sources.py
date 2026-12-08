"""Check the known Blob files. The audit never enumerates containers or writes to Azure."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor

def verify(item):
    filename, spec = item
    url = urlparse(spec["url"])
    if url.scheme != "https" or url.hostname != "masterthesisdata2026.blob.core.windows.net" or url.query:
        raise ValueError("Invalid source location for " + filename)
    digest = hashlib.sha256()
    with urlopen(url.geturl(), timeout=40) as response:
        while chunk := response.read(1024 * 1024):
            digest.update(chunk)
    value = digest.hexdigest()
    return [filename, value, value == spec["sha256"]]

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    specs = json.loads((root / "data/sources.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        report = list(pool.map(verify, specs.items()))
    args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"{sum(ok for _, _, ok in report)} of {len(report)} files match the published release.")
    raise SystemExit(0 if all(ok for _, _, ok in report) else 1)
