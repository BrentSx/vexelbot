from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import require_internal_token
from app.models.guild import ModuleSetting
from app.models.invites import Invite, InviteBonus, InviteJoin, InviteStatReset
from app.schemas.invites import (
    InviteBonusCreate,
    InviteBonusOut,
    InviteInfoOut,
    InviteJoinCreate,
    InviteJoinOut,
    InviteResetOut,
    InviteResetRequest,
    InviteStatsOut,
    InviteUpsert,
)

router = APIRouter(prefix="/invites", tags=["invites"], dependencies=[Depends(require_internal_token)])

EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
DEFAULT_FAKE_THRESHOLD_SECONDS = 3600


def _aware(dt: datetime) -> datetime:
    """SQLite drops tzinfo on round-trip even for timezone-aware columns
    (Postgres doesn't); treat a naive value read back as UTC, since that's
    always what was written."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


async def _compute_stats(db: AsyncSession, guild_id: int, user_id: int) -> InviteStatsOut:
    reset = await db.get(InviteStatReset, {"guild_id": guild_id, "user_id": user_id})
    cutoff = reset.reset_at if reset else EPOCH

    joins_stmt = select(InviteJoin).where(
        InviteJoin.guild_id == guild_id, InviteJoin.inviter_id == user_id, InviteJoin.joined_at > cutoff
    )
    joins = list((await db.execute(joins_stmt)).scalars().all())
    regular = len(joins)
    left = sum(1 for j in joins if j.left_at is not None and not j.fake)
    fake = sum(1 for j in joins if j.fake)
    active = regular - left - fake

    bonus_stmt = select(func.coalesce(func.sum(InviteBonus.amount), 0)).where(
        InviteBonus.guild_id == guild_id, InviteBonus.user_id == user_id, InviteBonus.created_at > cutoff
    )
    bonus = (await db.execute(bonus_stmt)).scalar_one()

    return InviteStatsOut(
        guild_id=guild_id, user_id=user_id, regular=regular, left=left, fake=fake, active=active, bonus=bonus,
        total=active + bonus,
    )


@router.get("/stats/{guild_id}/{user_id}", response_model=InviteStatsOut)
async def get_stats(guild_id: int, user_id: int, db: AsyncSession = Depends(get_db)) -> InviteStatsOut:
    return await _compute_stats(db, guild_id, user_id)


@router.get("/leaderboard/{guild_id}", response_model=list[InviteStatsOut])
async def get_leaderboard(
    guild_id: int, limit: int = 10, offset: int = 0, db: AsyncSession = Depends(get_db)
) -> list[InviteStatsOut]:
    # Candidate user ids: anyone who's ever been credited with a join, or has a
    # manual bonus adjustment. Each candidate's stats depend on their own
    # possibly-different reset cutoff, so this computes one-by-one rather than
    # a single aggregate query. Fine at the member-counts this runs at; revisit
    # with a correlated-subquery aggregate if a guild's inviter count gets huge.
    inviter_ids_stmt = (
        select(InviteJoin.inviter_id).where(InviteJoin.guild_id == guild_id, InviteJoin.inviter_id.is_not(None)).distinct()
    )
    bonus_user_ids_stmt = select(InviteBonus.user_id).where(InviteBonus.guild_id == guild_id).distinct()

    inviter_ids = {row[0] for row in (await db.execute(inviter_ids_stmt)).all()}
    bonus_user_ids = {row[0] for row in (await db.execute(bonus_user_ids_stmt)).all()}
    candidate_ids = inviter_ids | bonus_user_ids

    all_stats = [await _compute_stats(db, guild_id, uid) for uid in candidate_ids]
    all_stats.sort(key=lambda s: s.total, reverse=True)
    return all_stats[offset : offset + min(limit, 100)]


@router.post("/bonus", response_model=InviteBonusOut, status_code=201)
async def create_bonus(body: InviteBonusCreate, db: AsyncSession = Depends(get_db)) -> InviteBonus:
    bonus = InviteBonus(**body.model_dump())
    db.add(bonus)
    await db.commit()
    await db.refresh(bonus)
    return bonus


@router.post("/reset", response_model=InviteResetOut)
async def reset_stats(body: InviteResetRequest, db: AsyncSession = Depends(get_db)) -> InviteStatReset:
    reset = await db.get(InviteStatReset, {"guild_id": body.guild_id, "user_id": body.user_id})
    if reset is None:
        reset = InviteStatReset(guild_id=body.guild_id, user_id=body.user_id, reset_by=body.reset_by)
        db.add(reset)
    else:
        reset.reset_at = datetime.now(timezone.utc)
        reset.reset_by = body.reset_by

    await db.commit()
    await db.refresh(reset)
    return reset


@router.get("/inviter/{guild_id}/{member_id}", response_model=InviteJoinOut)
async def get_inviter(guild_id: int, member_id: int, db: AsyncSession = Depends(get_db)) -> InviteJoin:
    stmt = (
        select(InviteJoin)
        .where(InviteJoin.guild_id == guild_id, InviteJoin.member_id == member_id)
        .order_by(InviteJoin.joined_at.desc())
        .limit(1)
    )
    result = await db.execute(stmt)
    join = result.scalar_one_or_none()
    if join is None:
        raise HTTPException(status_code=404, detail="No join record found for that member")
    return join


@router.get("/info/{guild_id}/{code}", response_model=InviteInfoOut)
async def get_invite_info(guild_id: int, code: str, db: AsyncSession = Depends(get_db)) -> Invite:
    invite = await db.get(Invite, {"guild_id": guild_id, "code": code})
    if invite is None or invite.deleted:
        raise HTTPException(status_code=404, detail="Invite not found")
    return invite


@router.get("/personal/{guild_id}/{user_id}", response_model=InviteInfoOut)
async def get_personal_invite(guild_id: int, user_id: int, db: AsyncSession = Depends(get_db)) -> Invite:
    """The member's current reusable invite (the one /invite-create hands out), if any."""
    stmt = (
        select(Invite)
        .where(Invite.guild_id == guild_id, Invite.inviter_id == user_id, Invite.deleted.is_(False))
        .order_by(Invite.created_at.desc())
        .limit(1)
    )
    invite = (await db.execute(stmt)).scalar_one_or_none()
    if invite is None:
        raise HTTPException(status_code=404, detail="No personal invite found")
    return invite


