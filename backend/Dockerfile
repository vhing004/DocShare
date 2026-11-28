FROM python:3.12-slim

# Không tạo .pyc, không buffer stdout/stderr
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install system dependencies (libpq cho psycopg, curl cho healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Cache layer: chỉ copy requirements trước, build lại khi requirements thay đổi
COPY requirements/ requirements/
RUN pip install --no-cache-dir -r requirements/dev.txt

# Copy toàn bộ source
COPY . .

EXPOSE 8000

# Default command — docker-compose sẽ override
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
