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
async def test_inviter_and_invite_info_404_for_unknown_records(client):
    resp = await client.get("/invites/inviter/1/999")
    assert resp.status_code == 404

    resp = await client.get("/invites/info/1/somecode")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_stats_for_unknown_user_are_all_zero(client):
    resp = await client.get("/invites/stats/1/123456")
    assert resp.status_code == 200
    assert resp.json()["total"] == 0


@pytest.mark.asyncio
async def test_upsert_invite_create_update_and_delete(client):
    resp = await client.put(
        "/invites/5/abc123",
        json={"inviter_id": 10, "uses": 1, "max_uses": 0, "created_at": "2026-01-01T00:00:00Z", "is_vanity": False},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body == {
        "guild_id": 5, "code": "abc123", "inviter_id": 10, "uses": 1, "max_uses": 0,
        "created_at": "2026-01-01T00:00:00", "expires_at": None, "is_vanity": False,
    }

    resp = await client.get("/invites/info/5/abc123")
    assert resp.json()["uses"] == 1

    # Re-upserting (e.g. after a join bumps uses) updates in place.
    resp = await client.put("/invites/5/abc123", json={"inviter_id": 10, "uses": 2})
    assert resp.json()["uses"] == 2

    resp = await client.delete("/invites/5/abc123")
    assert resp.status_code == 204

    resp = await client.get("/invites/info/5/abc123")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_unknown_invite_is_a_no_op(client):
    resp = await client.delete("/invites/5/doesnotexist")
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_create_join_and_look_up_inviter(client):
    resp = await client.post(
        "/invites/joins",
        json={"guild_id": 6, "member_id": 100, "inviter_id": 10, "invite_code": "abc123", "join_type": "normal"},
    )
    assert resp.status_code == 201
    assert resp.json()["left_at"] is None
    assert resp.json()["fake"] is False

    resp = await client.get("/invites/inviter/6/100")
    assert resp.status_code == 200
    assert resp.json()["inviter_id"] == 10
    assert resp.json()["invite_code"] == "abc123"

    # The join counts toward the inviter's regular/active stats immediately.
    resp = await client.get("/invites/stats/6/10")
    assert resp.json() == {"guild_id": 6, "user_id": 10, "regular": 1, "left": 0, "fake": 0, "active": 1, "bonus": 0, "total": 1}


@pytest.mark.asyncio
async def test_mark_join_left_flags_fake_under_the_configured_threshold(client):
    await client.put("/guilds/7", json={"id": 7, "name": "Test"})
    # A 1-second threshold means this immediate leave is "fake"; it exercises
    # the actual datetime subtraction end-to-end, not just the formula.
    await client.patch("/guilds/7/modules/invites", json={"config": {"fake_invite_threshold_seconds": 1}})

    await client.post(
        "/invites/joins", json={"guild_id": 7, "member_id": 200, "inviter_id": 20, "invite_code": "xyz", "join_type": "normal"}
    )

    resp = await client.patch("/invites/joins/7/200/leave")
    assert resp.status_code == 200
    body = resp.json()
    assert body["left_at"] is not None
    assert body["fake"] is True

    resp = await client.get("/invites/stats/7/20")
    stats = resp.json()
    assert stats["regular"] == 1
    assert stats["fake"] == 1
    assert stats["active"] == 0
    assert stats["total"] == 0

    # No second open join record left to mark left again.
    resp = await client.patch("/invites/joins/7/200/leave")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_mark_join_left_without_fake_threshold_override_uses_default(client):
    await client.post(
        "/invites/joins", json={"guild_id": 8, "member_id": 300, "inviter_id": 30, "invite_code": "def", "join_type": "normal"}
    )
    resp = await client.patch("/invites/joins/8/300/leave")
    assert resp.status_code == 200
    # Default threshold is 1 hour; an instant leave in a test is well under it.
    assert resp.json()["fake"] is True


@pytest.mark.asyncio
async def test_personal_invite_lookup_ignores_other_users_and_deleted_invites(client):
    resp = await client.get("/invites/personal/9/40")
    assert resp.status_code == 404

    await client.put("/invites/9/mycode", json={"inviter_id": 40, "uses": 0})
    resp = await client.get("/invites/personal/9/40")
    assert resp.status_code == 200
    assert resp.json()["code"] == "mycode"

    # A different user's invite in the same guild doesn't show up.
    resp = await client.get("/invites/personal/9/999")
    assert resp.status_code == 404

    # Once deleted (e.g. regenerated), it's no longer "the" personal invite.
    await client.delete("/invites/9/mycode")
    resp = await client.get("/invites/personal/9/40")
    assert resp.status_code == 404

    # A regenerated invite becomes the new personal one.
    await client.put("/invites/9/newcode", json={"inviter_id": 40, "uses": 0})
    resp = await client.get("/invites/personal/9/40")
    assert resp.status_code == 200
    assert resp.json()["code"] == "newcode"


@pytest.mark.asyncio
async def test_list_invited_by_returns_members_most_recent_first(client):
    for member_id in [1001, 1002, 1003]:
        await client.post(
            "/invites/joins",
            json={"guild_id": 10, "member_id": member_id, "inviter_id": 50, "invite_code": "abc", "join_type": "normal"},
        )

    resp = await client.get("/invites/invited-by/10/50")
    assert resp.status_code == 200
    member_ids = [j["member_id"] for j in resp.json()]
    assert member_ids == [1003, 1002, 1001]

    # Doesn't include joins credited to a different inviter.
    await client.post(
        "/invites/joins", json={"guild_id": 10, "member_id": 2000, "inviter_id": 999, "invite_code": "xyz", "join_type": "normal"}
    )
    resp = await client.get("/invites/invited-by/10/50")
    assert len(resp.json()) == 3

    resp = await client.get("/invites/invited-by/10/50?limit=2")
    assert len(resp.json()) == 2


@pytest.mark.asyncio
async def test_upsert_invite_handles_concurrent_first_insert_race(client):
    # Simulates hydrateGuildInvites and handleInviteCreate both racing to
    # upsert the same brand-new code at once — this used to 500 with a
    # UNIQUE constraint violation on the second insert.
    import asyncio

    results = await asyncio.gather(
        client.put("/invites/11/racecode", json={"inviter_id": 60, "uses": 0}),
        client.put("/invites/11/racecode", json={"inviter_id": 60, "uses": 0}),
    )
    assert all(r.status_code == 200 for r in results)

    resp = await client.get("/invites/info/11/racecode")
    assert resp.status_code == 200
    assert resp.json()["code"] == "racecode"
