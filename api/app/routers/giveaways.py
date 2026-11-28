from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import require_internal_token
from app.models.giveaways import Giveaway
from app.models.invites import InviteJoin
from app.schemas.giveaways import GiveawayCreate, GiveawayEndResult, GiveawayLeaderboardEntry, GiveawayOut

router = APIRouter(prefix="/giveaways", tags=["giveaways"], dependencies=[Depends(require_internal_token)])


def _aware(dt: datetime) -> datetime:
    """SQLite drops tzinfo on round-trip even for timezone-aware columns (Postgres doesn't)."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


async def _compute_leaderboard(db: AsyncSession, giveaway: Giveaway) -> list[GiveawayLeaderboardEntry]:
    window_start = _aware(giveaway.started_at)
    window_end = _aware(giveaway.ended_at) if giveaway.ended_at else datetime.now(timezone.utc)
    window_end = min(window_end, _aware(giveaway.ends_at))

    stmt = select(InviteJoin).where(
        InviteJoin.guild_id == giveaway.guild_id,
        InviteJoin.inviter_id.is_not(None),
        InviteJoin.joined_at >= window_start,
        InviteJoin.joined_at <= window_end,
    )
    joins = list((await db.execute(stmt)).scalars().all())

    # Only "active" joins count toward a giveaway: real, not-left, not-fake —
    # bonus invites never count here, so this can't be gamed with /invite-add.
    per_inviter: dict[int, int] = defaultdict(int)
    for j in joins:
        if j.left_at is None and not j.fake:
            per_inviter[j.inviter_id] += 1

    entries = [GiveawayLeaderboardEntry(user_id=uid, invite_count=count) for uid, count in per_inviter.items()]
    entries.sort(key=lambda e: (-e.invite_count, e.user_id))
    return entries


@router.post("", response_model=GiveawayOut, status_code=201)
async def create_giveaway(body: GiveawayCreate, db: AsyncSession = Depends(get_db)) -> Giveaway:
    existing_stmt = select(Giveaway).where(Giveaway.guild_id == body.guild_id, Giveaway.status == "active")
    if (await db.execute(existing_stmt)).scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="A giveaway is already active in this server")

    giveaway = Giveaway(**body.model_dump())
    db.add(giveaway)
    await db.commit()
    await db.refresh(giveaway)
    return giveaway


@router.get("/active/{guild_id}", response_model=GiveawayOut)
async def get_active_giveaway(guild_id: int, db: AsyncSession = Depends(get_db)) -> Giveaway:
    stmt = select(Giveaway).where(Giveaway.guild_id == guild_id, Giveaway.status == "active")
    giveaway = (await db.execute(stmt)).scalar_one_or_none()
    if giveaway is None:
        raise HTTPException(status_code=404, detail="No active giveaway in this server")
    return giveaway


@router.get("/{giveaway_id}", response_model=GiveawayOut)
async def get_giveaway(giveaway_id: int, db: AsyncSession = Depends(get_db)) -> Giveaway:
    giveaway = await db.get(Giveaway, giveaway_id)
    if giveaway is None:
        raise HTTPException(status_code=404, detail="Giveaway not found")
    return giveaway


@router.get("/{giveaway_id}/leaderboard", response_model=list[GiveawayLeaderboardEntry])
async def get_giveaway_leaderboard(
    giveaway_id: int, limit: int = 10, offset: int = 0, db: AsyncSession = Depends(get_db)
) -> list[GiveawayLeaderboardEntry]:
    giveaway = await db.get(Giveaway, giveaway_id)
    if giveaway is None:
        raise HTTPException(status_code=404, detail="Giveaway not found")
    entries = await _compute_leaderboard(db, giveaway)
    return entries[offset : offset + min(limit, 100)]


@router.post("/{giveaway_id}/end", response_model=GiveawayEndResult)
async def end_giveaway(giveaway_id: int, db: AsyncSession = Depends(get_db)) -> GiveawayEndResult:
    giveaway = await db.get(Giveaway, giveaway_id)
    if giveaway is None:
        raise HTTPException(status_code=404, detail="Giveaway not found")
    if giveaway.status != "active":
        # Already finalized (e.g. a retry after a slow response) — return the
        # same result instead of re-picking a winner or erroring.
        leaderboard = await _compute_leaderboard(db, giveaway)
        return GiveawayEndResult(giveaway=GiveawayOut.model_validate(giveaway), leaderboard=leaderboard)

    leaderboard = await _compute_leaderboard(db, giveaway)
    giveaway.status = "ended"
    giveaway.ended_at = datetime.now(timezone.utc)
    if leaderboard:
        giveaway.winner_id = leaderboard[0].user_id
        giveaway.winner_invite_count = leaderboard[0].invite_count

    await db.commit()
    await db.refresh(giveaway)
    return GiveawayEndResult(giveaway=GiveawayOut.model_validate(giveaway), leaderboard=leaderboard)


@router.post("/{giveaway_id}/cancel", response_model=GiveawayOut)
async def cancel_giveaway(giveaway_id: int, db: AsyncSession = Depends(get_db)) -> Giveaway:
    giveaway = await db.get(Giveaway, giveaway_id)
    if giveaway is None:
        raise HTTPException(status_code=404, detail="Giveaway not found")
    if giveaway.status == "active":
        giveaway.status = "cancelled"
        giveaway.ended_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(giveaway)
    return giveaway


@router.get("/expiring/{guild_id}", response_model=GiveawayOut | None)
async def get_expiring_giveaway(guild_id: int, db: AsyncSession = Depends(get_db)) -> Giveaway | None:
    """Used by the bot's periodic check: the active giveaway for this guild if
    its timer has already run out, otherwise null. Lets the bot auto-end and
    announce a winner without having to track timers itself."""
    stmt = select(Giveaway).where(Giveaway.guild_id == guild_id, Giveaway.status == "active")
    giveaway = (await db.execute(stmt)).scalar_one_or_none()
    if giveaway is None or _aware(giveaway.ends_at) > datetime.now(timezone.utc):
        return None
    return giveaway
