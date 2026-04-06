FROM oven/bun:1 AS build

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY . .

# Build the application
RUN bun build ./index.ts --outfile server.js --target bun


FROM oven/bun:1-alpine

# Create a non-root user
RUN addgroup -S bun && adduser -S bun -G bun
USER bun

WORKDIR /app

# Copy the built server file from the build stage
COPY --from=build /app/server.js ./

# The port must match the PORT variable used in the app (default 3001)
EXPOSE 3001

# Command to run the application
CMD ["bun", "server.js"]