import sqlite3
import pytest
from fastapi.testclient import TestClient
from app_server import app
import backend.repository as repo_module
from backend.repository import StorageRepository
from backend.rate_limit import login_rate_limiter, register_rate_limiter

client = TestClient(app)


def register_and_auth(name: str, email: str, password: str = "StrongPassword123"):
    reg_res = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "email": email,
            "password": password,
            "avatar": "🏋️‍♂️",
        },
    )
    assert reg_res.status_code == 200
    data = reg_res.json()
    return data["user"]["id"], {"Authorization": f"Bearer {data['token']}"}


def test_health_endpoint():
    response = client.get("/api/health")
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "online"
    assert "KORVUS API" in json_data["app"]


def test_health_endpoint_with_check_db():
    response = client.get("/api/health?check_db=true")
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "online"
    assert "database_ping" in json_data
    assert json_data["database_ping"]["status"] == "online"


def test_ping_keepalive_endpoint():
    response = client.get("/api/ping")
    assert response.status_code == 200
    json_data = response.json()
    assert json_data["status"] == "online"
    assert "details" in json_data
    assert json_data["keepalive_success"] is True


def test_unauthenticated_access_rejected():
    assert client.get("/api/state/prof_someone").status_code == 401
    assert client.post("/api/sync/prof_someone", json={"routines": []}).status_code == 401
    assert client.put(
        "/api/history/prof_someone/work_1",
        json={
            "dayName": "Test",
            "dateFormatted": "hoy",
            "timeFormatted": "10:00",
            "durationSeconds": 600,
            "totalSets": 1,
            "totalVolumeKg": 100,
            "detailedExercises": [],
        },
    ).status_code == 401
    assert client.delete("/api/history/prof_someone/work_1").status_code == 401
    assert client.post(
        "/api/exercises",
        json={"name": "Fake", "category": "Pierna"},
    ).status_code == 401
    assert client.post(
        "/api/push/subscribe/prof_someone",
        json={"endpoint": "https://example.com"},
    ).status_code == 401
    assert client.post(
        "/api/push/schedule-rest/prof_someone",
        json={"seconds": 60},
    ).status_code == 401
    assert client.delete("/api/push/schedule-rest/prof_someone").status_code == 401


def test_sync_state_and_exercise_notes_persistence():
    user_id, headers = register_and_auth("Erick", "erick.sync@example.com")
    payload = {
        "routines": [{"id": "r1", "name": "Rutina Test", "days": []}],
        "weightsHistory": {"p1": {"weight": 50, "reps": 12}},
        "exerciseNotes": {"p1": "Asiento posición 4"},
        "workoutHistory": [
            {
                "id": "work_1001",
                "dayName": "Día 1: Pierna",
                "dateFormatted": "vie, 16 oct",
                "timeFormatted": "18:00",
                "durationSeconds": 2400,
                "totalSets": 4,
                "totalVolumeKg": 2000,
                "detailedExercises": [],
            }
        ],
        "activeSession": None,
    }
    response = client.post(f"/api/sync/{user_id}", json=payload, headers=headers)
    assert response.status_code == 200
    assert response.json()["status"] == "synced"

    state_res = client.get(f"/api/state/{user_id}", headers=headers)
    assert state_res.status_code == 200
    state_data = state_res.json()
    assert len(state_data["routines"]) == 1
    assert state_data["routines"][0]["name"] == "Rutina Test"
    assert len(state_data["workoutHistory"]) == 1
    assert state_data["exerciseNotes"]["p1"] == "Asiento posición 4"


