import hashlib
import json
import os
import sqlite3
import time
from datetime import datetime, timezone
from typing import Dict, Any, Optional, List
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from backend.auth import get_password_hash, verify_password, create_access_token
from backend.seed_data import BACKEND_GUIDE_MAPPING, INITIAL_CATALOG_SEED

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_FILE = os.path.join(BASE_DIR, "gymtracker.db")
SEED_EXERCISE_IDS = {item["id"] for item in INITIAL_CATALOG_SEED}


def _scope_id(profile_id: str, raw_id: str) -> str:
    prefix = f"{profile_id}:"
    return raw_id if raw_id.startswith(prefix) else f"{prefix}{raw_id}"


def _unscope_id(profile_id: str, stored_id: str) -> str:
    prefix = f"{profile_id}:"
    return stored_id[len(prefix):] if stored_id.startswith(prefix) else stored_id


class StorageRepository:
    """
    Repository class encapsulating storage access for both Supabase (SQLAlchemy)
    and local SQLite fallback. Adheres to Single Responsibility & Dependency Inversion principles.
    """

    @staticmethod
    def init_sqlite_db():
        """Initialize local SQLite tables for fallback storage."""
        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS users (
                        id TEXT PRIMARY KEY,
                        email TEXT UNIQUE NOT NULL,
                        hashed_password TEXT NOT NULL,
                        name TEXT NOT NULL,
                        avatar TEXT DEFAULT '👤',
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS profiles (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        avatar TEXT NOT NULL
                    )
                """)
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS profile_data (
                        profile_id TEXT PRIMARY KEY,
                        routines_json TEXT,
                        weights_json TEXT,
                        history_json TEXT,
                        active_session_json TEXT,
                        exercise_notes_json TEXT,
                        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)
                cursor.execute("PRAGMA table_info(profile_data)")
                p_cols = [col[1] for col in cursor.fetchall()]
                if "exercise_notes_json" not in p_cols:
                    cursor.execute("ALTER TABLE profile_data ADD COLUMN exercise_notes_json TEXT")

                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS push_subscriptions (
                        profile_id TEXT PRIMARY KEY,
                        endpoint TEXT NOT NULL,
                        keys_json TEXT,
                        expiration_time TEXT,
                        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)

                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS exercises (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        category TEXT NOT NULL,
                        equipment TEXT DEFAULT 'General',
                        default_sets INTEGER DEFAULT 3,
                        default_reps INTEGER DEFAULT 12,
                        unit TEXT DEFAULT 'reps',
                        image_url TEXT,
                        musclewiki_url TEXT,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)

                cursor.execute("PRAGMA table_info(exercises)")
                columns = [col[1] for col in cursor.fetchall()]
                if "unit" not in columns:
                    cursor.execute("ALTER TABLE exercises ADD COLUMN unit TEXT DEFAULT 'reps'")
                if "equipment" not in columns:
                    cursor.execute("ALTER TABLE exercises ADD COLUMN equipment TEXT DEFAULT 'General'")
                if "musclewiki_url" not in columns:
                    cursor.execute("ALTER TABLE exercises ADD COLUMN musclewiki_url TEXT")

                cursor.execute("SELECT COUNT(*) FROM profiles")
                if cursor.fetchone()[0] == 0:
                    cursor.execute("INSERT INTO profiles VALUES ('prof_guest', 'Invitado / Anónimo', '👤')")

                cursor.execute("SELECT COUNT(*) FROM exercises")
                if cursor.fetchone()[0] == 0:
                    for item in INITIAL_CATALOG_SEED:
                        cursor.execute(
                            """
                            INSERT INTO exercises (id, name, category, equipment, default_sets, default_reps, unit, image_url)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                item["id"],
                                item["name"],
                                item["category"],
                                item["equipment"],
                                item["defaultSets"],
                                item["defaultReps"],
                                item["unit"],
                                None,
                            ),
                        )
                else:
                    # Repair legacy official seed rows created with placeholder defaults
                    # (default_sets = 1 or ab1 default_reps = 390) while leaving custom exercises intact.
                    for item in INITIAL_CATALOG_SEED:
                        cursor.execute(
                            """
                            UPDATE exercises
                            SET equipment = ?, default_sets = ?, default_reps = ?, unit = ?
                            WHERE id = ?
                              AND (default_sets = 1 OR (id = 'ab1' AND default_reps = 390))
                            """,
                            (
                                item["equipment"],
                                item["defaultSets"],
                                item["defaultReps"],
                                item["unit"],
                                item["id"],
                            ),
                        )

                conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite fallback initialization error: {e}")

    @staticmethod
    def register_user(
        email: str,
        password: str,
        name: str,
        avatar: str = "👤",
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Register user persistently in Supabase PostgreSQL or SQLite fallback DB."""
        email_clean = email.lower().strip()
        u_id = "prof_" + hashlib.md5(email_clean.encode("utf-8")).hexdigest()[:10]
        pwd_hash = get_password_hash(password)
        persisted = False

        if has_supabase and db is not None:
            try:
                from backend.models import UserModel

                existing = db.query(UserModel).filter(UserModel.email == email_clean).first()
                if existing:
                    raise HTTPException(status_code=400, detail="El correo electrónico ya está registrado.")

                user = UserModel(
                    id=u_id,
                    email=email_clean,
                    hashed_password=pwd_hash,
                    name=name,
                    avatar=avatar,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
                persisted = True

                token = create_access_token({"sub": user.id, "email": user.email})
                return {
                    "token": token,
                    "user": {"id": user.id, "name": user.name, "email": user.email, "avatar": user.avatar},
                }
            except HTTPException:
                raise
            except Exception as e:
                print(f"⚠️ Error en registro Supabase (Usando SQLite fallback): {e}")
                db.rollback()

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email_clean,))
                if cursor.fetchone():
                    raise HTTPException(status_code=400, detail="El correo electrónico ya está registrado.")

                cursor.execute(
                    "INSERT INTO users (id, email, hashed_password, name, avatar) VALUES (?, ?, ?, ?, ?)",
                    (u_id, email_clean, pwd_hash, name, avatar),
                )
                cursor.execute(
                    "INSERT OR REPLACE INTO profiles (id, name, avatar) VALUES (?, ?, ?)",
                    (u_id, name, avatar),
                )
                conn.commit()
                persisted = True
        except HTTPException:
            raise
        except Exception as e:
            print(f"ℹ️ SQLite register error: {e}")

        if not persisted:
            raise HTTPException(
                status_code=503,
                detail="No se pudo persistir el registro de usuario en la base de datos.",
            )

        token = create_access_token({"sub": u_id, "email": email_clean})
        return {
            "token": token,
            "user": {"id": u_id, "name": name, "email": email_clean, "avatar": avatar},
        }

    @staticmethod
    def authenticate_user(
        email: str,
        password: str,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Authenticate user persistently against Supabase PostgreSQL or SQLite fallback DB."""
        email_clean = email.lower().strip()

        if has_supabase and db is not None:
            try:
                from backend.models import UserModel

                user = db.query(UserModel).filter(UserModel.email == email_clean).first()
                if user and verify_password(password, user.hashed_password):
                    token = create_access_token({"sub": user.id, "email": user.email})
                    return {
                        "token": token,
                        "user": {"id": user.id, "name": user.name, "email": user.email, "avatar": user.avatar},
                    }
            except Exception as e:
                print(f"⚠️ Error auth Supabase (Usando SQLite fallback): {e}")

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT id, email, hashed_password, name, avatar FROM users WHERE LOWER(email) = ?",
                    (email_clean,),
                )
                row = cursor.fetchone()

            if row and verify_password(password, row[2]):
                token = create_access_token({"sub": row[0], "email": row[1]})
                return {
                    "token": token,
                    "user": {"id": row[0], "name": row[3], "email": row[1], "avatar": row[4]},
                }
        except Exception as e:
            print(f"ℹ️ SQLite login error: {e}")

        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos.")

    @staticmethod
    def get_exercises(db: Optional[Session] = None, has_supabase: bool = False) -> List[Dict[str, Any]]:
        """Fetch all exercises from database (Supabase or SQLite)."""
        if has_supabase and db is not None:
            try:
                from backend.models import ExerciseModel

                ex_models = db.query(ExerciseModel).order_by(ExerciseModel.category, ExerciseModel.name).all()
                if not ex_models:
                    for item in INITIAL_CATALOG_SEED:
                        m = ExerciseModel(
                            id=item["id"],
                            name=item["name"],
                            category=item["category"],
                            equipment=item["equipment"],
                            default_sets=item["defaultSets"],
                            default_reps=item["defaultReps"],
                            weight_unit=item["unit"],
                        )
                        db.add(m)
                    db.commit()
                    ex_models = db.query(ExerciseModel).order_by(ExerciseModel.category, ExerciseModel.name).all()

                return [
                    {
                        "id": ex.id,
                        "name": ex.name,
                        "category": ex.category,
                        "equipment": ex.equipment or "General",
                        "defaultSets": ex.default_sets or 3,
                        "defaultReps": ex.default_reps or 12,
                        "unit": ex.weight_unit if ex.weight_unit in ("reps", "seg", "min") else "reps",
                        "imageUrl": ex.image_url,
                        "guideSlug": BACKEND_GUIDE_MAPPING.get(ex.id, {}).get("guideSlug"),
                        "alternatives": BACKEND_GUIDE_MAPPING.get(ex.id, {}).get("alternatives", []),
                    }
                    for ex in ex_models
                ]
            except Exception as e:
                print(f"⚠️ Error leyendo ejercicios de Supabase: {e}")

        with sqlite3.connect(DB_FILE) as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT id, name, category, equipment, default_sets, default_reps, unit, image_url FROM exercises ORDER BY category, name"
            )
            rows = cursor.fetchall()

        return [
            {
                "id": r[0],
                "name": r[1],
                "category": r[2],
                "equipment": r[3] or "General",
                "defaultSets": r[4] or 3,
                "defaultReps": r[5] or 12,
                "unit": r[6] or "reps",
                "imageUrl": r[7],
                "guideSlug": BACKEND_GUIDE_MAPPING.get(r[0], {}).get("guideSlug"),
                "alternatives": BACKEND_GUIDE_MAPPING.get(r[0], {}).get("alternatives", []),
            }
            for r in rows
        ]

    @staticmethod
    def save_exercise(
        ex_dict: Dict[str, Any],
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Create or update a custom exercise in catalog (protecting official seed IDs)."""
        raw_id = ex_dict.get("id")
        if raw_id and raw_id in SEED_EXERCISE_IDS:
            raise HTTPException(
                status_code=403,
                detail="No está permitido sobrescribir ejercicios del catálogo oficial.",
            )

        ex_id = raw_id or ("ex_" + str(int(os.urandom(4).hex(), 16)))
        name = ex_dict.get("name", "Nuevo Ejercicio")
        category = ex_dict.get("category", "Pierna")
        equipment = ex_dict.get("equipment", "General")
        default_sets = ex_dict.get("defaultSets", 3)
        default_reps = ex_dict.get("defaultReps", 12)
        unit = ex_dict.get("unit", "reps")
        image_url = ex_dict.get("imageUrl")

        if has_supabase and db is not None:
            try:
                from backend.models import ExerciseModel

                ex_m = db.query(ExerciseModel).filter(ExerciseModel.id == ex_id).first()
                if not ex_m:
                    ex_m = ExerciseModel(
                        id=ex_id,
                        name=name,
                        category=category,
                        equipment=equipment,
                        default_sets=default_sets,
                        default_reps=default_reps,
                        weight_unit=unit,
                        image_url=image_url,
                    )
                    db.add(ex_m)
                else:
                    ex_m.name = name
                    ex_m.category = category
                    ex_m.equipment = equipment
                    ex_m.default_sets = default_sets
                    ex_m.default_reps = default_reps
                    ex_m.weight_unit = unit
                    if image_url is not None:
                        ex_m.image_url = image_url
                db.commit()
            except Exception as e:
                print(f"⚠️ Error guardando ejercicio en Supabase: {e}")
                db.rollback()

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute(
                    """
                    INSERT OR REPLACE INTO exercises (id, name, category, equipment, default_sets, default_reps, unit, image_url)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (ex_id, name, category, equipment, default_sets, default_reps, unit, image_url),
                )
                conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite save exercise error: {e}")

        return {
            "id": ex_id,
            "name": name,
            "category": category,
            "equipment": equipment,
            "defaultSets": default_sets,
            "defaultReps": default_reps,
            "unit": unit,
            "imageUrl": image_url,
        }

    @staticmethod
    def get_state(profile_id: str, db: Optional[Session] = None, has_supabase: bool = False) -> Dict[str, Any]:
        """Fetch full profile state (routines, weights, history, active session, exercise notes)."""
        routines = None
        weights_history = {}
        workout_history = []
        active_session = None
        exercise_notes = {}
        updated_at_iso = None

        if has_supabase and db is not None:
            try:
                from backend.models import RoutineModel, WorkoutLogModel, ProfileDataModel

                p_data = db.query(ProfileDataModel).filter(ProfileDataModel.profile_id == profile_id).first()
                r_models = db.query(RoutineModel).filter(RoutineModel.user_id == profile_id).all()

                if p_data and p_data.routines_json is not None:
                    routines = json.loads(p_data.routines_json)
                elif r_models:
                    routines = [
                        {"id": _unscope_id(profile_id, r.id), "name": r.name, "days": r.days_data}
                        for r in r_models
                    ]

                w_models = (
                    db.query(WorkoutLogModel)
                    .filter(WorkoutLogModel.user_id == profile_id)
                    .order_by(WorkoutLogModel.created_at.desc())
                    .all()
                )
                if w_models:
                    workout_history = [
                        {
                            "id": _unscope_id(profile_id, w.id),
                            "dayName": w.day_name,
                            "dateFormatted": w.date_formatted,
                            "timeFormatted": w.time_formatted,
                            "durationSeconds": w.duration_seconds,
                            "totalSets": w.total_sets,
                            "totalVolumeKg": w.total_volume_kg,
                            "detailedExercises": w.detailed_exercises,
                            "completedAtIso": w.created_at.isoformat() if w.created_at else None,
                        }
                        for w in w_models
                    ]

                if p_data:
                    weights_history = json.loads(p_data.weights_json) if p_data.weights_json else {}
                    if p_data.history_json:
                        json_history = json.loads(p_data.history_json)
                        if not workout_history:
                            workout_history = json_history
                    active_session = json.loads(p_data.active_session_json) if p_data.active_session_json else None
                    exercise_notes = json.loads(p_data.exercise_notes_json) if p_data.exercise_notes_json else {}
                    if p_data.updated_at:
                        updated_at_iso = p_data.updated_at.isoformat()

                if routines is not None or len(workout_history) > 0 or p_data:
                    return {
                        "routines": routines if routines is not None else [],
                        "weightsHistory": weights_history,
                        "workoutHistory": workout_history,
                        "activeSession": active_session,
                        "exerciseNotes": exercise_notes,
                        "updatedAt": updated_at_iso,
                        "source": "supabase_primary",
                    }
            except Exception as e:
                print(f"⚠️ Lectura Supabase no disponible (Usando SQLite fallback): {e}")

        with sqlite3.connect(DB_FILE) as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT routines_json, weights_json, history_json, active_session_json, exercise_notes_json, updated_at FROM profile_data WHERE profile_id = ?",
                (profile_id,),
            )
            row = cursor.fetchone()

        if row:
            routines = json.loads(row[0]) if row[0] is not None else None
            weights_history = json.loads(row[1]) if row[1] else {}
            workout_history = json.loads(row[2]) if row[2] else []
            active_session = json.loads(row[3]) if row[3] else None
            exercise_notes = json.loads(row[4]) if row[4] else {}
            updated_at_iso = row[5]

        return {
            "routines": routines,
            "weightsHistory": weights_history,
            "workoutHistory": workout_history,
            "activeSession": active_session,
            "exerciseNotes": exercise_notes,
            "updatedAt": updated_at_iso,
            "source": "sqlite_fallback",
        }

    @staticmethod
    def sync_state(
        profile_id: str,
        payload: Any,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Synchronize profile state with strict user_id tenant isolation and log updates."""
        routines_str = json.dumps(payload.routines) if payload.routines is not None else None
        weights_str = json.dumps(payload.weightsHistory) if payload.weightsHistory is not None else None
        history_str = json.dumps(payload.workoutHistory) if payload.workoutHistory is not None else None
        active_str = json.dumps(payload.activeSession) if payload.activeSession is not None else None
        notes_str = json.dumps(payload.exerciseNotes) if getattr(payload, "exerciseNotes", None) is not None else None

        supabase_success = False

        if has_supabase and db is not None:
            try:
                from backend.models import RoutineModel, WorkoutLogModel, ProfileDataModel

                p_data = db.query(ProfileDataModel).filter(ProfileDataModel.profile_id == profile_id).first()
                if not p_data:
                    p_data = ProfileDataModel(profile_id=profile_id)
                    db.add(p_data)

                if payload.routines is not None:
                    p_data.routines_json = routines_str
                    existing_routines = db.query(RoutineModel).filter(RoutineModel.user_id == profile_id).all()
                    existing_routines_map = {_unscope_id(profile_id, er.id): er for er in existing_routines}
                    active_ids = {r.get("id") for r in payload.routines if isinstance(r, dict) and r.get("id")}

                    for raw_id, er_obj in existing_routines_map.items():
                        if raw_id not in active_ids:
                            db.delete(er_obj)

                    for r in payload.routines:
                        r_id = r.get("id") if isinstance(r, dict) else None
                        if r_id:
                            r_model = existing_routines_map.get(r_id)
                            if not r_model:
                                scoped_rid = _scope_id(profile_id, r_id)
                                r_model = (
                                    db.query(RoutineModel)
                                    .filter(RoutineModel.id == scoped_rid, RoutineModel.user_id == profile_id)
                                    .first()
                                )
                            if not r_model:
                                r_model = RoutineModel(
                                    id=_scope_id(profile_id, r_id),
                                    user_id=profile_id,
                                    name=r.get("name", "Rutina"),
                                    days_data=r.get("days", []),
                                )
                                db.add(r_model)
                            else:
                                r_model.name = r.get("name", r_model.name)
                                r_model.days_data = r.get("days", r_model.days_data)

                if payload.weightsHistory is not None:
                    p_data.weights_json = weights_str

                if getattr(payload, "exerciseNotes", None) is not None:
                    p_data.exercise_notes_json = notes_str

                if payload.workoutHistory is not None:
                    p_data.history_json = history_str
                    existing_logs = db.query(WorkoutLogModel).filter(WorkoutLogModel.user_id == profile_id).all()
                    existing_logs_map = {_unscope_id(profile_id, el.id): el for el in existing_logs}
                    active_history_ids = {w.get("id") for w in payload.workoutHistory if isinstance(w, dict) and w.get("id")}

                    for raw_id, el_obj in existing_logs_map.items():
                        if raw_id not in active_history_ids:
                            db.delete(el_obj)

                    for w in payload.workoutHistory:
                        w_id = w.get("id") if isinstance(w, dict) else None
                        if not w_id:
                            continue
                        w_model = existing_logs_map.get(w_id)
                        if not w_model:
                            scoped_wid = _scope_id(profile_id, w_id)
                            w_model = (
                                db.query(WorkoutLogModel)
                                .filter(WorkoutLogModel.id == scoped_wid, WorkoutLogModel.user_id == profile_id)
                                .first()
                            )
                        if not w_model:
                            w_model = WorkoutLogModel(
                                id=_scope_id(profile_id, w_id),
                                user_id=profile_id,
                                day_name=w.get("dayName", "Entrenamiento"),
                                date_formatted=w.get("dateFormatted", ""),
                                time_formatted=w.get("timeFormatted", ""),
                                duration_seconds=w.get("durationSeconds", 0),
                                total_sets=w.get("totalSets", 0),
                                total_volume_kg=w.get("totalVolumeKg", 0.0),
                                detailed_exercises=w.get("detailedExercises", []),
                            )
                            db.add(w_model)
                        else:
                            w_model.day_name = w.get("dayName", w_model.day_name)
                            w_model.date_formatted = w.get("dateFormatted", w_model.date_formatted)
                            w_model.time_formatted = w.get("timeFormatted", w_model.time_formatted)
                            w_model.duration_seconds = w.get("durationSeconds", w_model.duration_seconds)
                            w_model.total_sets = w.get("totalSets", w_model.total_sets)
                            w_model.total_volume_kg = w.get("totalVolumeKg", w_model.total_volume_kg)
                            w_model.detailed_exercises = w.get("detailedExercises", w_model.detailed_exercises)

                p_data.active_session_json = active_str
                p_data.updated_at = datetime.now(timezone.utc)

                db.commit()
                supabase_success = True
            except Exception as e:
                print(f"⚠️ Error sincronizando a Supabase (Respaldo SQLite activo): {e}")
                db.rollback()

        if not supabase_success:
            try:
                with sqlite3.connect(DB_FILE) as conn:
                    cursor = conn.cursor()
                    cursor.execute(
                        "SELECT routines_json, weights_json, history_json, active_session_json, exercise_notes_json FROM profile_data WHERE profile_id = ?",
                        (profile_id,),
                    )
                    existing = cursor.fetchone()
                    final_routines = routines_str if routines_str is not None else (existing[0] if existing else None)
                    final_weights = weights_str if weights_str is not None else (existing[1] if existing else None)
                    final_history = history_str if history_str is not None else (existing[2] if existing else None)
                    final_active = active_str if payload.activeSession is not None else None
                    final_notes = notes_str if notes_str is not None else (existing[4] if existing else None)

                    cursor.execute(
                        """
                        INSERT OR REPLACE INTO profile_data
                        (profile_id, routines_json, weights_json, history_json, active_session_json, exercise_notes_json, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            profile_id,
                            final_routines,
                            final_weights,
                            final_history,
                            final_active,
                            final_notes,
                            datetime.now(timezone.utc).isoformat(),
                        ),
                    )
                    conn.commit()
            except Exception as e:
                print(f"ℹ️ SQLite sync fallback error: {e}")

        return {
            "status": "synced",
            "primary_database": "supabase" if supabase_success else "sqlite_fallback",
            "profile_id": profile_id,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }

    @staticmethod
    def delete_workout_log(
        profile_id: str,
        log_id: str,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Delete a workout log entry from Supabase PostgreSQL and SQLite fallback DB."""
        if has_supabase and db is not None:
            try:
                from backend.models import WorkoutLogModel, ProfileDataModel

                scoped_id = _scope_id(profile_id, log_id)
                w_model = (
                    db.query(WorkoutLogModel)
                    .filter(
                        WorkoutLogModel.user_id == profile_id,
                        WorkoutLogModel.id.in_([log_id, scoped_id]),
                    )
                    .first()
                )
                if w_model:
                    db.delete(w_model)

                p_data = db.query(ProfileDataModel).filter(ProfileDataModel.profile_id == profile_id).first()
                if p_data and p_data.history_json:
                    history = json.loads(p_data.history_json)
                    updated_history = [h for h in history if isinstance(h, dict) and h.get("id") != log_id]
                    p_data.history_json = json.dumps(updated_history)

                db.commit()
            except Exception as e:
                print(f"⚠️ Error borrando historial de Supabase: {e}")
                db.rollback()

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT history_json FROM profile_data WHERE profile_id = ?", (profile_id,))
                row = cursor.fetchone()
                if row and row[0]:
                    history = json.loads(row[0])
                    updated_history = [h for h in history if isinstance(h, dict) and h.get("id") != log_id]
                    cursor.execute(
                        "UPDATE profile_data SET history_json = ?, updated_at = ? WHERE profile_id = ?",
                        (json.dumps(updated_history), datetime.now(timezone.utc).isoformat(), profile_id),
                    )
                    conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite delete history error: {e}")

        return {"status": "deleted", "id": log_id}

    @staticmethod
    def update_workout_log(
        profile_id: str,
        log_id: str,
        updated_record: Dict[str, Any],
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Update a workout log entry in Supabase PostgreSQL and SQLite fallback DB."""
        updated_record = dict(updated_record)
        updated_record["id"] = log_id

        if has_supabase and db is not None:
            try:
                from backend.models import WorkoutLogModel, ProfileDataModel

                scoped_id = _scope_id(profile_id, log_id)
                w_model = (
                    db.query(WorkoutLogModel)
                    .filter(
                        WorkoutLogModel.user_id == profile_id,
                        WorkoutLogModel.id.in_([log_id, scoped_id]),
                    )
                    .first()
                )
                if w_model:
                    w_model.day_name = updated_record.get("dayName", w_model.day_name)
                    w_model.date_formatted = updated_record.get("dateFormatted", w_model.date_formatted)
                    w_model.time_formatted = updated_record.get("timeFormatted", w_model.time_formatted)
                    w_model.duration_seconds = updated_record.get("durationSeconds", w_model.duration_seconds)
                    w_model.total_sets = updated_record.get("totalSets", w_model.total_sets)
                    w_model.total_volume_kg = updated_record.get("totalVolumeKg", w_model.total_volume_kg)
                    w_model.detailed_exercises = updated_record.get("detailedExercises", w_model.detailed_exercises)

                p_data = db.query(ProfileDataModel).filter(ProfileDataModel.profile_id == profile_id).first()
                if p_data and p_data.history_json:
                    history = json.loads(p_data.history_json)
                    updated_history = [
                        updated_record if (isinstance(h, dict) and h.get("id") == log_id) else h for h in history
                    ]
                    p_data.history_json = json.dumps(updated_history)

                db.commit()
            except Exception as e:
                print(f"⚠️ Error actualizando historial en Supabase: {e}")
                db.rollback()

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT history_json FROM profile_data WHERE profile_id = ?", (profile_id,))
                row = cursor.fetchone()
                if row and row[0]:
                    history = json.loads(row[0])
                    updated_history = [
                        updated_record if (isinstance(h, dict) and h.get("id") == log_id) else h for h in history
                    ]
                    cursor.execute(
                        "UPDATE profile_data SET history_json = ?, updated_at = ? WHERE profile_id = ?",
                        (json.dumps(updated_history), datetime.now(timezone.utc).isoformat(), profile_id),
                    )
                    conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite update history error: {e}")

        return {"status": "updated", "id": log_id, "record": updated_record}

    @staticmethod
    def update_user_profile(
        user_id: str,
        name: Optional[str] = None,
        avatar: Optional[str] = None,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Update user profile name and/or avatar in Supabase and SQLite fallback."""
        updated_user = {"id": user_id}

        if has_supabase and db is not None:
            try:
                from backend.models import UserModel

                user = db.query(UserModel).filter(UserModel.id == user_id).first()
                if user:
                    if name:
                        user.name = name
                    if avatar:
                        user.avatar = avatar
                    db.commit()
                    db.refresh(user)
                    updated_user = {"id": user.id, "name": user.name, "email": user.email, "avatar": user.avatar}
            except Exception as e:
                print(f"⚠️ Error actualizando perfil en Supabase: {e}")
                db.rollback()

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                if name and avatar:
                    cursor.execute("UPDATE profiles SET name = ?, avatar = ? WHERE id = ?", (name, avatar, user_id))
                    cursor.execute("UPDATE users SET name = ?, avatar = ? WHERE id = ?", (name, avatar, user_id))
                elif name:
                    cursor.execute("UPDATE profiles SET name = ? WHERE id = ?", (name, user_id))
                    cursor.execute("UPDATE users SET name = ? WHERE id = ?", (name, user_id))
                elif avatar:
                    cursor.execute("UPDATE profiles SET avatar = ? WHERE id = ?", (avatar, user_id))
                    cursor.execute("UPDATE users SET avatar = ? WHERE id = ?", (avatar, user_id))
                conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite profile update error: {e}")

        return {"status": "updated", "user": updated_user}

    @staticmethod
    def _find_user_password_hash(
        user_id: str,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Optional[str]:
        if has_supabase and db is not None:
            try:
                from backend.models import UserModel

                user = db.query(UserModel).filter(UserModel.id == user_id).first()
                if user and user.hashed_password:
                    return user.hashed_password
            except Exception as e:
                print(f"⚠️ Error buscando hash en Supabase: {e}")

        try:
            with sqlite3.connect(DB_FILE) as conn:
                row = conn.execute(
                    "SELECT hashed_password FROM users WHERE id = ?",
                    (user_id,),
                ).fetchone()
                if row and row[0]:
                    return row[0]
        except Exception as e:
            print(f"ℹ️ SQLite lookup error: {e}")

        return None

    @staticmethod
    def change_user_password(
        user_id: str,
        current_password: str,
        new_password: str,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Verify current password and update user password hash in Supabase and SQLite fallback."""
        if new_password == current_password:
            raise HTTPException(
                status_code=400,
                detail="La nueva contraseña debe ser diferente a la actual.",
            )

        stored_hash = StorageRepository._find_user_password_hash(
            user_id, db=db, has_supabase=has_supabase
        )
        if not stored_hash:
            raise HTTPException(status_code=404, detail="Usuario no encontrado.")

        if not verify_password(current_password, stored_hash):
            raise HTTPException(
                status_code=401, detail="La contraseña actual es incorrecta."
            )

        new_hash = get_password_hash(new_password)

        if has_supabase and db is not None:
            try:
                from backend.models import UserModel

                user = db.query(UserModel).filter(UserModel.id == user_id).first()
                if user:
                    user.hashed_password = new_hash
                    db.commit()
            except Exception as e:
                print(f"⚠️ Error actualizando contraseña en Supabase: {e}")
                db.rollback()
                raise HTTPException(
                    status_code=500, detail="No se pudo actualizar la contraseña en la nube."
                )

        try:
            with sqlite3.connect(DB_FILE) as conn:
                conn.execute(
                    "UPDATE users SET hashed_password = ? WHERE id = ?",
                    (new_hash, user_id),
                )
                conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite password update error: {e}")

        return {
            "status": "password_updated",
            "message": "Contraseña actualizada correctamente.",
        }

    @staticmethod
    def delete_user_account(
        user_id: str,
        current_password: str,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Dict[str, Any]:
        """Verify password and permanently delete account and all multi-tenant user data."""
        stored_hash = StorageRepository._find_user_password_hash(
            user_id, db=db, has_supabase=has_supabase
        )
        if not stored_hash:
            raise HTTPException(status_code=404, detail="Usuario no encontrado.")

        if not verify_password(current_password, stored_hash):
            raise HTTPException(
                status_code=401, detail="La contraseña actual es incorrecta."
            )

        if has_supabase and db is not None:
            try:
                from backend.models import (
                    UserModel,
                    RoutineModel,
                    WorkoutLogModel,
                    ProfileDataModel,
                    PushSubscriptionModel,
                )

                db.query(RoutineModel).filter(RoutineModel.user_id == user_id).delete(
                    synchronize_session=False
                )
                db.query(WorkoutLogModel).filter(
                    WorkoutLogModel.user_id == user_id
                ).delete(synchronize_session=False)
                db.query(ProfileDataModel).filter(
                    ProfileDataModel.profile_id == user_id
                ).delete(synchronize_session=False)
                db.query(PushSubscriptionModel).filter(
                    PushSubscriptionModel.profile_id == user_id
                ).delete(synchronize_session=False)
                db.query(UserModel).filter(UserModel.id == user_id).delete(
                    synchronize_session=False
                )
                db.commit()
            except Exception as e:
                print(f"⚠️ Error eliminando cuenta en Supabase: {e}")
                db.rollback()
                raise HTTPException(
                    status_code=500, detail="No se pudo eliminar la cuenta en la nube."
                )

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute(
                    "DELETE FROM push_subscriptions WHERE profile_id = ?", (user_id,)
                )
                cursor.execute(
                    "DELETE FROM profile_data WHERE profile_id = ?", (user_id,)
                )
                cursor.execute("DELETE FROM profiles WHERE id = ?", (user_id,))
                cursor.execute("DELETE FROM users WHERE id = ?", (user_id,))
                conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite delete account error: {e}")

        return {"status": "account_deleted", "user_id": user_id}

    @staticmethod
    def save_push_subscription(
        profile_id: str,
        payload_dict: Dict[str, Any],
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> None:
        """Persist Web Push subscription in Supabase and SQLite fallback."""
        endpoint = payload_dict.get("endpoint", "")
        keys_str = json.dumps(payload_dict.get("keys") or {})
        exp_str = str(payload_dict.get("expirationTime")) if payload_dict.get("expirationTime") is not None else None

        if has_supabase and db is not None:
            try:
                from backend.models import PushSubscriptionModel

                sub_m = db.query(PushSubscriptionModel).filter(PushSubscriptionModel.profile_id == profile_id).first()
                if not sub_m:
                    sub_m = PushSubscriptionModel(
                        profile_id=profile_id,
                        endpoint=endpoint,
                        keys_json=keys_str,
                        expiration_time=exp_str,
                    )
                    db.add(sub_m)
                else:
                    sub_m.endpoint = endpoint
                    sub_m.keys_json = keys_str
                    sub_m.expiration_time = exp_str
                db.commit()
            except Exception as e:
                print(f"⚠️ Error guardando suscripción Push en Supabase: {e}")
                db.rollback()

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute(
                    """
                    INSERT OR REPLACE INTO push_subscriptions (profile_id, endpoint, keys_json, expiration_time, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (profile_id, endpoint, keys_str, exp_str, datetime.now(timezone.utc).isoformat()),
                )
                conn.commit()
        except Exception as e:
            print(f"ℹ️ SQLite save push subscription error: {e}")

    @staticmethod
    def get_push_subscription(
        profile_id: str,
        db: Optional[Session] = None,
        has_supabase: bool = False,
    ) -> Optional[Dict[str, Any]]:
        """Retrieve persisted Web Push subscription from Supabase or SQLite fallback."""
        if has_supabase and db is not None:
            try:
                from backend.models import PushSubscriptionModel

                sub_m = db.query(PushSubscriptionModel).filter(PushSubscriptionModel.profile_id == profile_id).first()
                if sub_m:
                    return {
                        "endpoint": sub_m.endpoint,
                        "keys": json.loads(sub_m.keys_json) if sub_m.keys_json else {},
                        "expirationTime": sub_m.expiration_time,
                    }
            except Exception as e:
                print(f"⚠️ Error leyendo suscripción Push de Supabase: {e}")

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT endpoint, keys_json, expiration_time FROM push_subscriptions WHERE profile_id = ?",
                    (profile_id,),
                )
                row = cursor.fetchone()
                if row:
                    return {
                        "endpoint": row[0],
                        "keys": json.loads(row[1]) if row[1] else {},
                        "expirationTime": row[2],
                    }
        except Exception as e:
            print(f"ℹ️ SQLite get push subscription error: {e}")

        return None

    @staticmethod
    def ping_database(db: Optional[Session] = None, has_supabase: bool = False) -> Dict[str, Any]:
        """
        Executes a lightweight query (SELECT 1) on Supabase PostgreSQL or local SQLite
        to register database activity and prevent Supabase free tier inactivity auto-pause.
        """
        start_time = time.time()
        supabase_ping_ok = False
        details: Dict[str, Any] = {}

        if has_supabase and db is not None:
            try:
                res = db.execute(text("SELECT 1")).scalar()
                latency_ms = round((time.time() - start_time) * 1000, 2)
                supabase_ping_ok = res == 1
                details["supabase"] = {
                    "status": "connected" if supabase_ping_ok else "unexpected_result",
                    "latency_ms": latency_ms,
                    "target": "Supabase PostgreSQL",
                }
            except Exception as e:
                details["supabase"] = {"status": "error", "error": str(e)}

        try:
            with sqlite3.connect(DB_FILE) as conn:
                cur = conn.cursor()
                cur.execute("SELECT 1")
                cur.fetchone()
            details["sqlite"] = {"status": "connected"}
        except Exception as e:
            details["sqlite"] = {"status": "error", "error": str(e)}

        is_healthy = supabase_ping_ok or (not has_supabase and details.get("sqlite", {}).get("status") == "connected")

        return {
            "status": "online" if is_healthy else "degraded",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "keepalive_success": supabase_ping_ok or (not has_supabase),
            "primary_database": "Supabase PostgreSQL" if (has_supabase and supabase_ping_ok) else "SQLite Local Fallback",
            "details": details,
            "message": "🏓 Ping exitoso. Actividad registrada en base de datos."
            if is_healthy
            else "⚠️ Error al registrar ping en base de datos.",
        }
