# Serves the static app on $PORT (default 8080). There is nothing to build.
FROM python:3.12-alpine
WORKDIR /app
COPY . /app
ENV PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "exec python3 -m http.server \"${PORT:-8080}\" --bind 0.0.0.0"]
