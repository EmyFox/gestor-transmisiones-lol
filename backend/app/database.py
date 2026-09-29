import os
from pathlib import Path

from sqlmodel import Session, create_engine


DATA_DIR = Path(os.environ.get("FOX_OBS_DATA_DIR", Path(__file__).resolve().parents[1] / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DATABASE_URL = f"sqlite:///{(DATA_DIR / 'fox_obs.db').as_posix()}"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})


def get_session():
    with Session(engine) as session:
        yield session
