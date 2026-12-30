"""Run locally on the VPS after installing the demo scan adapter. Never prints its token."""
import hashlib
import http.client
import json
import subprocess
import tempfile
from pathlib import Path

from server import MAX, clamd_command

token = Path("/etc/nvo-scanner/scanner.env").read_text().strip().split("=", 1)[1]
host, port = "127.0.0.1", 8765
eicar = b'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'


def request(label, payload, expected_http, expected_scan=None, **extra):
    digest = hashlib.sha256(payload).hexdigest()
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/octet-stream", "X-NVO-SHA256": digest}
    headers.update(extra)
    connection = http.client.HTTPConnection(host, port, timeout=60)
    try:
        connection.request("POST", "/scan", payload, headers)
        response = connection.getresponse()
        result = json.loads(response.read())
        assert response.status == expected_http, (label, response.status, result)
        if expected_scan is not None:
            assert result == {"sha256": digest, "status": expected_scan}, (label, result)
        else:
            assert "status" not in result, (label, result)
        print(f"{label}: HTTP {response.status} {result.get('status', result.get('error', ''))} - PASS", flush=True)
    finally:
        connection.close()


if __name__ == "__main__":
    print("Loaded ClamAV:", clamd_command(b"VERSION").decode("ascii"), flush=True)
    request("Clean", b"NVO test file", 200, "clean")
    request("EICAR", eicar, 200, "blocked")
    request("Wrong token", b"test", 403, Authorization="Bearer invalid")
    request("Wrong digest", b"test", 400, **{"X-NVO-SHA256": "incorrect"})
    request("Empty", b"", 413)
    request("Exactly 25 MiB", bytes(MAX), 200, "clean")
    request("25 MiB + 1 byte (declared)", b"", 413, **{"Content-Length": str(MAX + 1)})
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp)
        (path / "clean.txt").write_text("NVO harmless fixture")
        subprocess.run(["zip", "-q", "-j", "-P", "nvo-test", str(path / "encrypted.zip"), str(path / "clean.txt")], check=True)
        request("Encrypted ZIP", (path / "encrypted.zip").read_bytes(), 200, "blocked")
    print("All local scanner API checks passed.", flush=True)
