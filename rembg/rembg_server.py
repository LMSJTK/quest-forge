"""
Minimal HTTP wrapper around rembg for background removal.
POST /api/remove with image bytes -> returns PNG with alpha channel.
"""

import io
import os
import threading

import onnxruntime as ort
from flask import Flask, Response, request
from PIL import Image
from rembg import new_session, remove

MODEL_NAME = os.getenv("REMBG_MODEL", "u2net")
MAX_UPLOAD_BYTES = int(os.getenv("REMBG_MAX_UPLOAD_BYTES", 16 * 1024 * 1024))
PORT = int(os.getenv("PORT", "5001"))

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES


def build_session():
    opts = ort.SessionOptions()
    opts.enable_cpu_mem_arena = False
    threads = int(os.getenv("REMBG_THREADS", "2"))
    opts.intra_op_num_threads = threads
    opts.inter_op_num_threads = threads
    return new_session(MODEL_NAME, sess_opts=opts)


session = build_session()
inference_lock = threading.Lock()


@app.route("/api/remove", methods=["POST"])
def remove_bg():
    input_bytes = request.get_data()
    if not input_bytes:
        return Response("No image data provided", status=400)

    with inference_lock:
        output_bytes = remove(input_bytes, session=session)
    return Response(output_bytes, mimetype="image/png")


@app.route("/health", methods=["GET"])
def health():
    return Response("ok", status=200)


if __name__ == "__main__":
    print(f"Warming up rembg model '{MODEL_NAME}'...")
    warmup = io.BytesIO()
    Image.new("RGB", (1, 1)).save(warmup, format="PNG")
    remove(warmup.getvalue(), session=session)
    print(f"rembg ready on port {PORT}")
    app.run(host="0.0.0.0", port=PORT)
