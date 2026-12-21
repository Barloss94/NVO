"""Private scanner worker. Run behind an HTTPS reverse proxy; no direct public port."""
import hashlib
import hmac
import json
import os
import subprocess
import tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer

MAX = 5 * 1024 * 1024
TOKEN = os.environ.get("NVO_PORTAL_SCANNER_TOKEN", "")
if len(TOKEN) < 32:
    raise SystemExit("Set a strong scanner token.")
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass
    def reply(self, status, value):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)
    def do_POST(self):
        if self.path != "/scan" or not hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer " + TOKEN):
            return self.reply(403, {"error": "forbidden"})
        try:
            self.connection.settimeout(10)
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX:
                return self.reply(413, {"error": "size"})
            data = self.rfile.read(size)
            digest = hashlib.sha256(data).hexdigest()
            if len(data) != size or digest != self.headers.get("X-NVO-SHA256"):
                return self.reply(400, {"error": "integrity"})
            # Refuse stale/missing virus definitions; do not make a clean claim.
            import time
            signatures = [os.path.join("/var/lib/clamav", n) for n in ("daily.cvd", "daily.cld")]
            if not any(os.path.isfile(p) and time.time() - os.path.getmtime(p) < 48*3600 for p in signatures):
                return self.reply(503, {"error": "definitions"})
            with tempfile.TemporaryDirectory(prefix="nvo-scan-") as directory:
                filename = os.path.join(directory, "sample")
                with open(filename, "wb") as file:
                    file.write(data)
                result = subprocess.run(["clamscan", "--no-summary", "--alert-encrypted=yes", "--alert-exceeds-max=yes", "--max-filesize=5M", "--max-scansize=25M", "--max-recursion=10", filename], timeout=15, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            if result.returncode not in (0, 1):
                return self.reply(503, {"error": "scanner"})
            return self.reply(200, {"sha256": digest, "status": "clean" if result.returncode == 0 else "blocked"})
        except (OSError, ValueError, subprocess.SubprocessError):
            return self.reply(503, {"error": "unavailable"})
HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
