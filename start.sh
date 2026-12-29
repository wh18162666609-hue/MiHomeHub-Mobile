#!/bin/bash
# MiHomeHub Mobile 一键启动
cd "$(dirname "$0")"
PORT="${PORT:-18910}"
echo "MiHomeHub Mobile 启动中..."
echo "手机访问: http://<本机局域网IP>:$PORT"
echo "本机访问: http://127.0.0.1:$PORT"
exec python3.11 server.py
