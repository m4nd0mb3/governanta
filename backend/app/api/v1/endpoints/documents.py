from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from typing import List, Optional
import os, uuid, shutil, json

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.config import settings
from app.models.models import Document
from app.schemas.schemas import DocumentResponse

router = APIRouter()

ALLOWED_MIMES = {
    "application/pdf", "image/jpeg", "image/png", "image/webp",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
}


@router.get("/", response_model=List[DocumentResponse])
async def list_documents(
    category: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = select(Document).where(Document.user_id == current_user.id)
    if category:
        q = q.where(Document.category == category)
    if search:
        q = q.where(
            or_(
                Document.name.ilike(f"%{search}%"),
                Document.original_filename.ilike(f"%{search}%"),
            )
        )
    q = q.order_by(Document.created_at.desc()).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("/", response_model=DocumentResponse, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    name: str = Form(...),
    category: Optional[str] = Form(None),
    tags: str = Form("[]"),
    notes: Optional[str] = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if file.content_type not in ALLOWED_MIMES:
        raise HTTPException(400, f"Tipo de ficheiro não permitido: {file.content_type}")

    # Check file size
    contents = await file.read()
    size = len(contents)
    if size > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(400, f"Ficheiro demasiado grande (máx {settings.MAX_UPLOAD_SIZE_MB} MB)")

    # Save to disk
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else "bin"
    filename = f"doc_{current_user.id}_{uuid.uuid4().hex[:10]}.{ext}"
    save_dir = os.path.join(settings.UPLOAD_DIR, "documents", str(current_user.id))
    os.makedirs(save_dir, exist_ok=True)
    save_path = os.path.join(save_dir, filename)

    with open(save_path, "wb") as f:
        f.write(contents)

    try:
        tags_list = json.loads(tags)
    except Exception:
        tags_list = []

    doc = Document(
        user_id=current_user.id,
        name=name,
        original_filename=file.filename,
        file_path=save_path,
        file_size=size,
        mime_type=file.content_type,
        category=category,
        tags=tags_list,
        notes=notes,
    )
    db.add(doc)
    await db.flush()
    await db.refresh(doc)
    return doc


@router.get("/{doc_id}", response_model=DocumentResponse)
async def get_document(
    doc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.user_id == current_user.id)
    )
    d = result.scalar_one_or_none()
    if not d:
        raise HTTPException(404, "Documento não encontrado")
    return d


@router.get("/{doc_id}/download")
async def download_document(
    doc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.user_id == current_user.id)
    )
    d = result.scalar_one_or_none()
    if not d:
        raise HTTPException(404, "Documento não encontrado")
    if not os.path.exists(d.file_path):
        raise HTTPException(404, "Ficheiro não encontrado no servidor")
    return FileResponse(
        d.file_path,
        media_type=d.mime_type or "application/octet-stream",
        filename=d.original_filename,
    )


@router.delete("/{doc_id}", status_code=204)
async def delete_document(
    doc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.user_id == current_user.id)
    )
    d = result.scalar_one_or_none()
    if not d:
        raise HTTPException(404, "Documento não encontrado")
    # Remove file from disk
    if d.file_path and os.path.exists(d.file_path):
        os.remove(d.file_path)
    await db.delete(d)
