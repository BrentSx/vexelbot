import pytest


@pytest.mark.asyncio
async def test_create_case_assigns_sequential_case_numbers(client):
    resp1 = await client.post(
        "/moderation/cases",
        json={"guild_id": 1, "user_id": 10, "moderator_id": 99, "action": "warn", "reason": "spam"},
    )
    assert resp1.status_code == 201
    assert resp1.json()["case_number"] == 1

    resp2 = await client.post(
        "/moderation/cases",
        json={"guild_id": 1, "user_id": 11, "moderator_id": 99, "action": "ban", "reason": "scam links"},
    )
    assert resp2.json()["case_number"] == 2

    # Case numbers are per-guild, independent from other guilds.
    resp3 = await client.post(
        "/moderation/cases",
        json={"guild_id": 2, "user_id": 10, "moderator_id": 99, "action": "kick"},
    )
    assert resp3.json()["case_number"] == 1


@pytest.mark.asyncio
async def test_list_and_get_case(client):
    await client.post(
        "/moderation/cases",
        json={"guild_id": 5, "user_id": 10, "moderator_id": 99, "action": "timeout", "duration_seconds": 600},
    )

    resp = await client.get("/moderation/cases/5")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = await client.get("/moderation/cases/5/1")
    assert resp.status_code == 200
    assert resp.json()["action"] == "timeout"

    resp = await client.get("/moderation/cases/5/999")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_case_rejects_invalid_action(client):
    resp = await client.post(
        "/moderation/cases",
        json={"guild_id": 1, "user_id": 10, "moderator_id": 99, "action": "not-a-real-action"},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["message"] == "Validation failed"


@pytest.mark.asyncio
async def test_list_cases_filters_by_action_and_paginates(client):
    for action in ["warn", "ban", "warn", "kick"]:
        await client.post(
            "/moderation/cases", json={"guild_id": 7, "user_id": 10, "moderator_id": 99, "action": action}
        )

    resp = await client.get("/moderation/cases/7?action=warn")
    assert resp.status_code == 200
    assert len(resp.json()) == 2
    assert all(c["action"] == "warn" for c in resp.json())

    resp = await client.get("/moderation/cases/7?limit=2&offset=0")
    first_page = resp.json()
    assert len(first_page) == 2

    resp = await client.get("/moderation/cases/7?limit=2&offset=2")
    second_page = resp.json()
    assert len(second_page) == 2
    assert {c["id"] for c in first_page}.isdisjoint({c["id"] for c in second_page})


@pytest.mark.asyncio
async def test_clear_warnings_marks_warn_cases_inactive_but_keeps_them(client):
    for action in ["warn", "warn", "ban"]:
        await client.post(
            "/moderation/cases", json={"guild_id": 8, "user_id": 10, "moderator_id": 99, "action": action}
        )

    resp = await client.delete("/moderation/cases/8/warnings/10")
    assert resp.status_code == 200
    assert resp.json() == {"cleared": 2}

    # Clearing again finds nothing left to clear.
    resp = await client.delete("/moderation/cases/8/warnings/10")
    assert resp.json() == {"cleared": 0}

    cases = (await client.get("/moderation/cases/8")).json()
    assert len(cases) == 3  # nothing was deleted
    warn_cases = [c for c in cases if c["action"] == "warn"]
    assert all(c["active"] is False for c in warn_cases)
    ban_case = next(c for c in cases if c["action"] == "ban")
    assert ban_case["active"] is True


@pytest.mark.asyncio
async def test_get_missing_case_returns_consistent_error_shape(client):
    resp = await client.get("/moderation/cases/99/1")
    assert resp.status_code == 404
    assert resp.json() == {"error": {"message": "Case not found"}}
