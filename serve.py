"""Serve only the two Revenge plugin files on the same device."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parent
paths = {'/MoeGuard/manifest.json': 'application/json', '/MoeGuard/index.js': 'application/javascript'}
if (root / 'dist').exists():
    data = {url: (root / 'dist' / url[1:]).read_bytes() for url in paths}
elif (root / 'MoeGuard').exists():
    data = {url: (root / url[1:]).read_bytes() for url in paths}
else:
    with ZipFile(root / 'MoeGuard-Revenge.zip') as archive:
        data = {url: archive.read(url[1:]) for url in paths}

class Plugin(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in paths:
            self.send_error(404)
            return
        body = data[self.path]
        self.send_response(200)
        self.send_header('Content-Type', paths[self.path])
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

if __name__ == '__main__':
    with HTTPServer(('127.0.0.1', 8765), Plugin) as server:
        print('Revenge URL  http://127.0.0.1:8765/MoeGuard/', flush=True)
        server.serve_forever()
