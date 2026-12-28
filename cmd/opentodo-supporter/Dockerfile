# syntax=docker/dockerfile:1.7
# The supporter service (docs/supporter-service.md). Build from the repository's root:
#   docker build -f cmd/opentodo-supporter/Dockerfile -t opentodo-supporter .
FROM golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd/opentodo-supporter/ cmd/opentodo-supporter/
COPY internal/ internal/
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/opentodo-supporter ./cmd/opentodo-supporter

FROM gcr.io/distroless/static-debian12:nonroot@sha256:afa5c872c891853ca7fcf1f12c3edb23f7eeef36189728842dd51042ff57f7ab
COPY --from=build /out/opentodo-supporter /opentodo-supporter
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/opentodo-supporter"]
