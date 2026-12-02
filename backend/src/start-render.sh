#!/bin/sh
set -eu

cd /app/backend
./node_modules/.bin/prisma migrate deploy
exec node --import tsx src/index.ts
