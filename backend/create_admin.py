import asyncio
from app.core.database import AsyncSessionLocal
from app.models.models import User
import app.models.finance_models  # noqa: F401 – registers Account into SQLAlchemy registry
from app.core.security import hash_password


async def main():
    async with AsyncSessionLocal() as db:
        user = User(
            name="João Silva",
            email="admin@governanta.app",
            hashed_password=hash_password("senha123"),
            role="admin",
            is_active=True,
            timezone="Africa/Luanda",
        )
        db.add(user)
        await db.commit()
        print("Admin criado!")


asyncio.run(main())
