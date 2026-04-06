FROM oven/bun:1 AS build

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install

COPY . .

RUN bun build index.ts --outfile app.js --target bun


FROM oven/bun:1-alpine

WORKDIR /app

COPY --from=build /app/app.js ./

EXPOSE 5000

CMD ["bun", "app.js"]