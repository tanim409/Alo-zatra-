from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class District(Base):
    __tablename__ = "districts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    name_bn: Mapped[str] = mapped_column(String(120), nullable=False)


class Barrier(Base):
    __tablename__ = "barriers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    label_en: Mapped[str] = mapped_column(String(160), nullable=False)
    label_bn: Mapped[str] = mapped_column(String(160), nullable=False)
    default_task_en: Mapped[str] = mapped_column(String(255), nullable=False)
    default_task_bn: Mapped[str] = mapped_column(String(255), nullable=False)


class NeedType(Base):
    __tablename__ = "need_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    label_en: Mapped[str] = mapped_column(String(120), nullable=False)
    label_bn: Mapped[str] = mapped_column(String(120), nullable=False)
