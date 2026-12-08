FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir "rembg[cpu]==2.0.81" "flask==3.1.3" pillow

ENV REMBG_HOME=/models
ENV REMBG_MODEL=u2net
RUN mkdir -p /models

# Bake the u2net weights into the image layer so container restarts are instant
RUN python -c "from rembg import new_session; new_session('u2net')"

COPY rembg_server.py /app/rembg_server.py

WORKDIR /app
EXPOSE 5001

CMD ["python", "rembg_server.py"]
