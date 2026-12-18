"""Saved research history: every completed research run is stored per user
(table research_cache) and can be listed, reopened and deleted here."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.routes.auth import get_current_user
from app.services import research_cache as _rc

router = APIRouter(prefix="/history", tags=["history"])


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
