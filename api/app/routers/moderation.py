from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import require_internal_token
from app.models.moderation import ModerationCase
from app.schemas.moderation import ClearWarningsOut, ModerationCaseCreate, ModerationCaseOut

router = APIRouter(prefix="/moderation", tags=["moderation"], dependencies=[Depends(require_internal_token)])


@router.post("/cases", response_model=ModerationCaseOut, status_code=201)
async def create_case(body: ModerationCaseCreate, db: AsyncSession = Depends(get_db)) -> ModerationCase:
    # Per-guild case numbers are derived from the current max, inside the same
    # transaction as the insert, so staff see #1, #2, ... per server.
    next_number_stmt = select(func.coalesce(func.max(ModerationCase.case_number), 0) + 1).where(
        ModerationCase.guild_id == body.guild_id
    )
    next_number = (await db.execute(next_number_stmt)).scalar_one()

    case = ModerationCase(case_number=next_number, **body.model_dump())
    db.add(case)
    await db.commit()
    await db.refresh(case)
    return case


@router.get("/cases/{guild_id}", response_model=list[ModerationCaseOut])
async def list_cases(
    guild_id: int,
    user_id: int | None = None,
    action: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
) -> list[ModerationCase]:
    stmt = select(ModerationCase).where(ModerationCase.guild_id == guild_id)
    if user_id is not None:
        stmt = stmt.where(ModerationCase.user_id == user_id)
    if action is not None:
        stmt = stmt.where(ModerationCase.action == action)
    stmt = stmt.order_by(ModerationCase.case_number.desc()).offset(offset).limit(min(limit, 100))
    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.get("/cases/{guild_id}/{case_number}", response_model=ModerationCaseOut)
async def get_case(guild_id: int, case_number: int, db: AsyncSession = Depends(get_db)) -> ModerationCase:
    stmt = select(ModerationCase).where(
        ModerationCase.guild_id == guild_id, ModerationCase.case_number == case_number
    )
    result = await db.execute(stmt)
    case = result.scalar_one_or_none()
    if case is None:
        raise HTTPException(status_code=404, detail="Case not found")
    return case


@router.delete("/cases/{guild_id}/warnings/{user_id}", response_model=ClearWarningsOut)
async def clear_warnings(guild_id: int, user_id: int, db: AsyncSession = Depends(get_db)) -> ClearWarningsOut:
    # Soft-delete: warnings are marked inactive rather than removed, so the
    # audit trail (who warned whom, and when) survives a clear.
    stmt = (
        update(ModerationCase)
        .where(
            ModerationCase.guild_id == guild_id,
            ModerationCase.user_id == user_id,
            ModerationCase.action == "warn",
            ModerationCase.active.is_(True),
        )
        .values(active=False)
    )
    result = await db.execute(stmt)
    await db.commit()
    return ClearWarningsOut(cleared=result.rowcount)
