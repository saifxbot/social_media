/** SDP negotiation alone does not prove that media can reach the server. */
export function waitForLiveConnection(pc: RTCPeerConnection, timeoutMs = 30000): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      pc.removeEventListener('connectionstatechange', onConnection);
      pc.removeEventListener('iceconnectionstatechange', onIce);
      error ? reject(error) : resolve();
    };

    const onConnection = () => {
      if (pc.connectionState === 'connected') finish();
      else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        finish(
          new Error(
            `WebRTC connection failed (connection=${pc.connectionState}, ice=${pc.iceConnectionState})`,
          ),
        );
      }
    };

    const onIce = () => {
      if (pc.iceConnectionState === 'failed') {
        finish(
          new Error(
            `WebRTC ICE failed (connection=${pc.connectionState}, ice=${pc.iceConnectionState})`,
          ),
        );
      }
    };

    const timer = setTimeout(() => {
      finish(
        new Error(
          `WebRTC connection timed out after ${timeoutMs}ms (connection=${pc.connectionState}, ice=${pc.iceConnectionState})`,
        ),
      );
    }, timeoutMs);

    pc.addEventListener('connectionstatechange', onConnection);
    pc.addEventListener('iceconnectionstatechange', onIce);
    onConnection();
  });
}
