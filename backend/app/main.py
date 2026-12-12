from contextlib import asynccontextmanager
import logging
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.recommender import recompute_recommender
from app.routers import admin, chef, customer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

scheduler = BackgroundScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        recompute_recommender()
    except Exception as exc:
        logger.warning("Initial recommender computation skipped: %s", exc)
    scheduler.add_job(recompute_recommender, "interval", minutes=30, id="recompute_recommender")
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(title="SheKitchen API", version="1.0.0", lifespan=lifespan)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(customer.router)
app.include_router(chef.router)
app.include_router(admin.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}
