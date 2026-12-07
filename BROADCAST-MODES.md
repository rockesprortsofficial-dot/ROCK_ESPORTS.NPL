# LIVE BROADCAST modes

The existing LIVE BROADCAST tab contains three inner tabs: TOURNAMENT, GAMEPLAY and MEMBERS WATCH PARTY. Existing Tournament state, manual scoring, registered-team selection and match history are not written by the new modes. The original index.html and existing Meeting Room backend are unchanged.

## Owner workflow

1. Use the existing owner login. Open LIVE BROADCAST and select GAMEPLAY or MEMBERS WATCH PARTY.
2. Click **Create / reconnect this mode**. A new session displays a private co-host invitation once; copy it privately. Reconnecting an existing session does not reveal its original invitation password. If it was lost, end that mode and create a new session.
3. Enable the camera and microphone, choosing the laptop/USB/headset devices. Connect a shared app/browser tab/screen, or choose the HDMI capture card and its audio input. Source, camera and microphone changes are sent to the private call automatically.
4. Other participants can already watch the shared source and talk inside the website call. YouTube/TikTok are not required.
5. Click **Start website output** to publish the composed screen for read-only visitors. This does not start a platform livestream.
6. Optional: select YouTube/TikTok, enter private RTMP server/key fields or use existing server destinations, then start selected platforms. Platform LIVE permission and available egress capacity remain necessary. These actions can use paid server capacity.

**Pause website output** stops public/platform output and keeps the private call. **End this mode & streams** stops that mode's call and output. Switching inner tabs stops the owner's local capture/output and leaves their call; it does not edit Tournament records or end other members' conversations. Calls expire after six hours.

## Existing members and co-host

Watch Party uses the existing ROCK ESPORTS Meeting Room login and active membership. It creates no new accounts and does not change member credentials or registration. Sign in in Meeting Room, close the Messenger overlay, return to Watch Party and choose **Join with Meeting Room login**. Enable camera/mic separately when ready. The join notice explains that names, camera and voice can appear in website and platform output.

The browser obtains only a copy of the current signed Meeting Room access token through an additive read-only bridge; remembered refresh/device secrets are not exposed. The server verifies the token signature, private-member grant, current active member record and remembered-device session where present. New active members are checked on each join rather than copied into a fixed roster. A Watch Party co-host needs both the private invitation and existing member login. Gameplay co-host uses its private invitation.

Owner can close/reopen new entries, mute participant audio and remove a member/co-host from the current session. Removed identities cannot get fresh admission tokens for that session. Member logout triggers local call cleanup; periodic call checks also validate active membership/device state. Signed heartbeat tickets cannot join/publish to a room and permit only renewal/own-call cleanup. The server rechecks membership; UI visibility is not authorization.

## Layout and visitors

Game/shared video remains the dominant screen area. Gameplay has two small host camera tiles and a circular monitoring logo. Watch Party adds every joined participant to an adaptive bottom grid; it shrinks/reflows as participants join and grows again when they leave. There is no fixed ten-person layout limit. All video uses original orientation; source video is contained without cropping. Existing published owner branding is reused.

Visitors receive a separate composed-output room with no publishing or data-message grant. They see no member/owner controls and never request camera/microphone. Sound is enabled through a playback button; the video controls govern combined incoming audio/video. Website output must be started by the owner before visitors can watch. Public mode links can use `?broadcastMode=gameplay#live-broadcast` or `?broadcastMode=watchparty#live-broadcast`.

## Capacity and verification limits

Default server admission capacity is 100 call participants including hosts, configurable for new rooms using `BROADCAST_SOCIAL_MAX_PARTICIPANTS` (guarded range 2–500). Actual account quotas, bandwidth and device decoding may impose lower practical limits. Layout was tested with up to 200 tiles; this is not a 200-device transport/load test or an unlimited-capacity promise.

The owner publishes only selected game sound to the call and their microphone separately. Remote voices are mixed once into public output. Game-only headphone monitoring excludes the owner's own microphone. Use headphones and keep call audio out of shared system/game sound. Real multi-device echo, latency, USB hardware and external platform delivery still need user/device testing. HDMI capture does not route a laptop mic into PUBG on an iPhone.

No sample sessions, member records, livestreams or notifications are started by deployment/tests. Private platform keys are submitted only for explicit owner actions, not persisted in public state or the application database. Runtime keys and account setup remain external requirements.

## ROCK Multistream relay (isolated branch)

Tournament, Gameplay and Member Watch Party reuse their composed WebRTC audio and video. A self-hosted LiveKit Egress worker sends the selected output tracks to the authorized RTMP(S) destination for each platform. Each platform has its own Egress job so a failed or stopped output leaves the other jobs running. The website uses its existing LiveKit output room, including with all external platforms off. Supabase handles authorization, saved choices, and command coordination. The relay sends no media to Supabase and does not record.

