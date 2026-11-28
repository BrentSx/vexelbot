from datetime import datetime, timedelta, timezone

import pytest


def _iso(dt: datetime) -> str:
    return dt.isoformat()


@pytest.mark.asyncio
async def test_create_giveaway_rejects_a_second_active_one(client):
    ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    resp = await client.post(
        "/giveaways", json={"guild_id": 1, "prize": "Discord Nitro", "ends_at": ends_at, "created_by": 99}
    )
    assert resp.status_code == 201
    assert resp.json()["status"] == "active"

    resp = await client.post(
        "/giveaways", json={"guild_id": 1, "prize": "Something else", "ends_at": ends_at, "created_by": 99}
    )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_get_active_giveaway(client):
    assert (await client.get("/giveaways/active/2")).status_code == 404

    ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    await client.post("/giveaways", json={"guild_id": 2, "prize": "Prize", "ends_at": ends_at, "created_by": 99})

    resp = await client.get("/giveaways/active/2")
    assert resp.status_code == 200
    assert resp.json()["prize"] == "Prize"


@pytest.mark.asyncio
async def test_leaderboard_only_counts_real_active_joins_in_the_window_not_bonus(client):
    started = datetime.now(timezone.utc)
    ends_at = _iso(started + timedelta(days=7))
    resp = await client.post("/giveaways", json={"guild_id": 3, "prize": "Prize", "ends_at": ends_at, "created_by": 99})
    giveaway_id = resp.json()["id"]

    # Real joins during the window: user 10 gets 2, user 20 gets 1.
    for member_id, inviter_id in [(1001, 10), (1002, 10), (1003, 20)]:
        await client.post(
            "/invites/joins",
            json={"guild_id": 3, "member_id": member_id, "inviter_id": inviter_id, "invite_code": "x", "join_type": "normal"},
        )
    # A fake join (quick leave) shouldn't count.
    await client.post(
        "/invites/joins", json={"guild_id": 3, "member_id": 1004, "inviter_id": 20, "invite_code": "x", "join_type": "normal"}
    )
    await client.patch("/invites/joins/3/1004/leave")

    # Bonus invites must never count toward a giveaway (can't be gamed with /invite-add).
    await client.post("/invites/bonus", json={"guild_id": 3, "user_id": 10, "amount": 100, "created_by": 99})

    resp = await client.get(f"/giveaways/{giveaway_id}/leaderboard")
    assert resp.status_code == 200
    entries = resp.json()
    assert entries == [{"user_id": 10, "invite_count": 2}, {"user_id": 20, "invite_count": 1}]


@pytest.mark.asyncio
async def test_leaderboard_excludes_joins_outside_the_time_window(client):
    started = datetime.now(timezone.utc)
    ends_at = _iso(started + timedelta(days=7))
    resp = await client.post("/giveaways", json={"guild_id": 4, "prize": "Prize", "ends_at": ends_at, "created_by": 99})
    giveaway_id = resp.json()["id"]

    # A join from before the giveaway started shouldn't count.
    await client.post(
        "/invites/joins",
        json={"guild_id": 4, "member_id": 2001, "inviter_id": 10, "invite_code": "old", "join_type": "normal"},
    )
    resp = await client.get(f"/giveaways/{giveaway_id}/leaderboard")
    # The join above was created with joined_at defaulting to "now" server-side,
    # which is inside the window too (started a moment before this request) —
    # so it DOES count; this test instead checks a join clearly after ends_at
    # (simulated by ending the giveaway immediately and checking a later join).
    await client.post(f"/giveaways/{giveaway_id}/end")

    await client.post(
        "/invites/joins",
        json={"guild_id": 4, "member_id": 2002, "inviter_id": 10, "invite_code": "late", "join_type": "normal"},
    )
    resp = await client.get(f"/giveaways/{giveaway_id}/leaderboard")
    assert resp.json() == [{"user_id": 10, "invite_count": 1}]  # only the pre-end join


