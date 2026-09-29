"""Capture the gameplay Browser Source with isolated demo data.

Requires Playwright for Python and a Chromium browser. By default this starts
FastAPI with a temporary FOX_OBS_DATA_DIR. Use --base-url to capture a running
server (read-only) and include its actual saved team configuration.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_for_api(base: str, process: subprocess.Popen, timeout: float = 15) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError("The isolated FastAPI process stopped before it was ready")
        try:
            with urllib.request.urlopen(f"{base}/api/health", timeout=1) as reply:
                if reply.status == 200:
                    return
        except (urllib.error.URLError, TimeoutError):
            time.sleep(0.2)
    raise TimeoutError("The isolated FastAPI process did not become ready")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "docs/demo/hud-current.png")
    parser.add_argument("--blue")
    parser.add_argument("--red")
    parser.add_argument("--base-url", help="Existing server, e.g. http://127.0.0.1:8000")
    parser.add_argument("--alerts", type=int, default=0)
    parser.add_argument("--panel", choices=("partida", "detalle"), default="partida")
    parser.add_argument("--composite", action="store_true", help="Capture hud-demo.html with its synthetic field")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--wait-ms", type=int, default=2200)
    parser.add_argument("--replay-preview", action="store_true", help="Preview the replay overlay with demo data")
    parser.add_argument("--chromium", type=Path)
    args = parser.parse_args()

    backend_python = ROOT / ".venv/Scripts/python.exe"
    if not backend_python.exists():
        backend_python = ROOT / ".venv/bin/python"
    if not backend_python.exists():
        backend_python = Path(sys.executable)

    args.output.parent.mkdir(parents=True, exist_ok=True)

    data_dir: Path | None = None
    process: subprocess.Popen | None = None
    try:
        if args.base_url:
            base = args.base_url.rstrip("/")
        else:
            port = free_port()
            base = f"http://127.0.0.1:{port}"
            data_dir = Path(tempfile.mkdtemp(prefix="fox-obs-hud-qa-"))
            # Only this freshly created directory may be removed below.
            assert data_dir.resolve().parent == Path(tempfile.gettempdir()).resolve()
            env = os.environ.copy()
            env["FOX_OBS_DATA_DIR"] = str(data_dir)
            creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
            process = subprocess.Popen(
                [str(backend_python), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
                cwd=BACKEND,
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creationflags,
            )
            wait_for_api(base, process)
        query_params = {"api": "/api/lol/demo", "alertas": args.alerts, "repeticion": 0}
        if args.blue:
            query_params["azul"] = args.blue
        if args.red:
            query_params["rojo"] = args.red
        if args.panel == "detalle":
            query_params["panel"] = "detalle"
        if args.composite:
            demo_query = urllib.parse.urlencode({"capture": 1, "base": base, "panel": args.panel})
            url = f"{(ROOT / 'docs/demo/hud-demo.html').as_uri()}?{demo_query}"
        else:
            url = f"{base}/scenes/gameplay.html?{urllib.parse.urlencode(query_params)}"

        with sync_playwright() as playwright:
            chromium_kwargs = {"headless": True}
            if args.chromium:
                chromium_kwargs["executable_path"] = str(args.chromium)
            browser = playwright.chromium.launch(**chromium_kwargs)
            page = browser.new_page(
                viewport={"width": args.width, "height": args.height}, device_scale_factor=1
            )
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            if args.replay_preview:
                page.route(
                    "**/api/lol/repeticion",
                    lambda route: route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({
                            "activa": True, "fase": "reproduciendo",
                            "asesino": "Jugador azul", "campeon": "Ahri", "clave": "Ahri",
                        }),
                    ),
                )
            page.goto(url, wait_until="domcontentloaded")
            if args.composite:
                page.wait_for_function("document.querySelector('#overlay')?.naturalWidth === 1920", timeout=15000)
                hud_frame = None
            else:
                page.wait_for_function("document.body.dataset.datos === 'si'", timeout=15000)
                hud_frame = page.main_frame
            page.wait_for_timeout(args.wait_ms)
            page.screenshot(path=str(args.output), omit_background=not args.composite, animations="disabled")
            if hud_frame:
                metrics = hud_frame.evaluate(
                    """() => ({
                      viewport: [innerWidth, innerHeight],
                      scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
                      images: document.images.length,
                      brokenImages: [...document.images].filter(i => i.complete && !i.naturalWidth).length,
                      gameTime: document.querySelector('#cronometro')?.textContent,
                      blueKills: document.querySelector('#kills-azul')?.textContent,
                      redKills: document.querySelector('#kills-rojo')?.textContent,
                      clippedPlayerNames: [...document.querySelectorAll('.jugador__nombre')]
                        .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
                      clippedItemRows: [...document.querySelectorAll('.jugador .objetos')]
                        .filter(e => e.scrollWidth > e.clientWidth + 1).length,
                      playerCardWidth: document.querySelector('.jugador')?.getBoundingClientRect().width,
                      sponsorVisible: document.querySelector('#patrocinios')?.classList.contains('patrocinios--activo'),
                      replayActive: document.body.dataset.repeticion === 'si',
                      replayLayerVisibility: Object.fromEntries(
                        ['barra', 'panel-azul', 'panel-rojo', 'killfeed', 'patrocinios', 'estadisticas', 'repeticion']
                          .map(id => [id, getComputedStyle(document.getElementById(id)).visibility])),
                      sponsorPanelOverlap: (() => {
                        const a = document.querySelector('#patrocinios');
                        const b = document.querySelector('#panel-azul');
                        if (!a?.classList.contains('patrocinios--activo') || !b) return false;
                        const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
                        return x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top;
                      })()
                    })"""
                )
            else:
                metrics = page.evaluate(
                    """() => ({
                      viewport: [innerWidth, innerHeight],
                      scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
                      previewImageLoaded: document.querySelector('#overlay')?.naturalWidth === 1920
                    })"""
                )
            metrics["pageErrors"] = errors
            print(json.dumps({"image": str(args.output.resolve()), "url": url, **metrics}, ensure_ascii=False, indent=2))
            browser.close()
    finally:
        if process:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        if data_dir:
            # SQLite may hold its Windows file handle briefly after process exit.
            for attempt in range(12):
                try:
                    shutil.rmtree(data_dir)
                    break
                except PermissionError:
                    time.sleep(0.5)
            else:
                print(f"Temporary QA data could not be removed: {data_dir}", file=sys.stderr)


if __name__ == "__main__":
    main()
