#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""MiHomeHub Mobile - 开源米家手机端后端 (GPL-3.0)

基于 Do1e/mijia-api (GPL-3.0) 提供扫码登录、设备控制、场景执行等 API，
并托管手机端 PWA 静态页面。
"""
import base64
import json
import os
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

import requests
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from mijiaAPI import mijiaAPI
from mijiaAPI.devices import get_device_info as fetch_device_info

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
WEB_DIR = BASE_DIR / "web"
AUTH_PATH = DATA_DIR / "auth.json"
SPEC_CACHE = DATA_DIR / "spec_cache.json"
DATA_DIR.mkdir(exist_ok=True)

app = FastAPI(title="MiHomeHub Mobile", version="1.0.0")

_api: Optional[mijiaAPI] = None
_api_lock = threading.Lock()
_qr_jobs: Dict[str, Dict[str, Any]] = {}
_specs: Dict[str, Any] = {}

if SPEC_CACHE.exists():
    try:
        _specs = json.loads(SPEC_CACHE.read_text(encoding="utf-8"))
    except Exception:
        _specs = {}


def get_api() -> mijiaAPI:
    global _api
    with _api_lock:
        if _api is None:
            _api = mijiaAPI(auth_data_path=str(AUTH_PATH))
        return _api


def save_specs() -> None:
    try:
        SPEC_CACHE.write_text(json.dumps(_specs, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


@app.get("/api/status")
def status() -> Dict[str, Any]:
    api = get_api()
    logged = bool(api.available) and AUTH_PATH.exists()
    return {"logged_in": logged, "auth_path": str(AUTH_PATH)}


@app.post("/api/login/qr")
def login_qr() -> Dict[str, Any]:
    api = get_api()
    try:
        data = api._get_qr_login_data()
    except Exception as e:
        raise HTTPException(400, f"获取二维码失败: {e}")
    if data.get("refreshed"):
        return {"logged_in": True, "refreshed": True}
    sid = uuid.uuid4().hex
    _qr_jobs[sid] = {"status": "waiting", "data": data, "error": None, "ts": time.time()}
    # 后台线程长轮询等待扫码
    t = threading.Thread(target=_complete_login, args=(sid,), daemon=True)
    t.start()
    return {
        "logged_in": False,
        "sid": sid,
        "qr": data.get("qr"),
        "loginUrl": data.get("loginUrl"),
    }


def _complete_login(sid: str) -> None:
    job = _qr_jobs.get(sid)
    if not job:
        return
    try:
        api = get_api()
        api._complete_qr_login(job["data"])
        job["status"] = "success"
    except Exception as e:
        job["status"] = "error"
        job["error"] = str(e)


@app.get("/api/login/poll")
def login_poll(sid: str) -> Dict[str, Any]:
    job = _qr_jobs.get(sid)
    if not job:
        raise HTTPException(404, "登录任务不存在")
    if time.time() - job["ts"] > 180 and job["status"] == "waiting":
        job["status"] = "error"
        job["error"] = "二维码已过期，请刷新"
    return {"status": job["status"], "error": job["error"]}


@app.get("/api/qr/image")
def qr_image(url: str):
    """代理米家二维码图片，避免浏览器跨域问题"""
    try:
        r = requests.get(url, timeout=20)
        r.raise_for_status()
        return Response(content=r.content, media_type=r.headers.get("Content-Type", "image/png"))
    except Exception as e:
        raise HTTPException(502, f"二维码图片获取失败: {e}")


def _require_login() -> mijiaAPI:
    api = get_api()
    if not (api.available and AUTH_PATH.exists()):
        raise HTTPException(401, "尚未登录，请先扫码")
    return api


@app.get("/api/homes")
def homes() -> Any:
    try:
        return _require_login().get_homes_list()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/api/devices")
def devices(home_id: Optional[str] = None) -> Any:
    try:
        return _require_login().get_devices_list(home_id)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/api/scenes")
def scenes(home_id: Optional[str] = None) -> Any:
    try:
        return _require_login().get_scenes_list(home_id)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/api/spec")
def device_spec(spec_type: str) -> Any:
    """获取设备 MIoT 规格（带本地缓存），用于自动生成控制面板"""
    if spec_type in _specs:
        return _specs[spec_type]
    try:
        info = fetch_device_info(spec_type)
        _specs[spec_type] = info
        save_specs()
        return info
    except Exception as e:
        raise HTTPException(500, f"获取设备规格失败: {e}")


class PropItem(BaseModel):
    did: str
    siid: int
    piid: int
    value: Optional[Any] = None


@app.post("/api/prop/get")
def prop_get(items: list[PropItem]) -> Any:
    try:
        return _require_login().get_devices_prop([x.model_dump(exclude={"value"}) for x in items])
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/api/prop/set")
def prop_set(item: PropItem) -> Any:
    try:
        return _require_login().set_devices_prop(item.model_dump())
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


class ActionItem(BaseModel):
    did: str
    siid: int
    aiid: int
    params: Optional[list] = None


@app.post("/api/action")
def run_action(item: ActionItem) -> Any:
    try:
        data = item.model_dump()
        if not data.get("params"):
            data.pop("params", None)
        return _require_login().run_action(data)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


class SceneRun(BaseModel):
    scene_id: str
    home_id: str


@app.post("/api/scene/run")
def scene_run(item: SceneRun) -> Any:
    try:
        ok = _require_login().run_scene(item.scene_id, item.home_id)
        return {"ok": bool(ok)}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/api/logout")
def logout() -> Dict[str, Any]:
    global _api
    with _api_lock:
        _api = None
    if AUTH_PATH.exists():
        AUTH_PATH.unlink()
    return {"ok": True}


@app.get("/manifest.json")
def manifest():
    return FileResponse(WEB_DIR / "manifest.json", media_type="application/manifest+json")


@app.get("/sw.js")
def service_worker():
    return FileResponse(WEB_DIR / "sw.js", media_type="application/javascript")


app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="web")


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "18910"))
    uvicorn.run(app, host="0.0.0.0", port=port)
