from fastapi import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

TOTAL_COUNT_HEADER = "X-Total-Count"


def paginate(db: Session, query, response: Response, offset: int, limit: int):
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    response.headers[TOTAL_COUNT_HEADER] = str(total)
    return db.scalars(query.offset(offset).limit(limit)).all()
