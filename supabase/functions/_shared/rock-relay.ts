import {EncodingOptions, StreamOutput, StreamProtocol, TrackType, type EgressClient, type RoomServiceClient} from 'npm:livekit-server-sdk@2.13.3';

export function roomRelay(rooms: RoomServiceClient, egress: EgressClient, room: string, sourceLive: () => Promise<boolean>) {
  const list = () => egress.listEgress(room);
  const stop = async (id: string) => {
    try { await egress.stopEgress(id); }
    catch (error) {
      if (!(await list()).some(job => job.egressId === id && job.status >= 3)) throw error;
    }
  };
  const tracks = async () => {
    if (!await sourceLive()) return null;
    const publisher = (await rooms.listParticipants(room)).find(p => p.identity === 'output');
    const audio = publisher?.tracks.find(track => track.type === TrackType.AUDIO);
    const video = publisher?.tracks.find(track => track.type === TrackType.VIDEO);
    return audio?.sid && video?.sid ? {audio, video} : null;
  };
  return {
    list, stop,
    ready: async () => !!await tracks(),
    quality: async () => {
      const source = await tracks();
      return source ? dimensions(source.video) : null;
    },
    start: async (url: string) => {
      const source = await tracks();
      if (!source) throw Error('Source unavailable');
      const options = new EncodingOptions({...dimensions(source.video), framerate: 30,
        videoBitrate: 4000, audioBitrate: 128, keyFrameInterval: 2});
      return await egress.startTrackCompositeEgress(room, new StreamOutput({protocol: StreamProtocol.RTMP, urls: [url]}),
        {audioTrackId: source.audio.sid, videoTrackId: source.video.sid, encodingOptions: options});
    },
    stopAll: async (except?: string | null) => {
      const jobs = (await list()).filter(job => job.status < 3 && job.egressId !== except);
      const results = await Promise.allSettled(jobs.map(job => stop(job.egressId)));
      if (results.some(result => result.status === 'rejected')) throw Error('Relay stop failed');
    }
  };
}

function dimensions(video: {width?: number; height?: number}) {
  const width = video.width || 1280;
  const height = video.height || 720;
  const factor = Math.min(1, 1920 / Math.max(width, height), 1080 / Math.min(width, height));
  return {width: Math.max(2, Math.floor(width * factor / 2) * 2), height: Math.max(2, Math.floor(height * factor / 2) * 2)};
}
