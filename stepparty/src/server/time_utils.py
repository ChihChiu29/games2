"""Taiwan (Asia/Taipei, UTC+8) weekly boundary helpers.

Weeks reset every Sunday at 00:00:00 Asia/Taipei time.
"""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

TW_TZ = ZoneInfo("Asia/Taipei")
RETENTION_DAYS = 730  # 2 years


def now_tw() -> datetime:
    return datetime.now(TW_TZ)


def today_tw(now: datetime | None = None) -> date:
    dt = now.astimezone(TW_TZ) if now is not None else now_tw()
    return dt.date()


def week_start_sunday(d: date) -> date:
    """Return the Sunday (inclusive) starting the week that contains `d`."""
    days_since_sunday = (d.weekday() + 1) % 7
    return d - timedelta(days=days_since_sunday)


def week_end_saturday(week_start: date) -> date:
    """Return the Saturday (inclusive) ending the week starting on `week_start`."""
    return week_start + timedelta(days=6)


def next_reset_tw(now: datetime | None = None) -> datetime:
    """Return the next Sunday 00:00:00 Asia/Taipei datetime strictly after `now`."""
    dt = now.astimezone(TW_TZ) if now is not None else now_tw()
    current_sunday = week_start_sunday(dt.date())
    next_sunday = current_sunday + timedelta(days=7)
    return datetime.combine(next_sunday, time(0, 0, 0), tzinfo=TW_TZ)


def retention_cutoff_date(ref_date: date | None = None) -> date:
    """Oldest date (inclusive) retained in the 2-year window."""
    base = ref_date if ref_date is not None else today_tw()
    return base - timedelta(days=RETENTION_DAYS - 1)
