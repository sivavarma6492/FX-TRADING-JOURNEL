"""Tiny client for Ollama running on THIS computer. It never talks to anything but localhost."""
from urllib.parse import urlparse

import httpx

DEFAULT_HOST = "http://127.0.0.1:11434"
_LOCAL = {"127.0.0.1", "localhost", "::1"}


class OllamaError(Exception):
    def __init__(self, message: str, kind: str = "unavailable"):
        super().__init__(message)
        self.kind = kind  # unavailable | no_model | bad_host | failed


def check_host(host: str) -> str:
    u = urlparse(host.strip())
    if u.scheme not in ("http",) or (u.hostname or "") not in _LOCAL:
        raise OllamaError("For privacy the AI address must be on this computer, like http://127.0.0.1:11434.", "bad_host")
    return f"http://{u.hostname if u.hostname != '::1' else '[::1]'}:{u.port or 11434}"


class OllamaClient:
    def __init__(self, host: str = DEFAULT_HOST, transport: httpx.BaseTransport | None = None):
        self.host = check_host(host)
        self._transport = transport

    def _client(self, timeout: float) -> httpx.Client:
        return httpx.Client(base_url=self.host, timeout=timeout, transport=self._transport, trust_env=False)

    def models(self) -> list[str]:
        try:
            with self._client(4.0) as c:
                r = c.get("/api/tags")
            r.raise_for_status()
            return sorted(m.get("name", "") for m in r.json().get("models", []) if m.get("name"))
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.ReadTimeout):
            raise OllamaError("Ollama is not running. Install it from ollama.com, open it, then press Check again.")
        except (httpx.HTTPError, ValueError):
            raise OllamaError("Ollama answered with an error. Restart Ollama and try again.", "failed")

    def chat(self, model: str, system: str, user: str, timeout: float = 240.0) -> str:
        body = {"model": model, "stream": False, "options": {"temperature": 0.3},
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        try:
            with self._client(timeout) as c:
                r = c.post("/api/chat", json=body)
            if r.status_code == 404:
                raise OllamaError(f"The model “{model}” is not installed. In a terminal run: ollama pull {model}", "no_model")
            r.raise_for_status()
            text = (r.json().get("message") or {}).get("content", "").strip()
        except (httpx.ConnectError, httpx.ConnectTimeout):
            raise OllamaError("Ollama is not running. Open it and try again.")
        except httpx.ReadTimeout:
            raise OllamaError("The local model took too long. Try a smaller model or a shorter period.", "failed")
        except (httpx.HTTPError, ValueError):
            raise OllamaError("Ollama answered with an error. Restart Ollama and try again.", "failed")
        if not text:
            raise OllamaError("The model returned an empty answer. Try again.", "failed")
        return text
