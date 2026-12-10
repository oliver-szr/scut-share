"""Local, account-scoped DeepSeek settings and Xiaoman's product help chat."""

import json
import os
import tempfile
from pathlib import Path
from threading import Lock
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr, field_validator

from app.api.dependencies import AuthenticatedUser, require_trusted_origin


router = APIRouter(prefix="/xiaoman", tags=["xiaoman"])
trusted_origin = [Depends(require_trusted_origin)]
settings_lock = Lock()
ModelName = Literal["deepseek-flash", "deepseek-v4-pro"]
DEEPSEEK_URL = "https://api.deepseek.com/chat/completions"
SYSTEM_CONTEXT = """你是华园易享的网页助手“小满”，用简洁、友好的中文回答用户怎样使用本系统。
华园易享是面向华南理工大学校园用户的物品流通项目，提供二手出售、免费借还和免费转赠。
用户可在“浏览物品”查看与筛选物品；登录后可以发布物品，并在“我的发布”“我的交易”“我的借还”“我的转赠”查看对应记录。
网页还有“调研与运营”页面；小满只能说明其入口，不能把示例或未核实的调研数据说成真实调查结果。
免费借还流程包含申请、双方沟通交接、借出确认、归还确认；免费转赠与借还是两种不同的流转方式。
平台有站内消息、举报与申诉；学号仅用于登录，不代表学校官方认证。
你只掌握这些产品说明，不读取实时物品、订单、借还记录或个人资料。用户询问实时状态时，请引导到相应页面查看。
不要声称系统支持在线支付、自动物流、官方校园认证等未列出的功能。遇到不确定的功能，明确说不确定。
优先回答与华园易享、校园物品流通和使用流程有关的问题；其他话题请简短引导回本系统。"""


class XiaomanSettingsInput(BaseModel):
    api_key: SecretStr | None = None
    model: ModelName = "deepseek-flash"

    @field_validator("api_key")
    @classmethod
    def valid_key(cls, value: SecretStr | None) -> SecretStr | None:
        if value is None:
            return None
        key = value.get_secret_value().strip()
        if not 8 <= len(key) <= 256:
            raise ValueError("API Key 长度应为 8～256 个字符。")
        return SecretStr(key)


class XiaomanSettingsPublic(BaseModel):
    configured: bool
    model: ModelName


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1200)

    @field_validator("content")
    @classmethod
    def nonblank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("消息不能为空。")
        return value


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1200)
    history: list[ChatTurn] = Field(default_factory=list, max_length=10)

    @field_validator("message")
    @classmethod
    def nonblank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("消息不能为空。")
        return value


class ChatReply(BaseModel):
    reply: str


def settings_path(request: Request) -> Path:
    # The exe points DATABASE_PATH into the current Windows user's AppData.
    return request.app.state.settings.resolved_database_path.parent / "xiaoman_deepseek.json"


def read_settings(path: Path) -> dict[str, dict[str, str]]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        raise HTTPException(status_code=503, detail="小满设置暂时无法读取。") from None
    if not isinstance(value, dict):
        raise HTTPException(status_code=503, detail="小满设置暂时无法读取。")
    return value


def write_settings(path: Path, value: dict[str, dict[str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary: str | None = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as handle:
            temporary = handle.name
            os.chmod(temporary, 0o600)
            json.dump(value, handle, ensure_ascii=False)
        os.replace(temporary, path)
    except OSError:
        raise HTTPException(status_code=503, detail="小满设置暂时无法保存。") from None
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)


@router.get("/settings", response_model=XiaomanSettingsPublic)
def get_settings(request: Request, user: AuthenticatedUser, response: Response) -> XiaomanSettingsPublic:
    value = read_settings(settings_path(request)).get(str(user.id), {})
    response.headers["Cache-Control"] = "no-store"
    return XiaomanSettingsPublic(configured=bool(value.get("api_key")), model=value.get("model", "deepseek-flash"))


@router.put("/settings", response_model=XiaomanSettingsPublic, dependencies=trusted_origin)
def save_settings(payload: XiaomanSettingsInput, request: Request, user: AuthenticatedUser, response: Response) -> XiaomanSettingsPublic:
    with settings_lock:
        path = settings_path(request)
        value = read_settings(path)
        old_key = value.get(str(user.id), {}).get("api_key")
        key = payload.api_key.get_secret_value() if payload.api_key else old_key
        if not key:
            raise HTTPException(status_code=422, detail="请填写 DeepSeek API Key。")
        value[str(user.id)] = {"api_key": key, "model": payload.model}
        write_settings(path, value)
    response.headers["Cache-Control"] = "no-store"
    return XiaomanSettingsPublic(configured=True, model=payload.model)


@router.delete("/settings", status_code=204, dependencies=trusted_origin)
def delete_settings(request: Request, user: AuthenticatedUser) -> Response:
    with settings_lock:
        path = settings_path(request)
        value = read_settings(path)
        value.pop(str(user.id), None)
        write_settings(path, value)
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


async def complete_chat(key: str, model: ModelName, messages: list[dict[str, str]], max_tokens: int = 700) -> str:
    try:
        async with httpx.AsyncClient(timeout=35.0) as client:
            response = await client.post(
                DEEPSEEK_URL,
                headers={"Authorization": f"Bearer {key}"},
                json={"model": model, "messages": messages, "max_tokens": max_tokens, "thinking": {"type": "disabled"}},
            )
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="暂时无法连接 DeepSeek，请稍后重试。") from None
    if response.status_code == 401:
        raise HTTPException(status_code=502, detail="DeepSeek API Key 无效，请在小满设置中更新。")
    if response.status_code == 402:
        raise HTTPException(status_code=502, detail="DeepSeek 账户余额不足，请检查账户。")
    if response.status_code == 429:
        raise HTTPException(status_code=503, detail="DeepSeek 请求较多，请稍后再试。")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="DeepSeek 暂时无法回答，请稍后重试。")
    try:
        reply = response.json()["choices"][0]["message"]["content"]
        if not isinstance(reply, str) or not reply.strip():
            raise ValueError
        return reply.strip()
    except (KeyError, IndexError, TypeError, ValueError):
        raise HTTPException(status_code=503, detail="DeepSeek 返回的内容暂时无法读取。") from None


@router.post("/chat", response_model=ChatReply, dependencies=trusted_origin)
async def chat(payload: ChatRequest, request: Request, user: AuthenticatedUser, response: Response) -> ChatReply:
    value = read_settings(settings_path(request)).get(str(user.id), {})
    key = value.get("api_key")
    if not key:
        raise HTTPException(status_code=409, detail="请先在小满设置中连接 DeepSeek API。")
    model: ModelName = value.get("model", "deepseek-flash")
    messages = [{"role": "system", "content": SYSTEM_CONTEXT}]
    messages.extend(turn.model_dump() for turn in payload.history)
    messages.append({"role": "user", "content": payload.message})
    reply = await complete_chat(key, model, messages)
    response.headers["Cache-Control"] = "no-store"
    return ChatReply(reply=reply)


@router.post("/settings/test", dependencies=trusted_origin)
async def test_connection(request: Request, user: AuthenticatedUser, response: Response) -> dict[str, bool]:
    value = read_settings(settings_path(request)).get(str(user.id), {})
    if not value.get("api_key"):
        raise HTTPException(status_code=409, detail="请先保存 DeepSeek API Key。")
    await complete_chat(value["api_key"], value.get("model", "deepseek-flash"), [
        {"role": "user", "content": "请只回复：连接成功"},
    ], max_tokens=24)
    response.headers["Cache-Control"] = "no-store"
    return {"connected": True}
