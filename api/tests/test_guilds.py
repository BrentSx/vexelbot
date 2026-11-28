import pytest


@pytest.mark.asyncio
async def test_upsert_and_get_guild(client):
    resp = await client.put("/guilds/123", json={"id": 123, "name": "Test Server"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Test Server"

    resp = await client.get("/guilds/123")
    assert resp.status_code == 200
    assert resp.json()["id"] == 123

    # Re-upserting updates the name instead of erroring.
    resp = await client.put("/guilds/123", json={"id": 123, "name": "Renamed Server"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Renamed Server"


@pytest.mark.asyncio
async def test_guild_not_found(client):
    resp = await client.get("/guilds/999")
    assert resp.status_code == 404
    assert resp.json() == {"error": {"message": "Guild not found"}}


@pytest.mark.asyncio
async def test_patch_settings_merges_shallow_and_requires_existing_guild(client):
    resp = await client.patch("/guilds/555/settings", json={"settings": {"staff_roles": {"admin": ["1"]}}})
    assert resp.status_code == 404  # guild 555 was never registered

    await client.put("/guilds/555", json={"id": 555, "name": "Config Server"})

    resp = await client.patch("/guilds/555/settings", json={"settings": {"staff_roles": {"admin": ["1"]}}})
    assert resp.status_code == 200
    assert resp.json()["settings"] == {"staff_roles": {"admin": ["1"]}}

    # A second patch merges at the top level instead of overwriting unrelated keys.
    resp = await client.patch("/guilds/555/settings", json={"settings": {"welcome": {"channel_id": "9"}}})
    assert resp.json()["settings"] == {"staff_roles": {"admin": ["1"]}, "welcome": {"channel_id": "9"}}


@pytest.mark.asyncio
async def test_module_settings_default_disabled(client):
    resp = await client.get("/guilds/123/modules/moderation")
    assert resp.status_code == 200
    assert resp.json() == {"guild_id": 123, "module": "moderation", "enabled": False, "config": {}}


@pytest.mark.asyncio
async def test_module_settings_update_and_persist(client):
    resp = await client.patch(
        "/guilds/123/modules/moderation", json={"enabled": True, "config": {"log_channel_id": 555}}
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["enabled"] is True
    assert body["config"] == {"log_channel_id": 555}

    resp = await client.get("/guilds/123/modules/moderation")
    assert resp.json()["enabled"] is True


@pytest.mark.asyncio
async def test_module_config_merges_shallow_instead_of_replacing(client):
    await client.patch("/guilds/321/modules/invites", json={"config": {"tracking_channel_id": "1"}})
    resp = await client.patch("/guilds/321/modules/invites", json={"config": {"leaderboard_enabled": False}})
    assert resp.status_code == 200
    assert resp.json()["config"] == {"tracking_channel_id": "1", "leaderboard_enabled": False}
