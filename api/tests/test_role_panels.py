import pytest


async def _create_panel(client, guild_id=1, channel_id=100):
    resp = await client.post(
        "/role-panels", json={"guild_id": guild_id, "channel_id": channel_id, "name": "Roles", "created_by": 99}
    )
    assert resp.status_code == 201
    return resp.json()


async def _create_group(client, panel_id, **overrides):
    body = {"name": "Group", "interaction_type": "button", "selection_mode": "toggle"}
    body.update(overrides)
    resp = await client.post(f"/role-panels/panel/{panel_id}/groups", json=body)
    assert resp.status_code == 201
    return resp.json()


async def _create_option(client, group_id, role_id, **overrides):
    body = {"role_id": role_id, "label": f"Role {role_id}"}
    body.update(overrides)
    resp = await client.post(f"/role-panels/groups/{group_id}/options", json=body)
    assert resp.status_code == 201
    return resp.json()


async def _publish(client, panel_id, message_id=555):
    resp = await client.post(f"/role-panels/panel/{panel_id}/publish", json={"message_id": message_id})
    assert resp.status_code == 200
    return resp.json()


@pytest.mark.asyncio
async def test_create_and_fetch_panel_with_nested_groups_and_options(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    await _create_option(client, group["id"], role_id=10)

    resp = await client.get(f"/role-panels/panel/{panel['id']}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "draft"
    assert len(body["groups"]) == 1
    assert len(body["groups"][0]["options"]) == 1
    assert body["groups"][0]["options"][0]["role_id"] == 10


@pytest.mark.asyncio
async def test_toggle_adds_then_removes_a_role(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"], selection_mode="toggle")
    option = await _create_option(client, group["id"], role_id=10)
    await _publish(client, panel["id"])

    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.status_code == 200
    body = resp.json()
    assert not body["blocked"]
    assert body["to_add"] == [10]

    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": [10]}
    )
    body = resp.json()
    assert not body["blocked"]
    assert body["to_remove"] == [10]


@pytest.mark.asyncio
async def test_toggle_blocks_unpublished_panel(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10)
    # never published

    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.json()["blocked"] is True


@pytest.mark.asyncio
async def test_exclusive_group_swaps_roles_on_toggle(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"], selection_mode="exclusive")
    pc = await _create_option(client, group["id"], role_id=10, label="PC")
    xbox = await _create_option(client, group["id"], role_id=11, label="Xbox")
    await _publish(client, panel["id"])

    resp = await client.post(f"/role-panels/options/{pc['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.json()["to_add"] == [10]

    resp = await client.post(f"/role-panels/options/{xbox['id']}/toggle", json={"user_id": 1, "member_role_ids": [10]})
    body = resp.json()
    assert body["to_add"] == [11]
    assert body["to_remove"] == [10]


@pytest.mark.asyncio
async def test_toggle_enforces_max_selections_in_multi_group(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"], selection_mode="multi", max_selections=1)
    a = await _create_option(client, group["id"], role_id=10)
    b = await _create_option(client, group["id"], role_id=11)
    await _publish(client, panel["id"])

    resp = await client.post(f"/role-panels/options/{a['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.json()["to_add"] == [10]

    resp = await client.post(f"/role-panels/options/{b['id']}/toggle", json={"user_id": 1, "member_role_ids": [10]})
    body = resp.json()
    assert body["blocked"] is True


@pytest.mark.asyncio
async def test_toggle_enforces_min_selections_on_removal(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"], selection_mode="multi", min_selections=1)
    option = await _create_option(client, group["id"], role_id=10)
    await _publish(client, panel["id"])

    await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": [10]}
    )
    assert resp.json()["blocked"] is True


@pytest.mark.asyncio
async def test_toggle_enforces_role_prerequisite(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10, requires_role_id=999)
    await _publish(client, panel["id"])

    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.json()["blocked"] is True

    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": [999]}
    )
    assert resp.json()["blocked"] is False


@pytest.mark.asyncio
async def test_toggle_enforces_conflicting_roles(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10, conflicts_with_role_ids=[20])
    await _publish(client, panel["id"])

    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": [20]}
    )
    assert resp.json()["blocked"] is True


@pytest.mark.asyncio
async def test_toggle_enforces_max_members_cap(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10, max_members=1)
    await _publish(client, panel["id"])

    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.json()["blocked"] is False

    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 2, "member_role_ids": []})
    assert resp.json()["blocked"] is True

    # The original holder removing their role frees up the slot for someone else.
    await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": [10]})
    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 2, "member_role_ids": []})
    assert resp.json()["blocked"] is False


@pytest.mark.asyncio
async def test_toggle_direction_add_is_a_noop_if_already_held(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10)
    await _publish(client, panel["id"])

    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle",
        json={"user_id": 1, "member_role_ids": [10], "direction": "add"},
    )
    body = resp.json()
    assert body["blocked"] is False
    assert body["to_add"] == []
    assert body["to_remove"] == []


