"""Run the Rust certificate rejection test against an ephemeral loopback server."""
import argparse
import contextlib
import os
from pathlib import Path
import socket
import ssl
import subprocess
import tempfile
import threading


def serve_once(listener, context):
    with contextlib.suppress(OSError):
        connection, _ = listener.accept()
        with connection, contextlib.suppress(ssl.SSLError):
            with context.wrap_socket(connection, server_side=True):
                pass


def run(openssl):
    with tempfile.TemporaryDirectory(prefix="rscope-tls-fixture-") as temporary:
        root = Path(temporary)
        cert, key, config = (root / name for name in ("leaf.pem", "key.pem", "openssl.cnf"))
        config.write_text("[req]\ndistinguished_name=dn\n[dn]\n", encoding="ascii")
        subprocess.run([
            openssl, "req", "-config", str(config), "-x509", "-newkey", "rsa:2048",
            "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
            "-addext", "subjectAltName=IP:127.0.0.1",
            "-addext", "basicConstraints=critical,CA:FALSE",
            "-keyout", str(key), "-out", str(cert),
        ], check=True, capture_output=True)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen(1)
            threading.Thread(target=serve_once, args=(listener, context), daemon=True).start()
            environment = {
                **os.environ, "RSCOPE_TLS_FIXTURE_PORT": str(listener.getsockname()[1]),
            }
            subprocess.run(
                ["cargo", "test", "-p", "rscope-domain", "rejects_untrusted_tls_fixture", "--", "--ignored"],
                check=True, env=environment, cwd=Path(__file__).resolve().parent.parent,
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--openssl", default="openssl", help="OpenSSL executable")
    run(parser.parse_args().openssl)
