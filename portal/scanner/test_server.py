import hashlib
import http.client
import json
import socket
import struct
import tempfile
import threading
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

import server


class ProtocolTests(unittest.TestCase):
    def test_sizes_and_scan_status(self):
        for result, expected in [(b"stream: OK", "clean"), (b"stream: Eicar-Test-Signature FOUND", "blocked"),
                                 (b"stream: Heuristics.Encrypted.Zip FOUND", "blocked")]:
            with patch.object(server, "clamd_command", side_effect=[b"ClamAV 1.5.5/1/" + datetime.now().strftime("%a %b %d %H:%M:%S %Y").encode(), result]):
                self.assertEqual(server.scan_data(b"test"), expected)
        for response in (b"stream: ERROR", b"stream: OK\nother", b"garbage", b""):
            with patch.object(server, "clamd_command", side_effect=[b"ClamAV 1.5.5/1/" + datetime.now().strftime("%a %b %d %H:%M:%S %Y").encode(), response]):
                with self.assertRaises(server.ScannerUnavailable):
                    server.scan_data(b"test")
        with patch.object(server, "clamd_command") as daemon:
            with self.assertRaises(server.ScannerUnavailable):
                server.scan_data(b"x" * (server.MAX + 1))
            daemon.assert_not_called()

    def test_definition_age(self):
        now = datetime(2026, 12, 30, 4)
        server.verify_definitions(b"ClamAV 1.5.5/28225/Tue Dec 29 07:25:39 2026", now)
        for value in (b"ClamAV 1.5.5/1/Sat Dec 26 01:00:00 2026", b"ClamAV 1.5.5", b"bad", b"ClamAV 1.5.5/1/Thu Dec 31 01:00:00 2026"):
            with self.assertRaises(server.ScannerUnavailable):
                server.verify_definitions(value, now)

    def test_instream_mock_wire_frames(self):
        class FakeSocket:
            def __init__(self):
                self.sent = bytearray()
                self.responses = iter([b"stream: ", b"OK\0"])
            def __enter__(self):
                return self
            def __exit__(self, *args):
                pass
            def settimeout(self, timeout):
                assert timeout > 0
            def connect(self, address):
                self.address = address
            def sendall(self, value):
                self.sent.extend(value)
            def recv(self, size):
                return next(self.responses, b"")
        sock = FakeSocket()
        payload = b"abc" * 100000
        with patch.object(server.socket, "socket", return_value=sock):
            self.assertEqual(server.clamd_command(b"INSTREAM", payload), b"stream: OK")
        self.assertEqual(sock.sent[:10], b"zINSTREAM\0")
        wire = memoryview(sock.sent)[10:]
        parts = []
        while True:
            n = struct.unpack("!I", wire[:4])[0]
            wire = wire[4:]
            if not n:
                break
            parts.append(bytes(wire[:n]))
            wire = wire[n:]
        self.assertEqual(len(wire), 0)
        self.assertEqual(b"".join(parts), payload)

    def test_instream_full_bytes_and_framing(self):
        with tempfile.TemporaryDirectory() as directory:
            endpoint = str(Path(directory) / "clamd.sock")
            try:
                listener = socket.socket(socket.AF_UNIX)
            except PermissionError:
                self.skipTest('Unix sockets are restricted in this test environment')
            listener.bind(endpoint)
            listener.listen(1)
            received = []
            def read_exact(conn, n):
                buf = bytearray()
                while len(buf) < n:
                    data = conn.recv(n - len(buf))
                    if not data:
                        raise EOFError()
                    buf.extend(data)
                return bytes(buf)
            def responder():
                with listener, listener.accept()[0] as conn:
                    conn.settimeout(4)
                    received.append(read_exact(conn, 10))
                    while True:
                        n = struct.unpack("!I", read_exact(conn, 4))[0]
                        if not n:
                            break
                        received.append(read_exact(conn, n))
                    conn.sendall(b"stream: O")
                    conn.sendall(b"K\0")
            thread = threading.Thread(target=responder, daemon=True)
            thread.start()
            payload = b"abc" * 100000
            self.assertEqual(server.clamd_command(b"INSTREAM", payload, socket_path=endpoint), b"stream: OK")
            thread.join(5)
            self.assertEqual(received[0], b"zINSTREAM\0")
            self.assertEqual(b"".join(received[1:]), payload)


class HttpTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.result = "clean"
        self.token = "t" * 64
        def scanner(data):
            self.calls.append(len(data))
            if isinstance(self.result, Exception):
                raise self.result
            return self.result
        self.httpd = server.make_server(self.token, ("127.0.0.1", 0), scanner)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.thread.join(3)
        self.httpd.server_close()

    def post(self, payload=b"test", **headers):
        values = {"Authorization": "Bearer " + self.token, "Content-Type": "application/octet-stream",
                  "X-NVO-SHA256": hashlib.sha256(payload).hexdigest()}
        values.update(headers)
        conn = http.client.HTTPConnection(*self.httpd.server_address, timeout=5)
        try:
            conn.request("POST", "/scan", payload, values)
            response = conn.getresponse()
            return response.status, json.loads(response.read())
        finally:
            conn.close()

    def test_http_size_bounds(self):
        status, response = self.post(b"a" * server.MAX)
        self.assertEqual((status, response["status"]), (200, "clean"))
        # Oversized declared length rejected before reading or scanning.
        self.assertEqual(self.post(b"", **{"Content-Length": str(server.MAX + 1)})[0], 413)
        self.assertEqual(self.post(b"")[0], 413)
        self.assertEqual(self.calls, [server.MAX])

    def test_auth_and_integrity(self):
        self.assertEqual(self.post(Authorization="Bearer invalid")[0], 403)
        self.assertEqual(self.post(**{"X-NVO-SHA256": "incorrect"})[0], 400)
        self.assertEqual(self.post(**{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.calls, [])

    def test_blocked_error_and_timeout(self):
        self.result = "blocked"
        self.assertEqual(self.post()[1]["status"], "blocked")
        for result in (TimeoutError(), server.ScannerUnavailable(), "unexpected"):
            self.result = result
            status, response = self.post()
            self.assertEqual(status, 503)
            self.assertNotIn("status", response)


if __name__ == "__main__":
    unittest.main()
