"""Desktop backend entry point (also run by PyInstaller).

Electron owns stdin. Bind our own loopback socket and announce the port, then
let Electron verify a private readiness endpoint before loading the journal.
"""
import hmac
import logging
import multiprocessing
import os
import socket
import sys
import threading
import traceback


def main() -> int:
    desktop = os.environ.get("SIVAAHO_DESKTOP") == "1"
    listener = None
    try:
        if desktop:
            # A desktop launch must never inherit a LAN mode configuration.
            os.environ["SIVAAHO_LAN"] = "0"
            os.environ["FX_DESKTOP"] = "1"
            os.environ["SIVAAHO_MT5_SIMULATOR"] = "0"
            os.environ["SIVAAHO_SERVE_UI"] = "1"
            if not os.environ.get("SIVAAHO_DESKTOP_TOKEN"):
                raise RuntimeError("Missing desktop startup token")
            listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            # Windows requires exclusive binding; do not reuse another server's port.
            if sys.platform == "win32":
                listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            try:
                listener.bind(("127.0.0.1", int(os.environ.get("SIVAAHO_PREFERRED_PORT", "38457"))))
            except OSError:
                listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
            os.environ["SIVAAHO_PORT"] = str(port)

        import uvicorn
        from app.config import HOST, PORT
        from app.logging_config import setup_logging

        setup_logging()
        from app.main import app
        application = app
        if desktop:
            from starlette.responses import PlainTextResponse
            token = os.environ["SIVAAHO_DESKTOP_TOKEN"].encode("ascii")
            expected_host = f"127.0.0.1:{PORT}".encode("ascii")

            async def private(scope, receive, send):
                if scope["type"] == "http":
                    headers = dict(scope["headers"])
                    if headers.get(b"host") != expected_host or not hmac.compare_digest(
                        headers.get(b"x-journal-session", b""), token
                    ):
                        return await PlainTextResponse("Desktop session required", 403)(scope, receive, send)
                await app(scope, receive, send)
            application = private

        server = uvicorn.Server(uvicorn.Config(
            application, host=HOST, port=PORT, log_level="info", access_log=False,
            interface="asgi3", proxy_headers=False, ws="none",
            lifespan="on", timeout_graceful_shutdown=5,
        ))
        if desktop:
            def watch_parent() -> None:
                # No work is read from this pipe, only the parent's liveness.
                try:
                    sys.stdin.buffer.read()
                finally:
                    server.should_exit = True

            threading.Thread(target=watch_parent, daemon=True, name="desktop-parent").start()
            print(f"FXJOURNAL_PORT={PORT}", flush=True)
            server.run(sockets=[listener])
        else:
            server.run()
        if not server.started:
            logging.getLogger(__name__).error("Backend did not complete startup")
            return 1
        return 0
    except Exception:
        traceback.print_exc()
        logging.getLogger(__name__).exception("Backend startup failed")
        return 1
    finally:
        if listener is not None:
            listener.close()


if __name__ == "__main__":
    multiprocessing.freeze_support()
    sys.exit(main())
