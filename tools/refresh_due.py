"""Choose refresh work by the current JST slot, even for late or replayed crons."""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))


def latest_slot(now, hours):
    local = now.astimezone(JST)
    midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
    hour = max((h for h in hours if h <= local.hour), default=hours[-1] - 24)
    return midnight + timedelta(hours=hour)


def forecast_time(stamp):
    try:
        return datetime.strptime(stamp, "%Y-%m-%d %H:%M JST").replace(tzinfo=JST)
    except (TypeError, ValueError):
        return None


def iso_time(stamp):
    try:
        value = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        return value if value.tzinfo else None
    except (AttributeError, TypeError, ValueError):
        return None


def due(stamp, now):
    # The UI allows two hours before warning. A worker can recover immediately.
    issued = forecast_time(stamp)
    return issued is None or not latest_slot(now, (6, 18)) <= issued <= now


def plan(event, now, snow=None, wind=None, opening=None):
    if event == "push":
        return dict(build=True, snow=False, wind=False, opening=False)
    if event == "workflow_dispatch":
        return dict(build=True, snow=True, wind=True, opening=True)
    if event != "schedule":
        raise ValueError("Unexpected workflow trigger")
    refresh = due(snow, now)
    wind_time = iso_time(wind)
    profiles = refresh or wind_time is None or not latest_slot(now, (6, 18)) <= wind_time <= now
    winter = now.astimezone(timezone.utc).month in (1, 2, 3, 4, 5, 11, 12)
    hours = (0, 6, 7, 8, 9, 10, 12, 14, 16, 18) if winter else (6, 18)
    report = iso_time(opening)
    status = refresh or report is None or not latest_slot(now, hours) <= report <= now
    return dict(build=refresh or profiles or status, snow=refresh, wind=profiles, opening=status)


def read_stamp(path, key, prefix="", *, require_reports=False):
    try:
        text = Path(path).read_text(encoding="utf8")
        if prefix:
            # Read the generated JSON assignment without evaluating JavaScript.
            text = text.partition(prefix)[2].strip().removesuffix(";")
        snapshot = json.loads(text)
        if require_reports and not snapshot.get("statuses") and not snapshot.get("resort_ids"):
            return None  # A generated page time alone does not confirm any conditions.
        return snapshot.get(key)
    except (FileNotFoundError, ValueError, AttributeError):
        return None


def deployment_due(url, revision):
    # A tested snapshot can be committed even if Pages fails later in the run.
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            return response.read(128).strip() != revision.encode("ascii")
    except OSError as error:
        if isinstance(error, urllib.error.HTTPError) and error.code == 404:
            return True
        # An unavailable probe is not evidence that the deployment is behind.
        print("::warning::Could not check the published revision. Will retry next run.", file=sys.stderr)
        return False


def workflow_plan(event, now, revision_url=None):
    stamps = {}
    if event == "schedule":
        stamps = dict(
            snow=read_stamp("snow_data.json", "generated_at_jst"),
            wind=read_stamp("data/lift-wind-snapshot.js", "generated", "const liftWindSnapshot = "),
            opening=read_stamp("data/open_resorts.json", "as_of", require_reports=True),
        )
    work = plan(event, now, **stamps)
    if not work["build"] and revision_url:
        revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
        work["build"] = deployment_due(revision_url, revision)
    return work


if __name__ == "__main__":
    now = datetime.now(JST)
    if sys.argv[1:] == ["--plan"]:
        work = workflow_plan(os.environ["GITHUB_EVENT_NAME"], now, os.getenv("PAGES_REVISION_URL"))
        for key, flag in work.items():
            print(f"{key}={str(flag).lower()}")
    else:
        print(str(due(read_stamp("snow_data.json", "generated_at_jst"), now)).lower())