def test_auth_register_login_and_idor_protection():
    user_id, headers = register_and_auth("Atleta Test", "atleta@example.com")

    # Duplicate email registration should return 400
    dup_res = client.post(
        "/api/auth/register",
        json={
            "name": "Atleta Test",
            "email": "atleta@example.com",
            "password": "StrongPassword123",
            "avatar": "🏋️‍♂️",
        },
    )
    assert dup_res.status_code == 400

    # Login with valid credentials
    login_res = client.post(
        "/api/auth/login",
        json={"email": "atleta@example.com", "password": "StrongPassword123"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["id"] == user_id

    # Login with wrong password should return 401
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "atleta@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Authorized sync for own profile succeeds
    own_sync = client.post(
        f"/api/sync/{user_id}",
        json={"routines": [{"id": "r_own", "name": "Mi Rutina", "days": []}]},
        headers=headers,
    )
    assert own_sync.status_code == 200

    # IDOR attempt returns 403
    idor_sync = client.post(
        "/api/sync/prof_victim_user",
        json={"routines": []},
        headers=headers,
    )
    assert idor_sync.status_code == 403

    # Invalid JWT token is rejected with 401
    invalid_token_res = client.get(
        f"/api/state/{user_id}",
        headers={"Authorization": "Bearer invalid.jwt.token"},
    )
    assert invalid_token_res.status_code == 401


def test_cross_tenant_sync_isolation():
    user_a, headers_a = register_and_auth("Usuario A", "usera@example.com")
    user_b, headers_b = register_and_auth("Usuario B", "userb@example.com")

    client.post(
        f"/api/sync/{user_a}",
        json={
            "routines": [{"id": "r_shared", "name": "Rutina A", "days": []}],
            "workoutHistory": [
                {
                    "id": "work_shared",
                    "dayName": "Día A",
                    "dateFormatted": "lun",
                    "timeFormatted": "08:00",
                    "durationSeconds": 1000,
                    "totalSets": 3,
                    "totalVolumeKg": 500,
                    "detailedExercises": [],
                }
            ],
        },
        headers=headers_a,
    )

    client.post(
        f"/api/sync/{user_b}",
        json={
            "routines": [{"id": "r_shared", "name": "Rutina B", "days": []}],
            "workoutHistory": [
                {
                    "id": "work_shared",
                    "dayName": "Día B",
                    "dateFormatted": "mar",
                    "timeFormatted": "19:00",
                    "durationSeconds": 1500,
                    "totalSets": 5,
                    "totalVolumeKg": 900,
                    "detailedExercises": [],
                }
            ],
        },
        headers=headers_b,
    )

    state_a = client.get(f"/api/state/{user_a}", headers=headers_a).json()
    state_b = client.get(f"/api/state/{user_b}", headers=headers_b).json()

    assert state_a["routines"][0]["name"] == "Rutina A"
    assert state_b["routines"][0]["name"] == "Rutina B"
    assert state_a["workoutHistory"][0]["dayName"] == "Día A"
    assert state_b["workoutHistory"][0]["dayName"] == "Día B"


def test_exercises_catalog_mappings_and_custom_exercise_protection():
    get_res = client.get("/api/exercises")
    assert get_res.status_code == 200
    catalog = get_res.json()
    assert len(catalog) >= 70

    by_id = {ex["id"]: ex for ex in catalog}
    assert by_id["p15"]["guideSlug"] == "wall-sit"
    assert by_id["p7"]["guideSlug"] == "deadlift"
    assert by_id["p8"]["guideSlug"] == "hip-abduction-machine"
    assert by_id["p9"]["guideSlug"] == "hip-adduction-machine"
    assert by_id["p12"]["guideSlug"] == "cable-kickback"
    assert by_id["p14"]["guideSlug"] == "barbell-glute-bridge"
    assert by_id["p16"]["guideSlug"] == "romanian-deadlift"
    assert by_id["p17"]["guideSlug"] == "machine-glute-kickback"

    _, headers = register_and_auth("Coach", "coach@example.com")

    # Attempting to overwrite official seed exercise is forbidden (403)
    overwrite_res = client.post(
        "/api/exercises",
        json={"id": "p1", "name": "Hacked", "category": "Pierna"},
        headers=headers,
    )
    assert overwrite_res.status_code == 403

    # Attempting SVG data URL is rejected (422)
    svg_res = client.post(
        "/api/exercises",
        json={
            "name": "XSS Test",
            "category": "Pierna",
            "imageUrl": "data:image/svg+xml;base64,PHN2Zz4=",
        },
        headers=headers,
    )
    assert svg_res.status_code == 422

    # Valid custom exercise succeeds
    create_res = client.post(
        "/api/exercises",
        json={
            "name": "Hip Thrust con Barra",
            "category": "Pierna",
            "equipment": "Barra",
            "defaultSets": 4,
            "defaultReps": 10,
            "unit": "reps",
            "imageUrl": "data:image/png;base64,iVBORw0KGgo=",
        },
        headers=headers,
    )
    assert create_res.status_code == 200
    new_ex = create_res.json()
    assert new_ex["name"] == "Hip Thrust con Barra"
    assert new_ex["defaultSets"] == 4
    assert new_ex["imageUrl"] == "data:image/png;base64,iVBORw0KGgo="


def test_history_update_and_delete_endpoints():
    profile_id, headers = register_and_auth("Hist Tester", "hist@example.com")
    log_id = "work_999"
    client.post(
        f"/api/sync/{profile_id}",
        json={
            "workoutHistory": [
                {
                    "id": log_id,
                    "dayName": "Día Espalda",
                    "dateFormatted": "lun, 12 oct",
                    "timeFormatted": "10:00",
                    "durationSeconds": 1800,
                    "totalSets": 3,
                    "totalVolumeKg": 1200,
                    "detailedExercises": [],
                }
            ]
        },
        headers=headers,
    )

    # Update workout log
    upd_res = client.put(
        f"/api/history/{profile_id}/{log_id}",
        json={
            "id": log_id,
            "dayName": "Día Espalda Pesado",
            "dateFormatted": "lun, 12 oct",
            "timeFormatted": "10:00",
            "durationSeconds": 2100,
            "totalSets": 5,
            "totalVolumeKg": 2500,
            "detailedExercises": [],
        },
        headers=headers,
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["status"] == "updated"

    # Delete workout log
    del_res = client.delete(f"/api/history/{profile_id}/{log_id}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "deleted"


def test_web_push_rest_timer_endpoints():
    profile_id, headers = register_and_auth("Push Tester", "push@example.com")

    vapid_res = client.get("/api/push/vapid-public-key")
    assert vapid_res.status_code == 200
    vapid_data = vapid_res.json()
    assert vapid_data["serviceWorkerPushSupported"] is True
    assert "vapidPublicKey" in vapid_data

    sub_res = client.post(
        f"/api/push/subscribe/{profile_id}",
        json={
            "endpoint": "https://fcm.googleapis.com/fcm/send/example-token",
            "keys": {"p256dh": "test_p256dh_key", "auth": "test_auth_key"},
        },
        headers=headers,
    )
    assert sub_res.status_code == 200
    assert sub_res.json()["status"] == "subscribed"

    sched_res = client.post(
        f"/api/push/schedule-rest/{profile_id}",
        json={"seconds": 60, "exerciseName": "Sentadilla Libre"},
        headers=headers,
    )
    assert sched_res.status_code == 200
    sched_data = sched_res.json()
    assert sched_data["status"] == "scheduled"
    assert sched_data["seconds"] == 60
    assert sched_data["exerciseName"] == "Sentadilla Libre"

    cancel_res = client.delete(f"/api/push/schedule-rest/{profile_id}", headers=headers)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"


def test_init_sqlite_db_repairs_legacy_seed_rows_and_preserves_custom():
    # Simulate legacy rows in the active SQLite database (default_sets=1, ab1=390)
    # alongside a custom user exercise and a manually customized official exercise.
    with sqlite3.connect(repo_module.DB_FILE) as conn:
        cur = conn.cursor()
        cur.execute(
            "UPDATE exercises SET default_sets = 1, default_reps = 10 WHERE id = 'p1'"
        )
        cur.execute(
            "UPDATE exercises SET default_sets = 3, default_reps = 390, unit = 'reps' WHERE id = 'ab1'"
        )
        cur.execute(
            "UPDATE exercises SET default_sets = 5, default_reps = 6 WHERE id = 'p6'"
        )
        cur.execute(
            """
            INSERT OR REPLACE INTO exercises (id, name, category, equipment, default_sets, default_reps, unit, image_url)
            VALUES ('ex_custom_99', 'Mi Ejercicio Custom', 'Pierna', 'Libre', 1, 8, 'reps', NULL)
            """
        )
        conn.commit()

    StorageRepository.init_sqlite_db()

    with sqlite3.connect(repo_module.DB_FILE) as conn:
        cur = conn.cursor()
        p1 = cur.execute(
            "SELECT default_sets, default_reps FROM exercises WHERE id = 'p1'"
        ).fetchone()
        ab1 = cur.execute(
            "SELECT default_sets, default_reps, unit FROM exercises WHERE id = 'ab1'"
        ).fetchone()
        p6 = cur.execute(
            "SELECT default_sets, default_reps FROM exercises WHERE id = 'p6'"
        ).fetchone()
        custom = cur.execute(
            "SELECT default_sets, default_reps FROM exercises WHERE id = 'ex_custom_99'"
        ).fetchone()

    assert p1[0] > 1  # Legacy default_sets=1 repaired from seed
    assert ab1 == (3, 45, "seg")  # Legacy ab1 default_reps=390 repaired
    assert p6 == (5, 6)  # User-customized official row (default_sets != 1) untouched
    assert custom == (1, 8)  # Custom ex_* row completely untouched even with default_sets=1


def test_login_rate_limiting_returns_429_with_retry_after():
    for idx in range(login_rate_limiter.max_requests):
        res = client.post(
            "/api/auth/login",
            json={"email": f"nobody{idx}@example.com", "password": "wrongpassword"},
        )
        assert res.status_code == 401

    blocked = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "wrongpassword"},
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
    assert int(blocked.headers["Retry-After"]) >= 1


def test_register_rate_limiting_returns_429():
    for idx in range(register_rate_limiter.max_requests):
        res = client.post(
            "/api/auth/register",
            json={
                "name": f"Spammer {idx}",
                "email": f"spam{idx}@example.com",
                "password": "StrongPassword123",
                "avatar": "🔥",
            },
        )
        assert res.status_code == 200

    blocked = client.post(
        "/api/auth/register",
        json={
            "name": "Spammer Blocked",
            "email": "spamblocked@example.com",
            "password": "StrongPassword123",
            "avatar": "🔥",
        },
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1


def test_change_password_and_relogin_flow():
    user_id, headers = register_and_auth("PW User", "pwuser@example.com", "OldPass123")
    _, other_headers = register_and_auth("Other User", "otherpw@example.com", "OtherPass123")

    # Wrong current password -> 401
    wrong_cur = client.put(
        f"/api/user/password/{user_id}",
        json={"currentPassword": "WrongPassword", "newPassword": "NewPass456"},
        headers=headers,
    )
    assert wrong_cur.status_code == 401

    # Same password -> 400
    same_pw = client.put(
        f"/api/user/password/{user_id}",
        json={"currentPassword": "OldPass123", "newPassword": "OldPass123"},
        headers=headers,
    )
    assert same_pw.status_code == 400

    # IDOR attempt -> 403
    idor = client.put(
        f"/api/user/password/{user_id}",
        json={"currentPassword": "OldPass123", "newPassword": "NewPass456"},
        headers=other_headers,
    )
    assert idor.status_code == 403

    # Valid update -> 200
    ok_res = client.put(
        f"/api/user/password/{user_id}",
        json={"currentPassword": "OldPass123", "newPassword": "NewPass456"},
        headers=headers,
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["status"] == "password_updated"

    # Old password fails, new password succeeds
    old_login = client.post(
        "/api/auth/login",
        json={"email": "pwuser@example.com", "password": "OldPass123"},
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/auth/login",
        json={"email": "pwuser@example.com", "password": "NewPass456"},
    )
    assert new_login.status_code == 200
    assert new_login.json()["user"]["id"] == user_id


def test_delete_account_removes_all_user_data():
    user_id, headers = register_and_auth("Del User", "deluser@example.com", "DeletePass123")
    _, other_headers = register_and_auth("Intruder", "intruder@example.com", "IntruderPass123")

    # Seed user data
    client.post(
        f"/api/sync/{user_id}",
        json={
            "routines": [{"id": "r_del", "name": "Rutina Borrar", "days": []}],
            "workoutHistory": [
                {
                    "id": "work_del_1",
                    "dayName": "Día Borrar",
                    "dateFormatted": "vie",
                    "timeFormatted": "12:00",
                    "durationSeconds": 900,
                    "totalSets": 3,
                    "totalVolumeKg": 450,
                    "detailedExercises": [],
                }
            ],
        },
        headers=headers,
    )

    # Wrong password -> 401
    wrong_pw = client.request(
        "DELETE",
        f"/api/user/account/{user_id}",
        json={"currentPassword": "WrongPassword"},
        headers=headers,
    )
    assert wrong_pw.status_code == 401

    # IDOR attempt -> 403
    idor = client.request(
        "DELETE",
        f"/api/user/account/{user_id}",
        json={"currentPassword": "DeletePass123"},
        headers=other_headers,
    )
    assert idor.status_code == 403

    # Valid deletion -> 200
    del_res = client.request(
        "DELETE",
        f"/api/user/account/{user_id}",
        json={"currentPassword": "DeletePass123"},
        headers=headers,
    )
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "account_deleted"

    # Login now fails
    login_after = client.post(
        "/api/auth/login",
        json={"email": "deluser@example.com", "password": "DeletePass123"},
    )
    assert login_after.status_code == 401

    # Re-registering same email starts clean
    new_id, new_headers = register_and_auth("Del User Recreated", "deluser@example.com", "FreshPass123")
    fresh_state = client.get(f"/api/state/{new_id}", headers=new_headers).json()
    assert fresh_state["routines"] in (None, [])
    assert fresh_state["workoutHistory"] == []


def test_run_schema_migrations_adds_missing_exercise_notes_column(tmp_path):
    from sqlalchemy import create_engine, inspect, text
    from backend.database import run_schema_migrations

    legacy_db = tmp_path / "legacy_v2.db"
    legacy_engine = create_engine(
        f"sqlite:///{legacy_db}",
        connect_args={"check_same_thread": False},
    )
    try:
        with legacy_engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE TABLE profile_data (
                        profile_id VARCHAR PRIMARY KEY,
                        routines_json TEXT,
                        weights_json TEXT,
                        history_json TEXT,
                        active_session_json TEXT
                    )
                    """
                )
            )

        # Run twice to confirm idempotency
        run_schema_migrations(legacy_engine)
        run_schema_migrations(legacy_engine)

        migrated_cols = {c["name"] for c in inspect(legacy_engine).get_columns("profile_data")}
        assert "exercise_notes_json" in migrated_cols
        assert "updated_at" in migrated_cols
    finally:
        legacy_engine.dispose()
