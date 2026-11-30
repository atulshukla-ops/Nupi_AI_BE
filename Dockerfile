# NUPI AI backend. One image, two processes:
#   web:     docker run -p 4000:4000 --env-file .env.production nupi-ai-be
#   worker:  docker run --env-file .env.production nupi-ai-be pnpm worker
#   migrate: docker run --env-file .env.production nupi-ai-be pnpm db:migrate
#
# Stop with SIGTERM and allow up to two minutes (docker stop -t 120) so replies
# in progress can finish.
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS run
ENV NODE_ENV=production
# The worker and the db scripts run TypeScript through tsx, so the full install is kept.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/next.config.ts /app/tsconfig.json ./
COPY --from=build /app/src ./src
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/db ./db
USER node
EXPOSE 4000
STOPSIGNAL SIGTERM
CMD ["pnpm", "start"]
