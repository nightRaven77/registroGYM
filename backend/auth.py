import os
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

_db_url = os.environ.get("DATABASE_URL", "")
_is_prod_db = bool(_db_url) and ("sqlite" not in _db_url.lower())
_env_secret = os.environ.get("JWT_SECRET_KEY", "").strip()

if _is_prod_db and not _env_secret:
    raise RuntimeError(
        "JWT_SECRET_KEY es obligatorio en producción cuando DATABASE_URL apunta a PostgreSQL."
    )

SECRET_KEY = _env_secret or secrets.token_hex(32)
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30
PBKDF2_ITERATIONS = 600_000

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/auth/login", auto_error=False
)


def get_password_hash(password: str) -> str:
    """Secure versioned PBKDF2 SHA-256 password hashing (600,000 iterations + 16-byte salt)."""
    salt = os.urandom(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${key.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify plain password against versioned or legacy PBKDF2 hash using constant-time comparison."""
    try:
        if not hashed_password or "$" not in hashed_password:
            return False

        parts = hashed_password.split("$")
        if len(parts) == 4 and parts[0] == "pbkdf2_sha256":
            iterations = int(parts[1])
            salt = bytes.fromhex(parts[2])
            key = bytes.fromhex(parts[3])
        elif len(parts) == 2:
            # Legacy format: <salt_hex>$<key_hex> at 100,000 iterations
            iterations = 100_000
            salt = bytes.fromhex(parts[0])
            key = bytes.fromhex(parts[1])
        else:
            return False

        new_key = hashlib.pbkdf2_hmac(
            "sha256", plain_password.encode("utf-8"), salt, iterations
        )
        return hmac.compare_digest(key, new_key)
    except Exception:
        return False


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(token: Optional[str] = Depends(oauth2_scheme)) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: Optional[str] = payload.get("sub")
        email: Optional[str] = payload.get("email")
        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token JWT inválido: falta identificador de usuario.",
            )
        return {"id": user_id, "email": email}
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token JWT expirado o inválido.",
        )


def require_authenticated_user(
    current_user: Optional[Dict[str, Any]] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Enforces that the caller provided a valid authenticated JWT."""
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida para realizar esta operación.",
        )
    return current_user


def verify_profile_access(target_profile_id: str, current_user: Optional[Dict[str, Any]]) -> None:
    """
    Validates that a valid JWT token is present and its subject ('sub') matches target_profile_id.
    Prevents unauthenticated access and IDOR across user profiles.
    """
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida para acceder a este perfil.",
        )
    if current_user.get("id") != target_profile_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para acceder o modificar datos de otro perfil.",
        )
