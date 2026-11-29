import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { RoleGroupWithOptions, RoleOption, RolePanelWithDetails } from "./apiClient.js";
import {
  buildPanelComponents,
  buildPanelEmbed,
  buttonCustomId,
  handleRoleButtonClick,
  isRoleButtonCustomId,
  isRoleSelectCustomId,
  reactionEmojisToApply,
  selectCustomId,
} from "./rolePanels.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function fakeOption(overrides: Partial<RoleOption> = {}): RoleOption {
  return {
    id: 1,
    group_id: 1,
    role_id: 10,
    label: "PC",
    description: null,
    emoji: null,
    style: null,
    requires_role_id: null,
    conflicts_with_role_ids: [],
    max_members: null,
    enabled: true,
    sort_order: 0,
    ...overrides,
  };
}

function fakeGroup(overrides: Partial<RoleGroupWithOptions> = {}): RoleGroupWithOptions {
  return {
    id: 1,
    panel_id: 1,
    name: "Platforms",
    interaction_type: "button",
    selection_mode: "toggle",
    min_selections: null,
    max_selections: null,
    sort_order: 0,
    options: [fakeOption()],
    ...overrides,
  };
}

function fakePanel(overrides: Partial<RolePanelWithDetails> = {}): RolePanelWithDetails {
  return {
    id: 1,
    guild_id: 1,
    channel_id: 100,
    message_id: null,
    name: "Choose Your Roles",
    description: null,
    embed_config: {},
    status: "published",
    created_by: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    groups: [fakeGroup()],
    ...overrides,
  };
}

test("customId helpers round-trip and only match their own prefix", () => {
  assert.equal(buttonCustomId(42), "rr:btn:42");
  assert.equal(selectCustomId(7), "rr:sel:7");
  assert.ok(isRoleButtonCustomId(buttonCustomId(42)));
  assert.ok(!isRoleButtonCustomId(selectCustomId(7)));
  assert.ok(isRoleSelectCustomId(selectCustomId(7)));
  assert.ok(!isRoleSelectCustomId(buttonCustomId(42)));
  assert.ok(!isRoleButtonCustomId("something-else"));
});

test("buildPanelEmbed prefers embed_config over the panel's own name/description", () => {
  const panel = fakePanel({ name: "Fallback", description: "Fallback desc", embed_config: { title: "Pick your roles", description: "Custom desc", color: "#ff0000" } });
  const json = buildPanelEmbed(panel).toJSON();
  assert.equal(json.title, "Pick your roles");
  assert.equal(json.description, "Custom desc");
  assert.equal(json.color, 0xff0000);
});

test("buildPanelEmbed falls back to the panel's name/description when embed_config is empty", () => {
  const panel = fakePanel({ name: "Fallback", description: "Fallback desc", embed_config: {} });
  const json = buildPanelEmbed(panel).toJSON();
  assert.equal(json.title, "Fallback");
  assert.equal(json.description, "Fallback desc");
});

test("buildPanelEmbed lists reaction groups as fields since they have no components", () => {
  const panel = fakePanel({
    groups: [fakeGroup({ interaction_type: "reaction", name: "Notifications", options: [fakeOption({ role_id: 20, label: "Announcements", emoji: "\u{1F514}" })] })],
  });
  const json = buildPanelEmbed(panel).toJSON();
  const field = json.fields?.find((f) => f.name === "Notifications");
  assert.ok(field);
  assert.match(field!.value, /<@&20>/);
});

test("buildPanelComponents chunks more than 5 buttons into multiple rows", () => {
  const options = Array.from({ length: 7 }, (_, i) => fakeOption({ id: i + 1, role_id: i + 1, label: `Role ${i}` }));
  const panel = fakePanel({ groups: [fakeGroup({ options })] });
  const rows = buildPanelComponents(panel);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].components.length, 5);
  assert.equal(rows[1].components.length, 2);
});