@router.get("/invited-by/{guild_id}/{user_id}", response_model=list[InviteJoinOut])
async def list_invited_by(
    guild_id: int, user_id: int, limit: int = 10, offset: int = 0, db: AsyncSession = Depends(get_db)
) -> list[InviteJoin]:
    """Members this user has invited, most recent first. Distinct from /inviter,
    which looks up who invited a *given* member."""
    stmt = (
        select(InviteJoin)
        .where(InviteJoin.guild_id == guild_id, InviteJoin.inviter_id == user_id)
        .order_by(InviteJoin.joined_at.desc())
        .offset(offset)
        .limit(min(limit, 100))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.put("/{guild_id}/{code}", response_model=InviteInfoOut)
async def upsert_invite(guild_id: int, code: str, body: InviteUpsert, db: AsyncSession = Depends(get_db)) -> Invite:
    """Mirrors one real Vexel invite's metadata. Called by the bot on invite
    create and whenever an invite's use count changes (a join used it)."""
    invite = await db.get(Invite, {"guild_id": guild_id, "code": code})
    if invite is None:
        invite = Invite(guild_id=guild_id, code=code, **body.model_dump())
        db.add(invite)
        try:
            await db.commit()
        except IntegrityError:
            # A concurrent request (e.g. the bot's startup hydration racing a
            # live inviteCreate event for the same code) inserted it first.
            # Fall back to updating that row instead of 500ing.
            await db.rollback()
            invite = await db.get(Invite, {"guild_id": guild_id, "code": code})
            for field, value in body.model_dump().items():
                setattr(invite, field, value)
            invite.deleted = False
            await db.commit()
    else:
        for field, value in body.model_dump().items():
            setattr(invite, field, value)
        invite.deleted = False
        await db.commit()

    await db.refresh(invite)
    return invite


@router.delete("/{guild_id}/{code}", status_code=204)
async def delete_invite(guild_id: int, code: str, db: AsyncSession = Depends(get_db)) -> None:
    """Soft-delete: keeps the row (and anything that referenced this code) for history."""
    invite = await db.get(Invite, {"guild_id": guild_id, "code": code})
    if invite is not None:
        invite.deleted = True
        await db.commit()


@router.post("/joins", response_model=InviteJoinOut, status_code=201)
async def create_join(body: InviteJoinCreate, db: AsyncSession = Depends(get_db)) -> InviteJoin:
    join = InviteJoin(**body.model_dump())
    db.add(join)
    await db.commit()
    await db.refresh(join)
    return join


@router.patch("/joins/{guild_id}/{member_id}/leave", response_model=InviteJoinOut)
async def mark_join_left(guild_id: int, member_id: int, db: AsyncSession = Depends(get_db)) -> InviteJoin:
    stmt = (
        select(InviteJoin)
        .where(InviteJoin.guild_id == guild_id, InviteJoin.member_id == member_id, InviteJoin.left_at.is_(None))
        .order_by(InviteJoin.joined_at.desc())
        .limit(1)
    )
    join = (await db.execute(stmt)).scalar_one_or_none()
    if join is None:
        raise HTTPException(status_code=404, detail="No open join record found for that member")

    threshold_seconds = DEFAULT_FAKE_THRESHOLD_SECONDS
    module = await db.get(ModuleSetting, {"guild_id": guild_id, "module": "invites"})
    if module is not None:
        configured = module.config.get("fake_invite_threshold_seconds")
        if isinstance(configured, int):
            threshold_seconds = configured

    left_at = datetime.now(timezone.utc)
    join.left_at = left_at
    join.fake = (left_at - _aware(join.joined_at)).total_seconds() < threshold_seconds

    await db.commit()
    await db.refresh(join)
    return join
