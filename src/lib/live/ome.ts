import { Buffer } from 'buffer';

const OME_API_URL = process.env.OME_API_URL || 'http://localhost:3333';
const OME_API_ACCESS_TOKEN = process.env.OME_API_ACCESS_TOKEN || 'amanah_ome_api_token_change_me';
const base64Auth = Buffer.from(OME_API_ACCESS_TOKEN).toString('base64');

/**
 * Commands OvenMediaEngine to start recording the live feed.
 * @param streamKey The stream name (our streamKey) to record.
 */
export async function startRecording(streamKey: string): Promise<boolean> {
  try {
    const url = `${OME_API_URL}/v1/vhosts/default/apps/live:startRecord`;
    console.log(`[OME Recording] Sending startRecord request to ${url} for ${streamKey}`);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${base64Auth}`,
      },
      body: JSON.stringify({
        id: `rec_${streamKey}`,
        stream: {
          name: streamKey,
        },
      }),
      cache: 'no-store',
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`[OME Recording] Failed to start record for streamKey ${streamKey}: ${response.status} ${text}`);
      return false;
    }

    const resData = await response.json();
    console.log(`[OME Recording] Successfully started recording for streamKey ${streamKey}:`, resData);
    return true;
  } catch (error) {
    console.error(`[OME Recording] Error starting record for streamKey ${streamKey}:`, error);
    return false;
  }
}

/**
 * Commands OvenMediaEngine to stop recording the live feed.
 * @param streamKey The stream name (our streamKey) to stop recording.
 */
export async function stopRecording(streamKey: string): Promise<boolean> {
  try {
    const url = `${OME_API_URL}/v1/vhosts/default/apps/live:stopRecord`;
    console.log(`[OME Recording] Sending stopRecord request to ${url} for rec_${streamKey}`);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${base64Auth}`,
      },
      body: JSON.stringify({
        id: `rec_${streamKey}`,
      }),
      cache: 'no-store',
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`[OME Recording] Failed to stop record for streamKey ${streamKey}: ${response.status} ${text}`);
      return false;
    }

    const resData = await response.json();
    console.log(`[OME Recording] Successfully stopped recording for streamKey ${streamKey}:`, resData);
    return true;
  } catch (error) {
    console.error(`[OME Recording] Error stopping record for streamKey ${streamKey}:`, error);
    return false;
  }
}
