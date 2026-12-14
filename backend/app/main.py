from contextlib import asynccontextmanager
import logging
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import settings
from app.recommender import recompute_recommender
from app.routers import admin, auth, chef, customer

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

origins = list({o.strip() for o in settings.cors_origins.split(",") if o.strip()} | {"http://localhost:3000"})
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    headers = {}
    origin = request.headers.get("origin")
    if origin and origin in origins:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. Please try again."},
        headers=headers,
    )

app.include_router(auth.router)
app.include_router(customer.router)
app.include_router(chef.router)
app.include_router(admin.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}
