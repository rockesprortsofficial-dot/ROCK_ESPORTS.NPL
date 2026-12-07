# ROCK Multistream staging host

Use an isolated Linux host, staging subdomains and a staging Supabase project. The checks here only read connectivity. They do not create rooms, change the production site or start streams.

1. Generate the [official LiveKit VM configuration](https://docs.livekit.io/transport/self-hosting/vm/) for the staging domain with TLS/TURN and Egress enabled. Keep Redis and all worker diagnostics private. Use the official generated setup as the first Compose file. Run the following from the generated Compose directory, replacing the second path with the absolute path in this checkout.

       docker compose -f docker-compose.yaml -f /path/to/ROCK_ESPORTS.NPL/deploy/rock-staging/compose.versions.yaml config --images

2. Confirm that the combined output contains the pinned LiveKit and Egress images, and that the generated Egress service has its Redis configuration and read-only configuration mount. Start the staging stack with those same Compose files. From the host's private network, confirm the Egress worker is healthy and has available capacity. The [Egress guide](https://docs.livekit.io/transport/self-hosting/egress/) describes the health port and availability metric. Port `6379` and any health or metrics port stay private.
3. With the staging `ROCK_BROADCAST_LIVEKIT_URL`, `ROCK_BROADCAST_LIVEKIT_API_KEY` and `ROCK_BROADCAST_LIVEKIT_API_SECRET` set in a private environment, run `node deploy/rock-staging/check.cjs` from the checkout. Expect PASS for both read-only API calls. This checks TLS, endpoint routes and authentication. It does not exercise the Egress worker or prove media delivery.
4. Follow the staging section in [BROADCAST-MODES.md](../../BROADCAST-MODES.md). Start with website-only playback on a second device. Listen for game and host separately and together. Unplug or replace the game input briefly and verify the host audio continues. Test an authorized external output separately, including start, stop and a brief network interruption. Confirm ingest and audio from the receiver side before promotion. Leave TikTok off until the account has supplied an authorized RTMP destination.

The Egress overlay pins a release containing RTMP liveness fixes and the A/V synchronization updates described in the [upstream release notes](https://github.com/livekit/egress/releases/tag/v1.15.0). This overlay and probe are prepared locally. The Linux stack has not been started or validated against a running staging server.
