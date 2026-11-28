#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""

import os
import sys


def main():
    """Chạy các lệnh quản lý Django."""
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Không thể import Django. Hãy kiểm tra virtualenv đã được kích hoạt "
            "và Django đã được cài đặt chưa."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
