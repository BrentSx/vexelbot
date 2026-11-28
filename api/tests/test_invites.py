import pytest


@pytest.mark.asyncio
async def test_bonus_only_stats(client):
    resp = await client.post(
        "/invites/bonus", json={"guild_id": 1, "user_id": 10, "amount": 5, "created_by": 99}
    )
    assert resp.status_code == 201
    assert resp.json()["amount"] == 5

    resp = await client.get("/invites/stats/1/10")
    assert resp.status_code == 200
    body = resp.json()
    assert body == {"guild_id": 1, "user_id": 10, "regular": 0, "left": 0, "fake": 0, "active": 0, "bonus": 5, "total": 5}


@pytest.mark.asyncio
async def test_negative_bonus_removes_invites(client):
    await client.post("/invites/bonus", json={"guild_id": 2, "user_id": 20, "amount": 10, "created_by": 99})
    await client.post("/invites/bonus", json={"guild_id": 2, "user_id": 20, "amount": -4, "created_by": 99})

    resp = await client.get("/invites/stats/2/20")
    assert resp.json()["bonus"] == 6
    assert resp.json()["total"] == 6


@pytest.mark.asyncio
async def test_reset_zeroes_out_prior_bonuses(client):
    await client.post("/invites/bonus", json={"guild_id": 3, "user_id": 30, "amount": 7, "created_by": 99})

    resp = await client.get("/invites/stats/3/30")
    assert resp.json()["total"] == 7

    resp = await client.post("/invites/reset", json={"guild_id": 3, "user_id": 30, "reset_by": 99})
    assert resp.status_code == 200

    resp = await client.get("/invites/stats/3/30")
    assert resp.json()["total"] == 0

    # A new bonus after the reset counts again.
    await client.post("/invites/bonus", json={"guild_id": 3, "user_id": 30, "amount": 2, "created_by": 99})
    resp = await client.get("/invites/stats/3/30")
    assert resp.json()["total"] == 2


@pytest.mark.asyncio
async def test_leaderboard_sorts_by_total_descending(client):
    await client.post("/invites/bonus", json={"guild_id": 4, "user_id": 1, "amount": 3, "created_by": 99})
    await client.post("/invites/bonus", json={"guild_id": 4, "user_id": 2, "amount": 9, "created_by": 99})
    await client.post("/invites/bonus", json={"guild_id": 4, "user_id": 3, "amount": 6, "created_by": 99})

    resp = await client.get("/invites/leaderboard/4")
    assert resp.status_code == 200
    totals = [entry["total"] for entry in resp.json()]
    assert totals == sorted(totals, reverse=True)
    assert [entry["user_id"] for entry in resp.json()] == [2, 3, 1]


@pytest.mark.asyncio
async def test_inviter_and_invite_info_404_when_unpopulated(client):
    # Vexel doesn't expose invite data yet, so these are always empty today.
    resp = await client.get("/invites/inviter/1/999")
    assert resp.status_code == 404

    resp = await client.get("/invites/info/1/somecode")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_stats_for_unknown_user_are_all_zero(client):
    resp = await client.get("/invites/stats/1/123456")
    assert resp.status_code == 200
    assert resp.json()["total"] == 0
