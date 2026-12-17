FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod main.go ./
COPY web ./web
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /training-log .

FROM alpine:3.23
RUN apk add --no-cache ca-certificates && mkdir /data && chown 10001:10001 /data
COPY --from=build /training-log /usr/local/bin/training-log
USER 10001:10001
ENV DATA_DIR=/data LISTEN=:8765
EXPOSE 8765
ENTRYPOINT ["training-log"]
