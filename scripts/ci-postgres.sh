#!/usr/bin/env bash
set -euo pipefail

# Hosted runners can hit Docker Hub's shared pull limits.
if docker pull postgres:17; then
  exit 0
fi
for mirror in mirror.gcr.io/library public.ecr.aws/docker/library; do
  if docker pull "$mirror/postgres:17"; then
    docker tag "$mirror/postgres:17" postgres:17
    exit 0
  fi
done
exit 1
