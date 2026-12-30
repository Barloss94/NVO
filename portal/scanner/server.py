"""Authenticated, loopback-only scan adapter for the NVO demo quarantine."""
import hashlib
import hmac
import json
import os
import re
import socket
import struct
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer

MAX = 25 * 1024 * 1024
SOCKET = "/run/clamav/clamd.ctl"
SCAN_TIMEOUT = 45
MAX_REPLY = 4096
MAX_DB_AGE = 48 * 3600


class ScannerUnavailable(Exception):
    pass


def clamd_command(command, data=None, *, socket_path=SOCKET, deadline=None):
    """Use the framed INSTREAM protocol, not the clamdscan stdin shortcut."""
    if deadline is None:
        deadline = time.monotonic() + SCAN_TIMEOUT

    def set_deadline(sock):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError("scanner deadline")
        sock.settimeout(remaining)

    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as sock:
        set_deadline(sock)
        sock.connect(socket_path)
        set_deadline(sock)
        sock.sendall(b"z" + command + b"\0")
        if data is not None:
            if not 0 < len(data) <= MAX:
                raise ScannerUnavailable("size")
            view = memoryview(data)
            for offset in range(0, len(view), 65536):
                chunk = view[offset:offset + 65536]
                set_deadline(sock)
                sock.sendall(struct.pack("!I", len(chunk)))
                set_deadline(sock)
                sock.sendall(chunk)
            set_deadline(sock)
            sock.sendall(b"\0\0\0\0")
        reply = bytearray()
        while len(reply) < MAX_REPLY:
            set_deadline(sock)
            chunk = sock.recv(min(1024, MAX_REPLY - len(reply)))
            if not chunk:
                break
            reply.extend(chunk)
            if b"\0" in reply:
                if reply.count(b"\0") != 1 or not reply.endswith(b"\0"):
                    raise ScannerUnavailable("invalid reply")
                return bytes(reply[:-1])
    raise ScannerUnavailable("incomplete reply")


def verify_definitions(reply, now=None):
    # VERSION reports the loaded database, rather than a file's mtime.
    try:
        version, serial, published = reply.decode("ascii").split("/", 2)
        if not version.startswith("ClamAV ") or not serial.isdecimal():
            raise ValueError("unexpected version")
        date = datetime.strptime(published, "%a %b %d %H:%M:%S %Y")
        age = ((now or datetime.now()) - date).total_seconds()
        if not -300 <= age < MAX_DB_AGE:
            raise ValueError("stale or future definitions")
    except (ValueError, UnicodeError) as exc:
        raise ScannerUnavailable("definitions") from exc


def scan_data(data, *, socket_path=SOCKET):
    if not 0 < len(data) <= MAX:
        raise ScannerUnavailable("size")
    deadline = time.monotonic() + SCAN_TIMEOUT
    verify_definitions(clamd_command(b"VERSION", socket_path=socket_path, deadline=deadline))
    result = clamd_command(b"INSTREAM", data, socket_path=socket_path, deadline=deadline)
    if result == b"stream: OK":
        return "clean"
    if re.fullmatch(rb"stream: [^\r\n\x00]+ FOUND", result):
        return "blocked"
    raise ScannerUnavailable("scanner reply")


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def log_message(self, *_):
        pass

    def reply(self, status, value):
        self.close_connection = True
        body = json.dumps(value).encode("ascii")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        auth = self.headers.get_all("Authorization", [])
        if (self.path != "/scan" or len(auth) != 1 or
                not hmac.compare_digest(auth[0].encode("latin-1"), self.server.auth)):
            return self.reply(403, {"error": "forbidden"})
        lengths = self.headers.get_all("Content-Length", [])
        if (self.headers.get_all("Transfer-Encoding") or
                len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,10}", lengths[0])):
            return self.reply(400, {"error": "length"})
        size = int(lengths[0])
        if not 0 < size <= MAX:
            return self.reply(413, {"error": "size"})
        if self.headers.get_all("Content-Type", []) != ["application/octet-stream"]:
            return self.reply(415, {"error": "type"})
        try:
            data = self.rfile.read(size)
        except (OSError, ValueError):
            return self.reply(400, {"error": "body"})
        digest = hashlib.sha256(data).hexdigest()
        if len(data) != size or self.headers.get_all("X-NVO-SHA256", []) != [digest]:
            return self.reply(400, {"error": "integrity"})
        try:
            result = self.server.scan(data)
        except (OSError, ValueError, ScannerUnavailable):
            return self.reply(503, {"error": "unavailable"})
        if result not in ("clean", "blocked"):
            return self.reply(503, {"error": "unavailable"})
        return self.reply(200, {"sha256": digest, "status": result})


def make_server(token, address=("127.0.0.1", 8765), scanner=scan_data):
    if len(token) < 32 or not token.isascii():
        raise ValueError("Set a strong scanner token.")
    server = HTTPServer(address, Handler)
    server.auth = ("Bearer " + token).encode("ascii")
    server.scan = scanner
    return server


if __name__ == "__main__":
    with make_server(os.environ.get("NVO_PORTAL_SCANNER_TOKEN", "")) as server:
        server.serve_forever()
