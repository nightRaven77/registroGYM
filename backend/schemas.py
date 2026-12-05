import re
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict, field_validator


class UserRegisterSchema(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    avatar: str = "👤"


class UserLoginSchema(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserProfileUpdateSchema(BaseModel):
    name: Optional[str] = Field(default=None, max_length=100)
    avatar: Optional[str] = Field(default=None, max_length=16)


class PasswordChangeSchema(BaseModel):
    currentPassword: str = Field(..., min_length=1, max_length=128)
    newPassword: str = Field(..., min_length=6, max_length=128)


class AccountDeleteSchema(BaseModel):
    currentPassword: str = Field(..., min_length=1, max_length=128)


class SyncPayload(BaseModel):
    routines: Optional[List[Dict[str, Any]]] = None
    weightsHistory: Optional[Dict[str, Any]] = None
    workoutHistory: Optional[List[Dict[str, Any]]] = None
    activeSession: Optional[Dict[str, Any]] = None
    exerciseNotes: Optional[Dict[str, str]] = None
    updatedAt: Optional[str] = None


class WorkoutLogUpdateSchema(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: Optional[str] = Field(default=None, max_length=120)
    dayName: str = Field(..., min_length=1, max_length=150)
    dateFormatted: str = Field(..., min_length=1, max_length=80)
    timeFormatted: str = Field(..., min_length=1, max_length=40)
    completedAtIso: Optional[str] = Field(default=None, max_length=64)
    durationSeconds: int = Field(default=0, ge=0, le=86400)
    totalSets: int = Field(default=0, ge=0, le=1000)
    totalVolumeKg: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    detailedExercises: List[Dict[str, Any]] = Field(default_factory=list)


_SAFE_IMAGE_DATA_URL_RE = re.compile(
    r"^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$",
    re.IGNORECASE,
)


class ExerciseCreateSchema(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=120)
    category: str = Field(..., min_length=1, max_length=50)
    equipment: Optional[str] = "General"
    defaultSets: Optional[int] = Field(default=3, ge=1, le=20)
    defaultReps: Optional[int] = Field(default=12, ge=1, le=600)
    unit: Optional[str] = "reps"
    imageUrl: Optional[str] = Field(default=None, max_length=2_000_000)

    @field_validator("imageUrl")
    @classmethod
    def validate_image_url(cls, value: Optional[str]) -> Optional[str]:
        if value is None or value == "":
            return None
        val = value.strip()
        if val.startswith("assets/") and ".." not in val and not val.lower().endswith(".svg"):
            return val
        if _SAFE_IMAGE_DATA_URL_RE.match(val):
            return val
        raise ValueError(
            "imageUrl debe ser una ruta relativa segura en assets/ o una imagen base64 PNG/JPEG/WEBP/GIF."
        )


class PushSubscriptionSchema(BaseModel):
    endpoint: str = Field(..., min_length=1)
    keys: Optional[Dict[str, str]] = None
    expirationTime: Optional[Any] = None


class RestPushScheduleSchema(BaseModel):
    seconds: int = Field(default=60, ge=1, le=3600)
    exerciseName: Optional[str] = Field(default=None, max_length=120)
