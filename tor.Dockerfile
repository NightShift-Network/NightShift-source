# Minimal Tor SOCKS proxy for NightShift's onion-only routing. Built from the
# same Debian base family as the app image so no third-party image needs to be
# trusted. The SOCKS port is only reachable on the private compose network
# (no host port is published), where the NightShift container dials it as
# tor:9050.
FROM debian:bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends tor ca-certificates \
 && rm -rf /var/lib/apt/lists/*

USER debian-tor

EXPOSE 9050

CMD ["tor", "--SocksPort", "0.0.0.0:9050", "--DataDirectory", "/var/lib/tor"]