@pytest.mark.asyncio
async def test_end_giveaway_picks_the_top_inviter_as_winner(client):
    ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    resp = await client.post("/giveaways", json={"guild_id": 5, "prize": "Prize", "ends_at": ends_at, "created_by": 99})
    giveaway_id = resp.json()["id"]

    for member_id, inviter_id in [(3001, 11), (3002, 12), (3003, 12)]:
        await client.post(
            "/invites/joins",
            json={"guild_id": 5, "member_id": member_id, "inviter_id": inviter_id, "invite_code": "x", "join_type": "normal"},
        )

    resp = await client.post(f"/giveaways/{giveaway_id}/end")
    assert resp.status_code == 200
    body = resp.json()
    assert body["giveaway"]["status"] == "ended"
    assert body["giveaway"]["winner_id"] == 12
    assert body["giveaway"]["winner_invite_count"] == 2
    assert body["leaderboard"][0] == {"user_id": 12, "invite_count": 2}

    # A new giveaway can now start since the old one is no longer active.
    resp = await client.post("/giveaways", json={"guild_id": 5, "prize": "New prize", "ends_at": ends_at, "created_by": 99})
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_end_giveaway_with_no_entries_has_no_winner(client):
    ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    resp = await client.post("/giveaways", json={"guild_id": 6, "prize": "Prize", "ends_at": ends_at, "created_by": 99})
    giveaway_id = resp.json()["id"]

    resp = await client.post(f"/giveaways/{giveaway_id}/end")
    assert resp.json()["giveaway"]["winner_id"] is None
    assert resp.json()["leaderboard"] == []


@pytest.mark.asyncio
async def test_ending_twice_is_idempotent(client):
    ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    resp = await client.post("/giveaways", json={"guild_id": 7, "prize": "Prize", "ends_at": ends_at, "created_by": 99})
    giveaway_id = resp.json()["id"]

    first = await client.post(f"/giveaways/{giveaway_id}/end")
    second = await client.post(f"/giveaways/{giveaway_id}/end")
    assert first.json()["giveaway"]["ended_at"] == second.json()["giveaway"]["ended_at"]


@pytest.mark.asyncio
async def test_cancel_giveaway_sets_no_winner_and_frees_up_a_new_one(client):
    ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    resp = await client.post("/giveaways", json={"guild_id": 8, "prize": "Prize", "ends_at": ends_at, "created_by": 99})
    giveaway_id = resp.json()["id"]

    resp = await client.post(f"/giveaways/{giveaway_id}/cancel")
    assert resp.status_code == 200
    assert resp.json()["status"] == "cancelled"
    assert resp.json()["winner_id"] is None

    resp = await client.post("/giveaways", json={"guild_id": 8, "prize": "Prize 2", "ends_at": ends_at, "created_by": 99})
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_expiring_endpoint_only_returns_giveaways_past_their_end_time(client):
    future_ends_at = _iso(datetime.now(timezone.utc) + timedelta(days=7))
    await client.post("/giveaways", json={"guild_id": 9, "prize": "Not yet", "ends_at": future_ends_at, "created_by": 99})
    assert (await client.get("/giveaways/expiring/9")).json() is None

    past_ends_at = _iso(datetime.now(timezone.utc) - timedelta(minutes=1))
    resp = await client.post("/giveaways", json={"guild_id": 10, "prize": "Expired", "ends_at": past_ends_at, "created_by": 99})
    assert resp.status_code == 201
    assert (await client.get("/giveaways/expiring/10")).status_code == 200


@pytest.mark.asyncio
async def test_expiring_endpoint_detects_a_past_due_giveaway(client):
    past_ends_at = _iso(datetime.now(timezone.utc) - timedelta(minutes=1))
    resp = await client.post("/giveaways", json={"guild_id": 11, "prize": "Expired", "ends_at": past_ends_at, "created_by": 99})
    assert resp.status_code == 201

    resp = await client.get("/giveaways/expiring/11")
    assert resp.status_code == 200
    assert resp.json()["prize"] == "Expired"
