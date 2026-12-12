# [Owner: Claudia]
"""Aftermovie service. Stateless on purpose: the app's JSON files are the source of truth.

Run from backend/:  uvicorn app.main:app --host 127.0.0.1 --port 8000
The phone reaches it over USB:  adb reverse tcp:8000 tcp:8000
"""
import logging
import shutil
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .render import FFMPEG, MEDIA, render

log = logging.getLogger("uvicorn.error")

# If a render takes longer than this, the app gets the pre-rendered demo clip instead
FALLBACK_AFTER_S = 20
FALLBACK_FILE = MEDIA / "demo" / "aftermovie_demo.mp4"


class Moment(BaseModel):
    t: float = Field(ge=0)
    yaw: float = Field(ge=-180, le=180)
    pitch: float = Field(ge=-90, le=90)
    cameraId: Literal["stage", "golden", "crane"]


class AftermovieRequest(BaseModel):
    mediaId: str = Field(pattern=r"^[a-z0-9_]+$")
    title: str = Field(min_length=1, max_length=60)
    clipSec: Literal[6, 8, 10] = 8
    mix: float = Field(default=0.3, ge=0, le=1)
    moments: list[Moment] = Field(min_length=1, max_length=500)


class AftermovieJob(BaseModel):
    jobId: str
    status: Literal["queued", "rendering", "done", "failed"]
    progress: float = 0
    url: str | None = None
    fallback: bool = False
    error: str | None = None


@dataclass
class JobState:
    id: str
    status: str = "queued"
    progress: float = 0
    url: str | None = None
    error: str | None = None
    created: float = field(default_factory=time.monotonic)

    def response(self) -> AftermovieJob:
        waited_too_long = self.status in ("queued", "rendering") and time.monotonic() - self.created > FALLBACK_AFTER_S
        if (waited_too_long or self.status == "failed") and FALLBACK_FILE.exists():
            return AftermovieJob(
                jobId=self.id, status="done", progress=1, fallback=True, url="/media/demo/aftermovie_demo.mp4",
            )
        return AftermovieJob(jobId=self.id, status=self.status, progress=self.progress, url=self.url, error=self.error)


app = FastAPI(title="SONA Aftermovie")
jobs: dict[str, JobState] = {}
worker = ThreadPoolExecutor(max_workers=1)  # FFmpeg already uses every core


def run(job: JobState, request: AftermovieRequest) -> None:
    job.status = "rendering"

    def on_progress(value: float) -> None:
        job.progress = value

    try:
        output = render(
            job.id, request.mediaId, request.title, [m.model_dump() for m in request.moments],
            request.clipSec, request.mix, on_progress,
        )
        job.url, job.progress, job.status = f"/media/out/{output.name}", 1, "done"
    except Exception as error:  # the worker thread has no other place to report a failure
        log.exception("Aftermovie %s failed", job.id)
        job.error, job.status = str(error), "failed"


@app.get("/api/v1/health")
def health() -> dict:
    return {"ok": True, "ffmpeg": shutil.which(FFMPEG) is not None, "fallbackClip": FALLBACK_FILE.exists()}


@app.post("/api/v1/aftermovies", status_code=202)
def create_aftermovie(request: AftermovieRequest) -> AftermovieJob:
    job = JobState(uuid.uuid4().hex[:8])
    jobs[job.id] = job
    worker.submit(run, job, request)
    return job.response()


@app.get("/api/v1/aftermovies/{job_id}")
def get_aftermovie(job_id: str) -> AftermovieJob:
    if job_id not in jobs:
        raise HTTPException(404, "Unknown job")
    return jobs[job_id].response()


app.mount("/media", StaticFiles(directory=MEDIA), name="media")