Owner controls are in **ROCK Multistream**. Save the choices for the current mode, start website output, then use **Start selected** to apply the saved selection. The buttons for each platform apply to that output only. **Stop selected** uses the current saved selection. **Stop all platform outputs** stops the ROCK relay jobs for the current mode. Use the existing stop button to clear an earlier YouTube/TikTok relay before switching to ROCK controls. Existing YouTube controls remain available and use the new saved permissions once the ROCK feature is enabled.

The panel reports relay job state and the active source's encoder target. “Sending to ingest” indicates the relay state. Confirm publication, audio and frame delivery in the platform dashboard. The relay targets 30 FPS and 4 Mbps video and preserves portrait or landscape aspect ratio. LiveKit Egress handles transient RTMP reconnects. A terminal failure is displayed so the owner can retry the affected platform. Platform RTMP permissions and TikTok Login integration are separate. The implementation uses authorized RTMP destinations for this relay.

### Staging and activation

1. Provision a ROCK-controlled Linux host or cluster for [LiveKit Server with TLS/TURN](https://docs.livekit.io/transport/self-hosting/vm/) and [LiveKit Egress](https://docs.livekit.io/transport/self-hosting/egress/). Connect the Egress workers to the same private Redis and LiveKit deployment and use a pinned Egress release with [RTMP reconnect and liveness fixes](https://github.com/livekit/egress/releases). Plan capacity for one Track Composite job per simultaneous external output as well as WebRTC participants and viewers. Budget roughly 4.1 Mbps of outbound relay media per active platform, plus protocol overhead, WebRTC traffic and headroom.
2. In staging, apply the service-only tables in `supabase/rock-multistream.sql` and deploy `rock-broadcast-studio` and `rock-broadcast-social` from the repository root so their shared imports bundle. Keep the existing `LIVEKIT_*` settings for the established Meeting Room integration and existing password/encryption behavior. Set `ROCK_BROADCAST_LIVEKIT_URL` (public WSS URL), `ROCK_BROADCAST_LIVEKIT_API_KEY` and `ROCK_BROADCAST_LIVEKIT_API_SECRET` in the Edge Function secrets. These override transport for the three broadcast modes.
3. Configure the RTMP URL including the stream key in the Edge Function secrets. Use `ROCK_<MODE>_<PLATFORM>_RTMP_URL` for individual destinations (for example, `ROCK_WATCHPARTY_FACEBOOK_RTMP_URL`). Modes are `TOURNAMENT`, `GAMEPLAY` and `WATCHPARTY`. Platforms are `TIKTOK`, `FACEBOOK` and `YOUTUBE`. The corresponding `BROADCAST_<PLATFORM>_RTMP_URL` is the fallback. Use separate ingest keys for modes that will be live simultaneously on the same service. Keep keys out of the repository and logs. Facebook must use the official secure RTMP destination.
4. Set `ROCK_MULTISTREAM_ENABLED=true` after staging is ready. Test Owner and guest access, co-host and watch-party participants, the website feed, all-off output, individual stop/restart, a dropped relay connection, and an intentional bad destination with the other platform still running. Use private or authorized test broadcasts and a separate viewer. Check server CPU, egress capacity, audio, frame delivery and the platform dashboards. Retest Owner Edit and normal navigation on staging.
5. Promote only after those checks pass. Switch LiveKit transport with the three broadcast modes idle. To roll back, stop all platform outputs and end the studios before unsetting the ROCK transport override and feature flag. Reverting the website/Edge Functions leaves the saved preference rows available for a later rollout.

Deployment status for this branch: local implementation and tests. GitHub Pages serves the static website. The relay requires a separately verified self-hosted LiveKit/Egress deployment. No production database changes, secrets, website deployment or external stream start were performed.

### Facebook Page connection from Owner Live Control

To enable Connect Facebook in staging, configure a Meta app with authorized Facebook Login and Page publishing permissions. Register the staging HTTPS URL for `facebook-connect-callback.html` as an exact valid OAuth redirect. Supply `ROCK_FACEBOOK_APP_ID`, `ROCK_FACEBOOK_APP_SECRET`, `ROCK_FACEBOOK_REDIRECT_URL`, and `ROCK_FACEBOOK_PAGE_ID` to both broadcast functions. Keep the app secret in server secrets. The owner connects the designated Page from Live Control using Connect Facebook in Tournament, Gameplay or Member Watch Party. Account connection works with Multistream disabled and does not require a LiveKit Egress worker. The service saves the Page token encrypted in its private table. Verify the account connection first, then enable the configured relay and verify Start selected, receiver playback and stop in staging. Start selected uses the secure ingest URL returned by Meta. Verify Meta permissions and token lifetime before production.