@pytest.mark.asyncio
async def test_toggle_direction_remove_is_a_noop_if_not_held(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10)
    await _publish(client, panel["id"])

    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle",
        json={"user_id": 1, "member_role_ids": [], "direction": "remove"},
    )
    body = resp.json()
    assert body["blocked"] is False
    assert body["to_add"] == []
    assert body["to_remove"] == []


@pytest.mark.asyncio
async def test_toggle_direction_remove_only_ever_removes(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10)
    await _publish(client, panel["id"])

    resp = await client.post(
        f"/role-panels/options/{option['id']}/toggle",
        json={"user_id": 1, "member_role_ids": [10], "direction": "remove"},
    )
    assert resp.json()["to_remove"] == [10]


@pytest.mark.asyncio
async def test_dropdown_select_applies_full_set_and_respects_bounds(client):
    panel = await _create_panel(client)
    group = await _create_group(
        client, panel["id"], interaction_type="dropdown", selection_mode="multi", min_selections=1, max_selections=2
    )
    a = await _create_option(client, group["id"], role_id=10)
    b = await _create_option(client, group["id"], role_id=11)
    c = await _create_option(client, group["id"], role_id=12)
    await _publish(client, panel["id"])

    # Selecting 0 options violates min_selections.
    resp = await client.post(
        f"/role-panels/groups/{group['id']}/select", json={"user_id": 1, "member_role_ids": [], "selected_option_ids": []}
    )
    assert resp.json()["blocked"] is True

    # Selecting all 3 violates max_selections.
    resp = await client.post(
        f"/role-panels/groups/{group['id']}/select",
        json={"user_id": 1, "member_role_ids": [], "selected_option_ids": [a["id"], b["id"], c["id"]]},
    )
    assert resp.json()["blocked"] is True

    resp = await client.post(
        f"/role-panels/groups/{group['id']}/select",
        json={"user_id": 1, "member_role_ids": [], "selected_option_ids": [a["id"], b["id"]]},
    )
    body = resp.json()
    assert sorted(body["to_add"]) == [10, 11]

    # Switching selection to [b, c]: a should be removed, c added, b untouched.
    resp = await client.post(
        f"/role-panels/groups/{group['id']}/select",
        json={"user_id": 1, "member_role_ids": [10, 11], "selected_option_ids": [b["id"], c["id"]]},
    )
    body = resp.json()
    assert body["to_add"] == [12]
    assert body["to_remove"] == [10]


@pytest.mark.asyncio
async def test_dropdown_select_rejects_whole_batch_if_one_option_fails(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"], interaction_type="dropdown", selection_mode="multi")
    ok = await _create_option(client, group["id"], role_id=10)
    full = await _create_option(client, group["id"], role_id=11, max_members=0)
    await _publish(client, panel["id"])

    resp = await client.post(
        f"/role-panels/groups/{group['id']}/select",
        json={"user_id": 1, "member_role_ids": [], "selected_option_ids": [ok["id"], full["id"]]},
    )
    body = resp.json()
    assert body["blocked"] is True
    assert body["to_add"] == []
    assert body["to_remove"] == []


@pytest.mark.asyncio
async def test_disabling_panel_blocks_new_interactions(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    option = await _create_option(client, group["id"], role_id=10)
    await _publish(client, panel["id"])

    await client.patch(f"/role-panels/panel/{panel['id']}", json={"status": "disabled"})
    resp = await client.post(f"/role-panels/options/{option['id']}/toggle", json={"user_id": 1, "member_role_ids": []})
    assert resp.json()["blocked"] is True


@pytest.mark.asyncio
async def test_get_panel_by_message_id(client):
    panel = await _create_panel(client, guild_id=42)
    await _publish(client, panel["id"], message_id=777)

    resp = await client.get("/role-panels/message/42/777")
    assert resp.status_code == 200
    assert resp.json()["id"] == panel["id"]

    assert (await client.get("/role-panels/message/42/999")).status_code == 404


@pytest.mark.asyncio
async def test_delete_panel_cascades_groups_and_options(client):
    panel = await _create_panel(client)
    group = await _create_group(client, panel["id"])
    await _create_option(client, group["id"], role_id=10)

    resp = await client.delete(f"/role-panels/panel/{panel['id']}")
    assert resp.status_code == 204
    assert (await client.get(f"/role-panels/panel/{panel['id']}")).status_code == 404


@pytest.mark.asyncio
async def test_settings_round_trip(client):
    resp = await client.get("/role-panels/settings/5")
    assert resp.json() == {"guild_id": 5, "logging_channel_id": None}

    resp = await client.put("/role-panels/settings/5", json={"logging_channel_id": 1234})
    assert resp.json() == {"guild_id": 5, "logging_channel_id": 1234}

    resp = await client.get("/role-panels/settings/5")
    assert resp.json() == {"guild_id": 5, "logging_channel_id": 1234}
