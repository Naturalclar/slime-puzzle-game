"""題字の画面を撮って ogp.jpg を、icon.svg から apple-touch-icon.png を作る。

    pip install playwright pillow && playwright install chromium
    python3 tools/build_ogp.py
"""
import base64, functools, http.server, io, pathlib, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
WALK = 190  # 題字の下まで歩かせるコマ数
REST = 75   # 止まって落ち着くまでのコマ数。目を閉じた瞬間に当たったら変える

# GPU の無い環境では描画が遅く、ゲームが自動で画質を落とす。時計を 1 コマ = 1/60 秒に
# 固定して、どの環境でも最高画質で同じ場面になるようにする。
CLOCK = """
window.NURURI_KEEP = 1; window.__n = 0;
const raf = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = f => raf(() => { window.__n++; f(window.__n * 1000 / 60); });
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1.5)
    page.set_default_timeout(400000)
    page.add_init_script(CLOCK)
    page.goto(f"http://127.0.0.1:{srv.server_port}/")

    def frames(n):
        page.evaluate("n => { window.__goal = window.__n + n }", n)
        page.wait_for_function("window.__n >= window.__goal", polling=50)

    page.wait_for_function("document.documentElement.dataset.screen === 'title'", polling=50)
    frames(150)
    page.keyboard.down("ArrowRight")
    frames(WALK)
    page.keyboard.up("ArrowRight")
    frames(REST)
    data = page.evaluate("document.getElementById('view').toDataURL('image/png')")
    shot = Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGB")
    print("canvas", shot.size)
    shot.resize((1200, 630), Image.Resampling.LANCZOS).save(ROOT / "ogp.jpg", quality=88, optimize=True)

    icon = b.new_page(viewport={"width": 180, "height": 180})
    svg = (ROOT / "icon.svg").read_text(encoding="utf8")
    icon.set_content(f"<style>body{{margin:0;background:#0f3b3c}}svg{{display:block;width:180px;height:180px}}</style>{svg}")
    icon.screenshot(path=ROOT / "apple-touch-icon.png")
    b.close()
