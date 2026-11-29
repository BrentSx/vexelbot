import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.routers import giveaways, guilds, health, invites, moderation, role_panels

logger = logging.getLogger(__name__)

app = FastAPI(title="NEXUS API", version="0.2.0")

app.include_router(health.router)
app.include_router(guilds.router)
app.include_router(moderation.router)
app.include_router(invites.router)
app.include_router(giveaways.router)
app.include_router(role_panels.router)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"error": {"message": exc.detail}})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422, content={"error": {"message": "Validation failed", "details": exc.errors()}}
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"error": {"message": "Internal server error"}})
