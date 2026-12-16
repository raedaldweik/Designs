"""HTTP API for document de-identification (mounted under /api by app.main)."""
from __future__ import annotations

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from . import service

router = APIRouter(prefix="/api", tags=["documents"])

_NO_STORE = {"Cache-Control": "no-store"}


class DocChangeIn(BaseModel):
    info_type: str
    method: str


class DocPolicyPatchIn(BaseModel):
    changes: list[DocChangeIn] | None = None
    apply_all: str | None = None


@router.post("/documents")
async def documents_upload(file: UploadFile = File(...), attestation: str = Form("")):
    """Upload a PDF and scan it. ``attestation=true`` confirms the caller may process the file."""
    limit = service.MAX_DOCUMENT_MB * 1024 * 1024
    data = await file.read(limit + 1)
    attested = attestation.strip().lower() in ("true", "1", "yes", "on")
    return await run_in_threadpool(service.create, file.filename or "", data, attested)


@router.get("/documents")
def documents_list():
    return {"documents": service.list_documents()}


@router.get("/documents/capabilities")
def documents_capabilities():
    """Upload limits and whether the optional OCR engine is installed (and what it does not read)."""
    return service.capabilities()


@router.get("/documents/{doc_id}")
def documents_get(doc_id: str):
    return service.get_document(doc_id)


@router.delete("/documents/{doc_id}")
def documents_delete(doc_id: str):
    return service.delete(doc_id)


@router.get("/documents/{doc_id}/pages/{page}")
def documents_page(doc_id: str, page: int):
    return service.get_page(doc_id, page)


@router.get("/documents/{doc_id}/pages/{page}/original.png")
def documents_original_png(doc_id: str, page: int, reveal: bool = False):
    return Response(service.original_png(doc_id, page, reveal), media_type="image/png", headers=_NO_STORE)


@router.get("/documents/{doc_id}/pages/{page}/protected.png")
def documents_protected_png(doc_id: str, page: int):
    return Response(service.protected_png(doc_id, page), media_type="image/png", headers=_NO_STORE)


@router.patch("/documents/{doc_id}/policy")
def documents_policy(doc_id: str, body: DocPolicyPatchIn):
    changes = [c.model_dump() for c in body.changes] if body.changes else None
    return service.patch_policy(doc_id, changes, body.apply_all)


@router.post("/documents/{doc_id}/approve")
def documents_approve(doc_id: str):
    return service.approve(doc_id)


@router.get("/documents/{doc_id}/download")
def documents_download(doc_id: str):
    path, filename = service.download(doc_id)
    return FileResponse(str(path), filename=filename, media_type="application/pdf", headers=_NO_STORE)


@router.get("/documents/{doc_id}/manifest")
def documents_manifest(doc_id: str, download: bool = False):
    manifest = service.manifest(doc_id)
    headers = dict(_NO_STORE)
    if download:
        headers["Content-Disposition"] = f'attachment; filename="{doc_id}.manifest.json"'
    return JSONResponse(manifest, headers=headers)


@router.get("/sample-document")
def sample_document(kind: str = "text"):
    """A generated example: ``text`` (default), ``scanned`` (no text layer) or ``picture`` (text with a photo)."""
    path = service.sample_file(kind)
    return FileResponse(str(path), filename=path.name, media_type="application/pdf")
