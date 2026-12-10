"""Windows desktop entry point for the bundled SCUT Share website."""

from __future__ import annotations

import os
import socket
import sys
import threading
import webbrowser
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text
from starlette.exceptions import HTTPException
import uvicorn

from app.application import create_app
from app.core.config import Settings
from app.db.session import create_db_engine


class SinglePageApp(StaticFiles):
    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code == 404 and not path.startswith(("api/", "assets/")):
                return await super().get_response("index.html", scope)
            raise


def resource_root() -> Path:
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


def user_data_root() -> Path:
    local_app_data = os.environ.get("LOCALAPPDATA")
    if not local_app_data:
        local_app_data = str(Path.home() / "AppData" / "Local")
    return Path(local_app_data) / "SCUTShare"


def choose_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def migrate_database(database_path: Path, migrations: Path) -> None:
    engine = create_db_engine(database_path)
    try:
        with engine.begin() as connection:
            # Earlier local builds added only these two tables after the shared
            # 20261012_07 schema. Keep that database intact when opening a
            # current main-branch build, whose migration history ends at 07.
            inspector = inspect(connection)
            if inspector.has_table("alembic_version"):
                revision = connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one_or_none()
                if revision == "20261207_08":
                    required_tables = {"users", "auth_sessions", "items", "item_images", "trade_intents", "borrow_requests", "conversations", "messages", "reports", "report_appeals", "gift_requests", "borrow_events", "survey_responses"}
                    if not required_tables.issubset(set(inspector.get_table_names())):
                        raise RuntimeError("旧版数据库结构不完整，请先备份数据后再检查。")
                    connection.execute(text("SELECT 1"))
                    return
            config = Config()
            config.set_main_option("script_location", str(migrations))
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            connection.execute(text("SELECT 1"))
    finally:
        engine.dispose()


def main() -> None:
    root = resource_root()
    site = root / "site"
    migrations = root / "migrations"
    if not (site / "index.html").is_file() or not (migrations / "env.py").is_file():
        raise RuntimeError("安装文件不完整，请重新解压完整压缩包。")

    data_root = user_data_root()
    data_root.mkdir(parents=True, exist_ok=True)
    port = choose_port()
    address = f"http://127.0.0.1:{port}"
    os.environ["DATABASE_PATH"] = str(data_root / "scut_share.db")
    os.environ["UPLOAD_DIR"] = str(data_root / "uploads")
    os.environ["CORS_ORIGINS"] = f'["{address}"]'

    migrate_database(data_root / "scut_share.db", migrations)
    app = create_app(Settings())
    app.mount("/", SinglePageApp(directory=site, html=True), name="website")

    print("华园易享已启动，正在打开浏览器……")
    print(f"访问地址：{address}")
    print(f"数据位置：{data_root}")
    print("关闭此窗口即可停止服务。")
    if os.environ.get("SCUT_SHARE_NO_BROWSER") != "1":
        threading.Timer(1.5, lambda: webbrowser.open(address)).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"启动失败：{exc}", file=sys.stderr)
        input("按回车键退出……")
        raise
