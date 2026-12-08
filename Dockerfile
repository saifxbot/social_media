# syntax=docker/dockerfile:1.7

FROM node:22-bookworm-slim AS build

WORKDIR /app

ENV HUSKY=0 \
    NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
    
COPY --chown=node:node package.json package-lock.json ./

COPY --chown=node:node prisma ./prisma
COPY --chown=node:node patches ./patches

RUN chown -R node:node /app

USER node

RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 \
    DATABASE_URL=postgresql://ci:ci@127.0.0.1:5432/ci \
    npm ci

# Application source.
COPY --chown=node:node . .

RUN mkdir -p /app/.next/cache

# Public build-time settings. Next.js inlines NEXT_PUBLIC_* into the browser bundle when it
# builds, and next.config.js reads the storage hosts for next/image, but .env* files are not in
# the build context (.dockerignore). Only public values belong here: build args show in the
# image history. Never pass a secret this way.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_AUTH_GOOGLE_ID
ARG NEXT_PUBLIC_BUNNY_CDN_BASE
ARG NEXT_PUBLIC_BUNNY_LIBRARY_CDN_BASE
ARG NEXT_PUBLIC_CLASSIFIER_MODEL_PATH
ARG NEXT_PUBLIC_DETECTION_CONFIDENCE
ARG NEXT_PUBLIC_GOOGLE_API_KEY
ARG NEXT_PUBLIC_MAX_PERSONS_PER_IMAGE
ARG NEXT_PUBLIC_MEDIA_BASE_URL
ARG NEXT_PUBLIC_MEDIA_FALLBACK_BASE_URL
ARG NEXT_PUBLIC_MEDIA_LIBRARY_TIERING
ARG NEXT_PUBLIC_OME_LLHLS_BASE_URL
ARG NEXT_PUBLIC_OME_TURN_CREDENTIAL
ARG NEXT_PUBLIC_OME_TURN_URL
ARG NEXT_PUBLIC_OME_TURN_USERNAME
ARG NEXT_PUBLIC_OME_WEBRTC_SIGNALING_URL
ARG NEXT_PUBLIC_OME_WHIP_TRANSPORT
ARG NEXT_PUBLIC_VIDEO_FILES_BASE_URL
ARG NEXT_PUBLIC_YOLO_MODEL_PATH
ARG BUNNY_CDN_BASE
ARG BUNNY_LIBRARY_CDN_BASE

# Preserve Next.js compiler cache between Docker builds.
RUN --mount=type=cache,target=/app/.next/cache,uid=1000,gid=1000,mode=0775 \
    DATABASE_URL=postgresql://ci:ci@127.0.0.1:5432/ci \
    npm run build


# Reuse dependency/source/build layers instead of copying all of /app into
# another large layer. Workers still retain their TypeScript tooling.
FROM build AS runtime

ARG AMANAH_WEB_SOURCE_SHA
LABEL org.amanah.source-sha="${AMANAH_WEB_SOURCE_SHA}"
ARG AMANAH_WEB_PUBLIC_ENV
LABEL org.amanah.public-env="${AMANAH_WEB_PUBLIC_ENV}"

USER root

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# ffmpeg: video worker
# openssl: Prisma/runtime requirement
# supercronic: Docker analytics scheduler
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        ffmpeg \
        openssl \
        curl \
    && curl -fsSL \
        https://github.com/aptible/supercronic/releases/download/v0.2.33/supercronic-linux-amd64 \
        -o /usr/local/bin/supercronic \
    && chmod 0755 /usr/local/bin/supercronic \
    && apt-get purge -y --auto-remove curl \
    && rm -rf /var/lib/apt/lists/*

USER node

EXPOSE 3000

CMD ["npm", "start"]
