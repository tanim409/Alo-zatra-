import uuid
import httpx
from fastapi import UploadFile

from app.core.config import get_settings


class StorageService:
    """Handles private Supabase Storage bucket uploads and signed URLs."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_url = self.settings.SUPABASE_URL.rstrip("/")
        self.bucket = self.settings.SUPABASE_STORAGE_BUCKET
        self.headers = {
            "Authorization": f"Bearer {self.settings.SUPABASE_SECRET_KEY}",
            "apikey": self.settings.SUPABASE_SECRET_KEY,
        }

    def ensure_private_bucket(self) -> None:
        url = f"{self.base_url}/storage/v1/bucket"
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(f"{url}/{self.bucket}", headers=self.headers)
            if resp.status_code == 404 or resp.status_code == 400:
                client.post(
                    url,
                    headers=self.headers,
                    json={"id": self.bucket, "name": self.bucket, "public": False},
                )

    def upload_file(self, case_code: str, file: UploadFile) -> str:
        self.ensure_private_bucket()
        ext = ""
        if file.filename and "." in file.filename:
            ext = "." + file.filename.rsplit(".", 1)[-1].lower()
        object_path = f"{case_code}/{uuid.uuid4().hex}{ext}"
        content = file.file.read()
        upload_url = f"{self.base_url}/storage/v1/object/{self.bucket}/{object_path}"
        headers = {
            **self.headers,
            "Content-Type": file.content_type or "application/octet-stream",
        }
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(upload_url, headers=headers, content=content)
            if resp.status_code not in (200, 201):
                raise RuntimeError(f"Storage upload failed: {resp.status_code} {resp.text}")
        return object_path

    def create_signed_url(self, object_path: str, expires_in: int = 300) -> str | None:
        if not object_path:
            return None
        sign_url = f"{self.base_url}/storage/v1/object/sign/{self.bucket}/{object_path}"
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                sign_url,
                headers=self.headers,
                json={"expiresIn": expires_in},
            )
            if resp.status_code == 200:
                data = resp.json()
                signed = data.get("signedURL") or data.get("signedUrl")
                if signed:
                    if signed.startswith("/"):
                        return f"{self.base_url}/storage/v1{signed}"
                    return signed
        return None
