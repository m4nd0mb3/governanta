from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User, UserRole
from app.models.finance_models import AppVersionConfig

router = APIRouter()


class VersionConfigIn(BaseModel):
    latest_version: str
    min_version: str
    download_url: Optional[str] = None
    release_notes: Optional[str] = None
    force_update: bool = False


async def _get_config(db: AsyncSession) -> dict:
    result = await db.execute(
        select(AppVersionConfig).where(AppVersionConfig.id == 1)
    )
    row = result.scalar_one_or_none()
    if row:
        return {
            "latest_version": row.latest_version,
            "min_version":    row.min_version,
            "download_url":   row.download_url or _default_download_url(),
            "release_notes":  row.release_notes or "",
            "force_update":   row.force_update,
            "updated_at": (
                row.updated_at.isoformat() if row.updated_at else None
            ),
        }
    return {
        "latest_version": settings.APP_LATEST_VERSION,
        "min_version":    settings.APP_MIN_VERSION,
        "download_url":   _default_download_url(),
        "release_notes":  settings.APP_RELEASE_NOTES or "",
        "force_update":   settings.APP_FORCE_UPDATE,
        "updated_at":     None,
    }


def _default_download_url() -> str:
    return (
        settings.APP_DOWNLOAD_URL
        or f"{settings.FRONTEND_URL}/downloads/governanta.apk"
    )


@router.get("")
async def get_app_version(db: AsyncSession = Depends(get_db)):
    """Endpoint público — sem autenticação."""
    return await _get_config(db)


@router.get("/admin")
async def get_app_version_admin(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Configuração de versão para o painel admin."""
    if current_user.role != UserRole.admin:
        raise HTTPException(
            403, "Apenas administradores podem ver esta informação"
        )
    return await _get_config(db)


@router.put("")
async def update_app_version(
    payload: VersionConfigIn,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Actualiza a configuração de versão. Apenas administradores."""
    if current_user.role != UserRole.admin:
        raise HTTPException(
            403, "Apenas administradores podem alterar a versão"
        )

    result = await db.execute(
        select(AppVersionConfig).where(AppVersionConfig.id == 1)
    )
    row = result.scalar_one_or_none()

    if row is None:
        row = AppVersionConfig(id=1)
        db.add(row)

    row.latest_version = payload.latest_version
    row.min_version    = payload.min_version
    row.download_url   = payload.download_url or None
    row.release_notes  = payload.release_notes or None
    row.force_update   = payload.force_update

    await db.commit()
    await db.refresh(row)

    return {
        "latest_version": row.latest_version,
        "min_version":    row.min_version,
        "download_url":   row.download_url or _default_download_url(),
        "release_notes":  row.release_notes or "",
        "force_update":   row.force_update,
        "updated_at": (
            row.updated_at.isoformat() if row.updated_at else None
        ),
    }


@router.post("/notify")
async def notify_new_version(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Envia push a todos os utilizadores sobre nova versão. Apenas admins."""
    if current_user.role != UserRole.admin:
        raise HTTPException(
            403, "Apenas administradores podem enviar notificações de versão"
        )

    config = await _get_config(db)

    result = await db.execute(
        select(User).where(
            User.expo_push_token.isnot(None),
            User.is_active.is_(True),
        )
    )
    users = result.scalars().all()

    from app.tasks.notification_tasks import send_expo_push

    title = f"Governanta {config['latest_version']} disponível"
    body = config["release_notes"] or "Nova versão da aplicação disponível. Toca para actualizar."

    sent = 0
    for user in users:
        ok = await send_expo_push(
            user.expo_push_token,
            title,
            body,
            {
                "type": "new_version",
                "version": config["latest_version"],
                "download_url": config["download_url"],
            },
        )
        if ok:
            sent += 1

    return {"sent": sent, "total": len(users)}
