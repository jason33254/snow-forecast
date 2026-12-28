"""Recover missed 06:00/18:00 JST runs on the next scheduled status check."""
import json
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))


def due(stamp, now):
    now = now.astimezone(JST)
    slot = now.replace(hour=18 if now.hour >= 18 else 6, minute=0, second=0, microsecond=0)
    if now.hour < 6:
        slot -= timedelta(hours=12)
    try:
        issued = datetime.strptime(stamp, "%Y-%m-%d %H:%M JST").replace(tzinfo=JST)
    except (TypeError, ValueError):
        return True
    return issued > now or (issued < slot and now >= slot + timedelta(hours=2))


if __name__ == "__main__":
    with open("snow_data.json", encoding="utf8") as snapshot:
        stamp = json.load(snapshot).get("generated_at_jst")
    print("true" if due(stamp, datetime.now(JST)) else "false")
