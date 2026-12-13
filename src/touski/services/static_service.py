import requests
from pathlib import Path
import hashlib
import ipaddress
import socket
from typing import Any
from urllib.parse import urlparse

MAX_UNTRUSTED_IMAGE_BYTES = 5 * 1024 * 1024


def image_type(content_type) -> str:
    match content_type:
        case "image/jpeg":
            return ".jpg"
        case "image/png":
            return ".png"
        case "image/gif":
            return ".gif"
        case "image/webp":
            return ".webp"
        case _:
            return ".jpg"


def store_image_from_url(image_url: str, folder: str) -> str:
    res = requests.get(image_url)
    content_type = res.headers.get("Content-Type")

    filename = hashlib.sha256(res.content).hexdigest() + image_type(content_type)

    directory = Path("static/images") / folder
    directory.mkdir(parents=True, exist_ok=True)
    (directory / filename).write_bytes(res.content)

    return f"{folder}/{filename}"


def with_image_url(obj: Any, base_url: str) -> dict:
    # Convertit un modèle SQLAlchemy en dict avec l'URL complète de son image
    # FIX: Utiliser un modèle Pydantic?
    data = obj.__dict__.copy()
    if obj.image_url:
        data["image_url"] = f"{base_url}static/images/{obj.image_url}"
    return data


def store_image_bytes(content: bytes, content_type: str | None, folder: str) -> str:
    filename = hashlib.sha256(content).hexdigest() + image_type(content_type)
    directory = Path("static/images") / folder
    directory.mkdir(parents=True, exist_ok=True)
    (directory / filename).write_bytes(content)
    return f"{folder}/{filename}"


def is_public_http_url(url: str) -> bool:
    # Refuse les schémas autres que http(s) et les hôtes qui pointent vers le réseau interne
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or None)
    except (socket.gaierror, UnicodeError):
        return False
    return all(ipaddress.ip_address(info[4][0]).is_global for info in infos)


def store_untrusted_image_from_url(image_url: str, folder: str) -> str:
    # Pour une URL fournie par un client: pas de redirection, délai, taille max et vrai type image
    if not is_public_http_url(image_url):
        raise ValueError("URL d'image non autorisée")

    with requests.get(image_url, timeout=10, allow_redirects=False, stream=True) as res:
        res.raise_for_status()
        content_type = (res.headers.get("Content-Type") or "").split(";")[0].strip()
        if not content_type.startswith("image/"):
            raise ValueError("Le contenu n'est pas une image")

        content = b""
        for chunk in res.iter_content(64 * 1024):
            content += chunk
            if len(content) > MAX_UNTRUSTED_IMAGE_BYTES:
                raise ValueError("Image trop volumineuse")

    return store_image_bytes(content, content_type, folder)