test("buildPanelComponents builds a select menu with the right bounds for a multi dropdown", () => {
  const options = [fakeOption({ id: 1, role_id: 1 }), fakeOption({ id: 2, role_id: 2 }), fakeOption({ id: 3, role_id: 3 })];
  const panel = fakePanel({ groups: [fakeGroup({ interaction_type: "dropdown", selection_mode: "multi", min_selections: 1, max_selections: 2, options })] });
  const rows = buildPanelComponents(panel);
  assert.equal(rows.length, 1);
  const menuJson = rows[0].toJSON().components[0] as { min_values: number; max_values: number; options: unknown[] };
  assert.equal(menuJson.min_values, 1);
  assert.equal(menuJson.max_values, 2);
  assert.equal(menuJson.options.length, 3);
});

test("buildPanelComponents produces no component for reaction-type groups", () => {
  const panel = fakePanel({ groups: [fakeGroup({ interaction_type: "reaction" })] });
  assert.equal(buildPanelComponents(panel).length, 0);
});

test("reactionEmojisToApply only returns enabled options from reaction groups", () => {
  const panel = fakePanel({
    groups: [
      fakeGroup({ interaction_type: "reaction", options: [fakeOption({ emoji: "\u{1F600}" }), fakeOption({ id: 2, emoji: null }), fakeOption({ id: 3, emoji: "\u{1F389}", enabled: false })] }),
      fakeGroup({ id: 2, interaction_type: "button", options: [fakeOption({ id: 4, emoji: "\u{1F3AE}" })] }),
    ],
  });
  assert.deepEqual(reactionEmojisToApply(panel), ["\u{1F600}"]);
});

function fakeInteraction(opts: { customId: string; memberRoleIds: string[]; added: string[]; removed: string[] }) {
  const added: string[] = [];
  const removed: string[] = [];
  const replies: string[] = [];

  const member = {
    id: "1",
    roles: {
      cache: { map: (fn: (r: { id: string }) => unknown) => opts.memberRoleIds.map((id) => fn({ id })) },
      add: async (ids: string[]) => {
        added.push(...ids);
      },
      remove: async (ids: string[]) => {
        removed.push(...ids);
      },
    },
  };

  const interaction = {
    customId: opts.customId,
    inGuild: () => true,
    guildId: "1",
    guild: { id: "1" },
    member,
    message: { id: "999" },
    deferReply: async () => {},
    editReply: async (content: string) => {
      replies.push(content);
    },
    reply: async (payload: { content: string }) => {
      replies.push(payload.content);
    },
  };

  return { interaction, added, removed, replies };
}

test("handleRoleButtonClick applies the role and reports the API's message when allowed", async () => {
  global.fetch = (async (url: string) => {
    const urlStr = String(url);
    if (urlStr.includes("/toggle")) {
      return new Response(JSON.stringify({ blocked: false, message: "Added the **PC** role.", to_add: [10], to_remove: [] }), { status: 200 });
    }
    if (urlStr.includes("/role-panels/message/")) {
      return new Response("not found", { status: 404 });
    }
    throw new Error(`unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  const { interaction, added, replies } = fakeInteraction({ customId: buttonCustomId(1), memberRoleIds: [], added: [], removed: [] });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await handleRoleButtonClick(interaction as any);

  assert.deepEqual(added, ["10"]);
  assert.match(replies[0], /Added the \*\*PC\*\* role/);
});

test("handleRoleButtonClick reports the block reason and makes no role changes when blocked", async () => {
  global.fetch = (async (url: string) => {
    if (String(url).includes("/toggle")) {
      return new Response(JSON.stringify({ blocked: true, message: "This role is currently full.", to_add: [], to_remove: [] }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${String(url)}`);
  }) as typeof fetch;

  const { interaction, added, removed, replies } = fakeInteraction({ customId: buttonCustomId(1), memberRoleIds: [], added: [], removed: [] });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await handleRoleButtonClick(interaction as any);

  assert.deepEqual(added, []);
  assert.deepEqual(removed, []);
  assert.match(replies[0], /currently full/);
});
