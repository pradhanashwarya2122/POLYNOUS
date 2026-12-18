"""Saved research history: every completed research run is stored per user
(table research_cache) and can be listed, reopened and deleted here."""
import json
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import SavedDebate
from app.models.user import User
from app.routes.auth import get_current_user
from app.services import research_cache as _rc

router = APIRouter(prefix="/saved", tags=["saved"])


@router.get("/research")
async def list_research(limit: int = 50, db: Session = Depends(get_db),
                        user: User = Depends(get_current_user)):
    return {"items": _rc.list_for_user(db, user.public_id, limit=max(1, min(limit, 200)))}


@router.delete("/research/{row_id}")
async def delete_research(row_id: int, db: Session = Depends(get_db),
                          user: User = Depends(get_current_user)):
    if not _rc.delete_for_user(db, user.public_id, row_id):
        raise HTTPException(status_code=404, detail="Not found")
    return {"deleted": True}


# ── Saved debates ────────────────────────────────────────────────────────────
MAX_DEBATE_BYTES = 2_000_000   # a full debate result is typically 20-200 KB


class DebateSave(BaseModel):
    topic: str = Field(..., min_length=1, max_length=2000)
    mode: str = Field("sequential", max_length=20)
    result: Dict[str, Any]


def _score(v):
    return v if isinstance(v, (int, float)) else None


@router.post("/debates")
async def save_debate(body: DebateSave, db: Session = Depends(get_db),
                      user: User = Depends(get_current_user)):
    if len(json.dumps(body.result, default=str)) > MAX_DEBATE_BYTES:
        raise HTTPException(status_code=413, detail="Debate result too large to save")
    verdict = body.result.get("verdict") or {}
    row = SavedDebate(
        user_id=user.public_id,
        topic=body.topic.strip(),
        mode=body.mode if body.mode in ("sequential", "agentic") else "sequential",
        winner=str(verdict.get("winner") or "")[:20] or None,
        for_score=_score(verdict.get("for_score")),
        against_score=_score(verdict.get("against_score")),
        payload=body.result,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id}


@router.get("/debates")
async def list_debates(limit: int = 50, db: Session = Depends(get_db),
                       user: User = Depends(get_current_user)):
    rows = (
        db.query(SavedDebate.id, SavedDebate.topic, SavedDebate.mode, SavedDebate.winner,
                 SavedDebate.for_score, SavedDebate.against_score, SavedDebate.created_at)
        .filter(SavedDebate.user_id == user.public_id)
        .order_by(SavedDebate.created_at.desc())
        .limit(max(1, min(limit, 200)))
        .all()
    )
    return {"items": [{
        "id": r.id, "topic": r.topic, "mode": r.mode, "winner": r.winner,
        "for_score": r.for_score, "against_score": r.against_score,
        "created_at": r.created_at.isoformat(),
    } for r in rows]}


def _own_debate(db, user, debate_id):
    row = db.query(SavedDebate).filter(SavedDebate.id == debate_id,
                                       SavedDebate.user_id == user.public_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    return row


@router.get("/debates/{debate_id}")
async def get_debate(debate_id: int, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)):
    row = _own_debate(db, user, debate_id)
    return {"id": row.id, "topic": row.topic, "mode": row.mode,
            "created_at": row.created_at.isoformat(), "result": row.payload}


@router.delete("/debates/{debate_id}")
async def delete_debate(debate_id: int, db: Session = Depends(get_db),
                        user: User = Depends(get_current_user)):
    db.delete(_own_debate(db, user, debate_id))
    db.commit()
    return {"deleted": True}
